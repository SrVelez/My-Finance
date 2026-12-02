import { formatEUR } from "@/lib/money";
import type { Cents } from "@/lib/money";
import type { Dashboard } from "./types";

/**
 * Que parte do que entrou no mês já tem destino certo (contas fixas) e quanto sobra
 * para gastar ou colocar nas metas. `rendaMesCents` é o recebido no mês até hoje.
 */
export function buildRendaFixas(rendaMesCents: Cents, fixasCents: Cents): Dashboard["rendaFixas"] {
  const sobraCents = Math.max(0, rendaMesCents - fixasCents);
  const fixasPct = rendaMesCents > 0 ? Math.round((fixasCents / rendaMesCents) * 100) : 0;
  const sobraPct = rendaMesCents > 0 ? Math.max(0, 100 - fixasPct) : 0;

  let frase: string;
  if (fixasCents === 0 && rendaMesCents === 0) {
    frase = "Ainda não há recebimentos neste mês nem contas fixas.";
  } else if (rendaMesCents === 0) {
    frase = `Nenhum recebimento neste mês ainda. Suas contas fixas somam ${formatEUR(fixasCents)} por mês.`;
  } else if (fixasCents === 0) {
    frase = "Você não tem contas fixas: tudo o que entrou está livre para gastar ou guardar.";
  } else if (fixasCents >= rendaMesCents) {
    frase = `As contas fixas (${formatEUR(fixasCents)}) já passam do que entrou neste mês (${formatEUR(rendaMesCents)}).`;
  } else {
    frase = `${fixasPct}% do que entrou neste mês vai para contas fixas. Sobram ${formatEUR(sobraCents)} (${sobraPct}%) para gastar ou colocar nas metas.`;
  }

  return { rendaMesCents, fixasCents, sobraCents, fixasPct, sobraPct, frase };
}
