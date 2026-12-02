import { addDays, formatDayMonth, weekRange, weekdayShort, type ISODate } from "@/lib/engine";
import type { Intervalo } from "./periodo";
import { SEMANAS_POR_PERIODO } from "./periodo";
import type { Dashboard, DashTx, Periodo } from "./types";

type Ganhos = Dashboard["ganhos"];

const sum = (txs: DashTx[]) => txs.reduce((s, t) => s + t.amountCents, 0);

/**
 * Quanto entrou: na semana e no mês de hoje (mês do calendário, até hoje) e, no gráfico,
 * dia a dia na aba Semana ou semana a semana nas outras. Só conta recebimentos (`income`).
 */
export function buildGanhos(txs: DashTx[], periodo: Periodo, today: ISODate, weekStartDay: number, intervalo: Intervalo): Ganhos {
  const incomes = txs.filter((t) => t.type === "income");
  const week = weekRange(today, weekStartDay);
  const mes = today.slice(0, 7);

  const semanaCents = sum(incomes.filter((t) => t.date >= week.start && t.date <= week.end));
  const mesCents = sum(incomes.filter((t) => t.date.startsWith(mes) && t.date <= today));

  const porDia = periodo === "semana";
  const barras = porDia
    ? Array.from({ length: 7 }, (_, i) => {
        const data = addDays(week.start, i);
        return { rotulo: weekdayShort(data), cents: sum(incomes.filter((t) => t.date === data)) };
      })
    : Array.from({ length: SEMANAS_POR_PERIODO[periodo] }, (_, i) => {
        const inicio = addDays(intervalo.inicio, 7 * i);
        const fim = addDays(inicio, 6);
        return { rotulo: formatDayMonth(inicio), cents: sum(incomes.filter((t) => t.date >= inicio && t.date <= fim)) };
      });

  return { semanaCents, mesCents, porDia, barras };
}
