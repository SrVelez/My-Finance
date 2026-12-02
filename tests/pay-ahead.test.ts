import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nextDue, openDue, payBillEarly, planBill, settleBill } from "@/lib/engine";
import { euros } from "@/lib/money";
import { bill } from "./engine/fixtures";

// "Já paguei" antes do vencimento: regra pura (motor) e integração com o banco (SQLite próprio).
process.env.DATABASE_URL = "file:./vitest-payahead.db";

const TODAY = "2026-11-10"; // terça; o vencimento do dia 1 já passou e o próximo é 1/dez

/** Aluguel de €640 (dia 1) com o ciclo de 1/nov já fechado e respondido. */
const aluguel = (extra = {}) =>
  bill({ id: "a", name: "Aluguel", amountCents: euros(640), dueDay: 1, createdOn: "2026-08-01", paidThrough: "2026-11-01", confirmedThrough: "2026-11-01", ...extra });

describe("payBillEarly (regra)", () => {
  it("com o valor todo guardado, fecha o próximo vencimento como pago e zera o guardado", () => {
    const settled = settleBill(aluguel({ savedCents: euros(640) }), TODAY);
    const p = payBillEarly(settled, TODAY);
    expect(p).toMatchObject({ paidCents: euros(640), fromFreeCents: 0, dueDate: "2026-12-01" });
    expect(p?.bill).toMatchObject({ savedCents: 0, paidThrough: "2026-12-01", confirmedThrough: "2026-12-01", consumedCents: 0, unpaidDue: null });
  });

  it("o próximo vencimento passa a ser o seguinte e não sobra pergunta pendente", () => {
    const p = payBillEarly(settleBill(aluguel({ savedCents: euros(640) }), TODAY), TODAY);
    if (!p) throw new Error("devia poder pagar");
    expect(nextDue(p.bill, TODAY)).toBe("2027-01-01");
    expect(openDue(p.bill)).toBeNull();
    // O próximo ciclo recomeça do zero: falta o valor cheio até 1/jan.
    const plan = planBill(p.bill, TODAY);
    expect(plan.due).toBe("2027-01-01");
    expect(plan.reason).toContain("€640");
  });

  it("o que sobrar do guardado segue para o ciclo seguinte", () => {
    const p = payBillEarly(settleBill(aluguel({ savedCents: euros(700) }), TODAY), TODAY);
    expect(p?.bill.savedCents).toBe(euros(60));
  });

  it("quando a data chega, nada é cobrado nem perguntado de novo", () => {
    const p = payBillEarly(settleBill(aluguel({ savedCents: euros(640) }), TODAY), TODAY);
    if (!p) throw new Error("devia poder pagar");
    const naData = settleBill(p.bill, "2026-12-02"); // passou o vencimento de 1/dez
    expect(naData).toEqual(p.bill); // nada foi "consumido" nem virou pendência
    expect(openDue(naData)).toBeNull();
  });

  it("não vale sem o valor todo guardado", () => {
    expect(payBillEarly(settleBill(aluguel({ savedCents: euros(639) }), TODAY), TODAY)).toBeNull();
    expect(payBillEarly(settleBill(aluguel({ savedCents: 0 }), TODAY), TODAY)).toBeNull();
  });

  it("não vale com vencimento esperando resposta (a confirmar ou em atraso)", () => {
    // Venceu 1/nov e o usuário ainda não respondeu "Você pagou?".
    const aConfirmar = settleBill(aluguel({ savedCents: euros(640), paidThrough: null, confirmedThrough: null }), TODAY);
    expect(openDue(aConfirmar)).not.toBeNull();
    expect(payBillEarly(aConfirmar, TODAY)).toBeNull();
    const emAtraso = settleBill(aluguel({ savedCents: euros(640), unpaidDue: "2026-11-01", unpaidCents: euros(640) }), TODAY);
    expect(payBillEarly(emAtraso, TODAY)).toBeNull();
  });

  it("vale a qualquer dia antes do vencimento (aqui, na véspera de 1/dez)", () => {
    const hoje = "2026-12-01";
    const b = aluguel({ savedCents: euros(640), paidThrough: "2026-11-01" });
    const p = payBillEarly(settleBill({ ...b, paidThrough: "2026-11-01" }, "2026-11-30"), "2026-11-30");
    expect(p?.dueDate).toBe(hoje);
  });
});

describe("payBillAhead (banco)", () => {
  let db: typeof import("@/lib/db").db;
  let bills: typeof import("@/lib/services/bills");
  let state: typeof import("@/lib/services/state");

  beforeAll(async () => {
    for (const f of ["vitest-payahead.db", "vitest-payahead.db-journal"]) rmSync(path.join(__dirname, "../prisma", f), { force: true });
    execSync("npx prisma db push --skip-generate", { stdio: "pipe", env: process.env });
    ({ db } = await import("@/lib/db"));
    bills = await import("@/lib/services/bills");
    state = await import("@/lib/services/state");
  }, 90_000);

  afterAll(async () => {
    await db?.$disconnect();
  });

  const newUser = async (name: string) => (await db.user.create({ data: { name, email: `${name}@teste.dev`, weeklyLivingCents: euros(120), onboarded: true } })).id;
  const create = async (userId: string, cents: number) => {
    await bills.createBillFor(userId, { name: "Aluguel", amountCents: euros(640), dueDay: 1 }, { mode: "partial", cents }, TODAY);
    return db.bill.findFirstOrThrow({ where: { userId } });
  };

  it("paga antes da data: registra o pagamento, zera o guardado e passa para o próximo vencimento", async () => {
    const u = await newUser("quita");
    const b = await create(u, euros(640));
    expect((await bills.listBills(u, TODAY)).upcoming[0]).toMatchObject({ covered: true, due: "2026-12-01", open: null });

    expect(await bills.payBillAhead(u, b.id, TODAY)).toEqual({ ok: true });

    const row = await db.bill.findUniqueOrThrow({ where: { id: b.id } });
    expect(row).toMatchObject({ savedCents: 0, paidThrough: "2026-12-01", confirmedThrough: "2026-12-01" });
    const tx = await db.transaction.findMany({ where: { billId: b.id, type: "bill_payment" } });
    expect(tx).toHaveLength(1);
    expect(tx[0]).toMatchObject({ amountCents: euros(640), category: "conta", note: "Aluguel", userId: u });
    expect(state.fromDbDate(tx[0].date)).toBe(TODAY);

    // O livre da semana não muda (era dinheiro já guardado), e a conta já mostra o ciclo seguinte.
    expect((await state.weekStats(u, TODAY, 1)).poolCents).toBe(0);
    const view = (await bills.listBills(u, TODAY)).upcoming[0];
    expect(view).toMatchObject({ covered: false, savedCents: 0, open: null, due: "2027-01-01" });
  });

  it("um segundo toque não paga de novo", async () => {
    const u = await newUser("duplo");
    const b = await create(u, euros(640));
    const [x, y] = await Promise.all([bills.payBillAhead(u, b.id, TODAY), bills.payBillAhead(u, b.id, TODAY)]);
    expect([x.ok, y.ok].sort()).toEqual([false, true]);
    expect(await db.transaction.count({ where: { billId: b.id, type: "bill_payment" } })).toBe(1);
  });

  it("recusa com o valor guardado incompleto, e nada é gravado", async () => {
    const u = await newUser("incompleto");
    const b = await create(u, euros(500));
    expect(await bills.payBillAhead(u, b.id, TODAY)).toEqual({ ok: false, error: "Esta conta ainda não está com o valor todo guardado." });
    expect(await db.transaction.count({ where: { billId: b.id, type: "bill_payment" } })).toBe(0);
    expect((await db.bill.findUniqueOrThrow({ where: { id: b.id } })).savedCents).toBe(euros(500));
  });

  it("recusa quando há um vencimento esperando resposta", async () => {
    const u = await newUser("pendente");
    const b = await create(u, euros(640));
    // Mais tarde, depois de 1/dez sem responder "Você pagou?": o vencimento fica a confirmar.
    const r = await bills.payBillAhead(u, b.id, "2026-12-03");
    expect(r).toEqual({ ok: false, error: 'Responda primeiro o "Você pagou?" do vencimento anterior.' });
  });

  it("depois do pagamento antecipado, na data do vencimento não aparece 'Você pagou?' e entra em 'Já venceram'", async () => {
    const u = await newUser("naData");
    const b = await create(u, euros(640));
    await bills.payBillAhead(u, b.id, TODAY);
    const depois = await bills.listBills(u, "2026-12-02");
    expect(depois.upcoming[0]).toMatchObject({ open: null, savedCents: 0, due: "2027-01-01" });
    expect(depois.paid.map((p) => p.name)).toEqual(["Aluguel"]);
  });

  it("isolamento: outra pessoa não paga a conta de alguém", async () => {
    const dono = await newUser("dono");
    const intruso = await newUser("intruso");
    const b = await create(dono, euros(640));
    expect(await bills.payBillAhead(intruso, b.id, TODAY)).toEqual({ ok: false, error: "Conta não encontrada." });
    expect((await db.bill.findUniqueOrThrow({ where: { id: b.id } })).savedCents).toBe(euros(640));
    expect(await db.transaction.count({ where: { billId: b.id, type: "bill_payment" } })).toBe(0);
  });
});
