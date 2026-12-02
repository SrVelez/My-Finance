import type { ISODate } from "@/lib/engine";
import type { Cents } from "@/lib/money";
import { buildCategorias, categoriasFrase } from "./categorias";
import { buildCobertura } from "./cobertura";
import { buildDestaques } from "./destaques";
import { buildMetas } from "./metas";
import { intervaloAnterior, intervaloDo, noIntervalo } from "./periodo";
import { buildRecebimentos, recebimentosFrase } from "./recebimentos";
import { buildGanhos } from "./ganhos";
import { buildRendaFixas } from "./rendaFixas";
import { MIN_RECEBIMENTOS, type DashBill, type DashGoal, type DashTx, type Dashboard, type Periodo } from "./types";

export interface DashboardInput {
  periodo: Periodo;
  today: ISODate;
  weekStartDay: number;
  weeklyLivingCents: Cents;
  /** Todas as transações do usuário (ou ao menos desde o início do período anterior). */
  txs: DashTx[];
  goals: DashGoal[];
  bills: DashBill[];
  /** Total de recebimentos já feitos; padrão: os que aparecem em `txs`. */
  recebimentosTotais?: number;
}

/** Monta o Dashboard inteiro; puro, só combina as agregações. */
export function buildDashboard(input: DashboardInput): Dashboard {
  const { periodo, today, weekStartDay, weeklyLivingCents, txs, goals, bills } = input;
  const intervalo = intervaloDo(periodo, today, weekStartDay);
  const noPeriodo = txs.filter((t) => noIntervalo(t.date, intervalo));

  const recebimentos = buildRecebimentos(noPeriodo, weeklyLivingCents, weekStartDay);
  const recebimentosTotais = input.recebimentosTotais ?? txs.filter((t) => t.type === "income").length;

  // Os ganhos olham o mês inteiro, que pode começar antes do período: usam todas as `txs`.
  const ganhos = buildGanhos(txs, periodo, today, weekStartDay, intervalo);
  const fixasCents = bills.reduce((s, b) => s + b.monthlyCents, 0);

  const dashboard: Dashboard = {
    periodo,
    intervalo: { inicio: intervalo.inicio, fim: intervalo.fim },
    destaques: buildDestaques(recebimentos, periodo),
    ganhos,
    rendaFixas: buildRendaFixas(ganhos.mesCents, fixasCents),
    metas: buildMetas(goals, today),
    proximoMes: buildCobertura(bills),
    dadosSuficientes: { tendencias: recebimentosTotais >= MIN_RECEBIMENTOS, recebimentosTotais },
  };

  if (periodo !== "semana") {
    dashboard.recebimentos = recebimentos;
    dashboard.recebimentosFrase = recebimentosFrase(recebimentos);
    const categorias = buildCategorias(noPeriodo);
    const anterior = txs.filter((t) => noIntervalo(t.date, intervaloAnterior(intervalo, periodo)));
    dashboard.categorias = categorias;
    dashboard.categoriasFrase = categoriasFrase(categorias, anterior);
  }
  return dashboard;
}
