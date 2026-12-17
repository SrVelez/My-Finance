import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkFreeAdjustment, weekPool, weekTxsOf } from "@/lib/engine";
import { euros } from "@/lib/money";
import { buildStatement } from "@/lib/statement";

// Ajuste do "livre para gastar": regra pura e integração com o banco (SQLite próprio).
process.env.DATABASE_URL = "file:./vitest-freeadjust.db";

const TODAY = "2026-11-10"; // terça

describe("checkFreeAdjustment (regra)", () => {
  it("aumentar o livre grava um valor negativo (devolve) e diminuir, positivo (tira)", () => {
    expect(checkFreeAdjustment(euros(100), euros(130))).toEqual({ ok: true, deltaCents: euros(30), amountCents: -euros(30) });
    expect(checkFreeAdjustment(euros(100), euros(60))).toEqual({ ok: true, deltaCents: -euros(40), amountCents: euros(40) });
  });

  it("o ajuste gravado leva o livre exatamente ao valor pedido", () => {
    const base = [{ type: "income", amountCents: euros(500) }];
    for (const novo of [euros(0), euros(80), euros(499), euros(650)]) {
      const check = checkFreeAdjustment(weekPool(weekTxsOf(base)), novo);
      if (!check.ok) throw new Error("devia valer");
      const depois = weekPool(weekTxsOf([...base, { type: "adjustment", amountCents: check.amountCents, affectsWeeklyFree: true }]));
      expect(depois).toBe(novo);
    }
  });

  it("recusa valor igual, negativo ou inválido", () => {
    expect(checkFreeAdjustment(euros(100), euros(100))).toEqual({ ok: false, error: "O livre já é €100." });
    expect(checkFreeAdjustment(euros(100), -1).ok).toBe(false);
    expect(checkFreeAdjustment(euros(100), 10.5).ok).toBe(false);
    expect(checkFreeAdjustment(euros(100), Number.NaN).ok).toBe(false);
  });

  it("funciona também quando o livre está negativo (gastou mais do que tinha)", () => {
    expect(checkFreeAdjustment(-euros(20), 0)).toEqual({ ok: true, deltaCents: euros(20), amountCents: -euros(20) });
  });
});

describe("extrato", () => {
  const row = (amountCents: number, undone = false) => ({
    id: "a", type: "adjustment", amountCents, category: null, date: TODAY, note: "Livre da semana", groupId: null,
    billId: null, goalId: null, billName: null, goalName: null, createdAt: 1, reason: "free_set", undone,
  });

  it("mostra o ajuste do livre, com o sinal certo, e esconde o desfeito", () => {
    expect(buildStatement([row(-euros(30))])).toMatchObject([{ kind: "movement", sign: 1, amountCents: euros(30), label: "Livre da semana ajustado" }]);
    expect(buildStatement([row(euros(40))])).toMatchObject([{ kind: "movement", sign: -1, amountCents: euros(40) }]);
    expect(buildStatement([row(euros(40), true)])).toEqual([]);
  });
});

describe("adjustFree (banco)", () => {
  let db: typeof import("@/lib/db").db;
  let balance: typeof import("@/lib/services/balance");
  let state: typeof import("@/lib/services/state");

  beforeAll(async () => {
    for (const f of ["vitest-freeadjust.db", "vitest-freeadjust.db-journal"]) rmSync(path.join(__dirname, "../prisma", f), { force: true });
    execSync("npx prisma db push --skip-generate", { stdio: "pipe", env: process.env });
    ({ db } = await import("@/lib/db"));
    balance = await import("@/lib/services/balance");
    state = await import("@/lib/services/state");
  }, 90_000);

  afterAll(async () => {
    await db?.$disconnect();
  });

  const newUser = async (name: string, income = euros(300), spent = euros(50)) => {
    const u = await db.user.create({ data: { name, email: `${name}@teste.dev`, weeklyLivingCents: euros(120), onboarded: true } });
    await db.transaction.create({ data: { userId: u.id, type: "income", amountCents: income, date: state.toDbDate(TODAY) } });
    if (spent) await db.transaction.create({ data: { userId: u.id, type: "expense", amountCents: spent, category: "Mercado", date: state.toDbDate(TODAY) } });
    return u.id;
  };
  const freeLeft = async (userId: string) => (await state.weekStats(userId, TODAY, 1)).freeLeftCents;

  it("ajusta para cima e para baixo, e o livre passa a ser o valor pedido", async () => {
    const u = await newUser("ajusta");
    expect(await freeLeft(u)).toBe(euros(250));
    expect((await balance.adjustFree(u, euros(400), TODAY)).ok).toBe(true);
    expect(await freeLeft(u)).toBe(euros(400));
    expect((await balance.adjustFree(u, euros(90), TODAY)).ok).toBe(true);
    expect(await freeLeft(u)).toBe(euros(90));
    // O ajuste não é um gasto nem um recebimento: o "gasto" da semana não muda.
    expect((await state.weekStats(u, TODAY, 1)).spentCents).toBe(euros(50));
  });

  it("grava um ajuste sem conta nem meta, com o motivo e o novo livre", async () => {
    const u = await newUser("registro");
    const r = await balance.adjustFree(u, euros(100), TODAY);
    if (!r.ok) throw new Error("devia ajustar");
    const adj = await db.transaction.findUniqueOrThrow({ where: { id: r.adjustmentId } });
    expect(adj).toMatchObject({ userId: u, type: "adjustment", reason: "free_set", affectsWeeklyFree: true, billId: null, goalId: null, balanceAfterCents: euros(100), amountCents: euros(150) });
  });

  it("recusa o mesmo valor e valores inválidos, sem gravar nada", async () => {
    const u = await newUser("recusa");
    expect(await balance.adjustFree(u, euros(250), TODAY)).toEqual({ ok: false, error: "O livre já é €250." });
    expect((await balance.adjustFree(u, -5, TODAY)).ok).toBe(false);
    expect(await db.transaction.count({ where: { userId: u, type: "adjustment" } })).toBe(0);
  });

  it("desfazer devolve o livre ao valor de antes, e o registro fica marcado como desfeito", async () => {
    const u = await newUser("desfaz");
    const r = await balance.adjustFree(u, euros(400), TODAY);
    if (!r.ok) throw new Error("devia ajustar");
    expect(await balance.undoAdjustment(u, r.adjustmentId, TODAY)).toEqual({ ok: true });
    expect(await freeLeft(u)).toBe(euros(250));
    expect((await db.transaction.findUniqueOrThrow({ where: { id: r.adjustmentId } })).undoneAt).not.toBeNull();
    expect(await balance.undoAdjustment(u, r.adjustmentId, TODAY)).toEqual({ ok: false, error: "Este ajuste já foi desfeito." });
  });

  it("isolamento: ajustar o livre de uma pessoa não mexe no de outra, nem dá para desfazer o ajuste dela", async () => {
    const a = await newUser("pessoaA");
    const b = await newUser("pessoaB");
    const r = await balance.adjustFree(a, euros(10), TODAY);
    if (!r.ok) throw new Error("devia ajustar");
    expect(await freeLeft(b)).toBe(euros(250));
    expect(await balance.undoAdjustment(b, r.adjustmentId, TODAY)).toEqual({ ok: false, error: "Ajuste não encontrado." });
    expect(await freeLeft(a)).toBe(euros(10));
  });
});
