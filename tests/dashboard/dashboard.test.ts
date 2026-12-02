import { describe, expect, it } from "vitest";
import { buildDashboard } from "@/lib/dashboard";
import { buildCategorias, categoriasFrase } from "@/lib/dashboard/categorias";
import { buildMetas } from "@/lib/dashboard/metas";
import { buildRecebimentos } from "@/lib/dashboard/recebimentos";
import { buildGanhos } from "@/lib/dashboard/ganhos";
import { intervaloDo } from "@/lib/dashboard/periodo";
import { buildRendaFixas } from "@/lib/dashboard/rendaFixas";
import type { DashGoal } from "@/lib/dashboard/types";
import { euros } from "@/lib/money";
import { gasto, recebimento, seedTxs } from "./fixtures";

const SEGUNDA = 1; // semana começa na segunda

describe("recebimentos (para onde foi cada recebimento)", () => {
  const rows = buildRecebimentos(seedTxs(), euros(120), SEGUNDA);

  it("1. semana de €280: contas €196, dia a dia €84, metas €0, folga €0, falta €36 (apertada)", () => {
    expect(rows[3]).toMatchObject({
      recebidoCents: euros(280),
      contasCents: euros(196),
      diaADiaCents: euros(84),
      metasCents: 0,
      folgaCents: 0,
      faltaCents: euros(36),
    });
    const d = buildDashboard({
      periodo: "3meses",
      today: "2026-10-22",
      weekStartDay: SEGUNDA,
      weeklyLivingCents: euros(120),
      txs: seedTxs(),
      goals: [],
      bills: [],
    });
    expect(d.destaques.semanasApertadas).toBe(1);
  });

  it("1b. recebimento antigo, sem falta registrada, deriva a falta do gasto semanal", () => {
    const antigo = recebimento("2026-09-22", euros(280)).map((t) => ({ ...t, shortfallCents: null }));
    expect(buildRecebimentos(antigo, euros(120), SEGUNDA)[0].faltaCents).toBe(euros(36));
  });

  it("2. semana de €500: contas €196, dia a dia €120, metas €58, folga €126", () => {
    expect(rows[0]).toMatchObject({
      contasCents: euros(196),
      diaADiaCents: euros(120),
      metasCents: euros(58),
      folgaCents: euros(126),
      faltaCents: 0,
    });
  });
});

describe("ganhos", () => {
  // Quinta 8/out/2026; semana de seg 5/out a dom 11/out. O mês começa antes da semana.
  const hoje = "2026-10-08";
  const entradas = [
    ...recebimento("2026-09-29", euros(300)), // mês anterior: fora do mês de hoje
    ...recebimento("2026-10-01", euros(400)), // neste mês, semana passada
    ...recebimento("2026-10-05", euros(500)), // nesta semana
    ...recebimento("2026-10-07", euros(100)), // nesta semana
    gasto("2026-10-06", euros(30), "Mercado"), // gasto não é ganho
  ];
  const intervalo = (periodo: "semana" | "mes" | "3meses") => intervaloDo(periodo, hoje, SEGUNDA);

  it("6. semana €600 e mês €1000; o mês anterior e os gastos ficam de fora", () => {
    const g = buildGanhos(entradas, "semana", hoje, SEGUNDA, intervalo("semana"));
    expect(g.semanaCents).toBe(euros(600));
    expect(g.mesCents).toBe(euros(1000));
  });

  it("na aba Semana há uma barra por dia, de segunda a domingo", () => {
    const g = buildGanhos(entradas, "semana", hoje, SEGUNDA, intervalo("semana"));
    expect(g.porDia).toBe(true);
    expect(g.barras).toHaveLength(7);
    expect(g.barras.map((b) => b.cents)).toEqual([euros(500), 0, euros(100), 0, 0, 0, 0]);
  });

  it("nas abas Mês e 3 meses há uma barra por semana", () => {
    const mes = buildGanhos(entradas, "mes", hoje, SEGUNDA, intervalo("mes"));
    expect(mes.porDia).toBe(false);
    expect(mes.barras).toHaveLength(4);
    expect(mes.barras.at(-1)?.cents).toBe(euros(600)); // a semana de hoje
    expect(mes.barras.at(-2)?.cents).toBe(euros(700)); // a semana passada: 29/set + 1/out
    expect(buildGanhos(entradas, "3meses", hoje, SEGUNDA, intervalo("3meses")).barras).toHaveLength(13);
  });

  it("os totais não mudam com a aba escolhida", () => {
    const [a, b] = (["semana", "3meses"] as const).map((p) => buildGanhos(entradas, p, hoje, SEGUNDA, intervalo(p)));
    expect([a.semanaCents, a.mesCents]).toEqual([b.semanaCents, b.mesCents]);
  });

  it("o dashboard soma as contas fixas mensais e mostra a fatia da renda", () => {
    const d = buildDashboard({
      periodo: "semana",
      today: hoje,
      weekStartDay: SEGUNDA,
      weeklyLivingCents: euros(120),
      txs: entradas,
      goals: [],
      bills: [
        { monthlyCents: euros(200), targetCents: euros(200), savedCents: 0, receiptsLeft: 2 },
        { monthlyCents: euros(50), targetCents: euros(50), savedCents: 0, receiptsLeft: 2 },
      ],
    });
    expect(d.rendaFixas).toMatchObject({ rendaMesCents: euros(1000), fixasCents: euros(250), sobraCents: euros(750), fixasPct: 25, sobraPct: 75 });
    expect(d.rendaFixas.frase).toBe("25% do que entrou neste mês vai para contas fixas. Sobram €750 (75%) para gastar ou colocar nas metas.");
  });
});

describe("renda e contas fixas (frases)", () => {
  it("sem recebimento no mês", () => {
    expect(buildRendaFixas(0, euros(250)).frase).toBe("Nenhum recebimento neste mês ainda. Suas contas fixas somam €250 por mês.");
    expect(buildRendaFixas(0, 0).frase).toBe("Ainda não há recebimentos neste mês nem contas fixas.");
  });

  it("sem contas fixas, tudo está livre", () => {
    const r = buildRendaFixas(euros(800), 0);
    expect(r).toMatchObject({ fixasPct: 0, sobraPct: 100, sobraCents: euros(800) });
  });

  it("contas fixas maiores que a renda: nada sobra e a barra não passa de 100%", () => {
    const r = buildRendaFixas(euros(200), euros(250));
    expect(r).toMatchObject({ sobraCents: 0, sobraPct: 0, fixasPct: 125 });
    expect(r.frase).toBe("As contas fixas (€250) já passam do que entrou neste mês (€200).");
  });
});

describe("metas no ritmo", () => {
  const viagem: DashGoal = {
    id: "viagem",
    name: "Viagem",
    targetCents: euros(600),
    savedCents: euros(85),
    deadline: "2027-06",
    weeklyCents: 0,
    priority: 3,
    createdOn: "2026-08-20",
  };

  it("4. Viagem €85 de €600: esperado 16%, real 14%, atrasada com o acréscimo semanal", () => {
    const [m] = buildMetas([viagem], "2026-10-08");
    expect(m).toMatchObject({ pct: 14, esperadoPct: 16, status: "atrasada" });
    // Esperado €97,67 − €85 = €12,67 de atraso; em 36 semanas basta +€1/semana.
    expect(m.frase).toBe("€12,67 atrás · +€1/semana resolve");
  });

  it("no ritmo quando o guardado alcança o esperado", () => {
    const [m] = buildMetas([{ ...viagem, savedCents: euros(100) }], "2026-10-08");
    expect(m.status).toBe("no_ritmo");
    expect(m.frase).toBe("No ritmo para jun/2027");
  });

  it("5. Reserva sem prazo: €150 de €400 a €25/semana → cerca de 10 semanas", () => {
    const [m] = buildMetas(
      [{ ...viagem, id: "reserva", name: "Reserva", targetCents: euros(400), savedCents: euros(150), deadline: null, weeklyCents: euros(25) }],
      "2026-10-08",
    );
    expect(m).toMatchObject({ status: "sem_prazo", esperadoPct: null, frase: "Sem prazo · cerca de 10 semanas" });
  });

  it("meta completa", () => {
    const [m] = buildMetas([{ ...viagem, savedCents: euros(600) }], "2026-10-08");
    expect(m).toMatchObject({ status: "concluida", pct: 100, frase: "Meta concluída" });
  });
});

describe("categorias", () => {
  const mes = [
    gasto("2026-10-01", euros(212), "Mercado"),
    gasto("2026-10-02", euros(96), "Transporte"),
    gasto("2026-10-03", euros(74), "Comer fora"),
    gasto("2026-10-04", euros(31), "Outro"),
  ];

  it("6. Mercado €212 de €413 = 51%, ordenado do maior para o menor", () => {
    const c = buildCategorias(mes);
    expect(c.map((x) => x.categoria)).toEqual(["Mercado", "Transporte", "Comer fora", "Outro"]);
    expect(c[0].pct).toBe(51);
    expect(categoriasFrase(c, [])).toBe("Mercado é 51% do que você gastou.");
  });

  it("compara com o período anterior quando há dados", () => {
    const antes = [gasto("2026-09-01", euros(54), "Comer fora")];
    expect(categoriasFrase(buildCategorias(mes), antes)).toContain("Mercado subiu €212 em relação ao período anterior.");
  });
});

describe("dados suficientes", () => {
  it("8. com 2 recebimentos não há tendências; com 3 há", () => {
    const base = { periodo: "mes" as const, today: "2026-09-10", weekStartDay: SEGUNDA, weeklyLivingCents: euros(120), goals: [], bills: [] };
    const dois = buildDashboard({ ...base, txs: seedTxs(2) });
    expect(dois.dadosSuficientes).toEqual({ tendencias: false, recebimentosTotais: 2 });
    expect(buildDashboard({ ...base, txs: seedTxs(3) }).dadosSuficientes.tendencias).toBe(true);
  });
});
