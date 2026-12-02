import type { Dashboard } from "@/lib/dashboard/types";
import { formatEUR } from "@/lib/money";
import { Legenda } from "./Legenda";

/** Que parte da renda do mês já tem destino (contas fixas) e quanto sobra para gastar ou guardar. */
export function RendaFixasCard({ r }: { r: Dashboard["rendaFixas"] }) {
  const fixasLargura = Math.min(100, r.fixasPct);
  return (
    <section aria-labelledby="t-renda-fixas" className="space-y-2">
      <h2 id="t-renda-fixas" className="font-bold">Renda e contas fixas</h2>
      <div className="space-y-3 rounded-card border border-line bg-surface p-4">
        <p className="text-sm font-semibold" data-testid="renda-frase">{r.frase}</p>
        {r.rendaMesCents > 0 && (
          <>
            <div
              role="img"
              aria-label={`Contas fixas: ${r.fixasPct}% da renda do mês. Sobra: ${r.sobraPct}%.`}
              className="flex h-4 overflow-hidden rounded-full bg-line"
            >
              <div className="bg-chart-bills" style={{ width: `${fixasLargura}%` }} />
              <div className="bg-chart-free" style={{ width: `${r.sobraPct}%` }} />
            </div>
            <Legenda
              itens={[
                { cor: "bg-chart-bills", rotulo: `Contas fixas · ${formatEUR(r.fixasCents)} (${r.fixasPct}%)` },
                { cor: "bg-chart-free", rotulo: `Livre · ${formatEUR(r.sobraCents)} (${r.sobraPct}%)` },
              ]}
            />
            <p className="text-xs text-muted">Renda do mês: {formatEUR(r.rendaMesCents)} recebidos até hoje.</p>
          </>
        )}
      </div>
    </section>
  );
}
