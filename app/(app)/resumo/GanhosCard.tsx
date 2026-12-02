"use client";

import dynamic from "next/dynamic";
import type { Dashboard } from "@/lib/dashboard/types";
import { formatEUR } from "@/lib/money";

// Recharts só é baixado quando a tela precisa do gráfico.
const GanhosChart = dynamic(() => import("./GanhosChart"), {
  ssr: false,
  loading: () => <div className="h-44 animate-pulse rounded-xl bg-line" />,
});

export function GanhosCard({ g }: { g: Dashboard["ganhos"] }) {
  const vazio = g.barras.every((b) => b.cents === 0);
  return (
    <section aria-labelledby="t-ganhos" className="space-y-2">
      <h2 id="t-ganhos" className="font-bold">Ganhos</h2>
      <div className="space-y-3 rounded-card border border-line bg-surface p-4">
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-[11px] text-muted">Esta semana</dt>
            <dd className="text-lg font-extrabold" data-testid="ganhos-semana">{formatEUR(g.semanaCents)}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted">Este mês</dt>
            <dd className="text-lg font-extrabold" data-testid="ganhos-mes">{formatEUR(g.mesCents)}</dd>
          </div>
        </dl>
        {vazio ? (
          <p className="text-sm text-muted">Nenhum recebimento neste período. Toque em Recebi quando algo entrar.</p>
        ) : (
          <>
            <p className="text-xs text-muted">{g.porDia ? "Quanto entrou em cada dia da semana" : "Quanto entrou em cada semana"}</p>
            <GanhosChart barras={g.barras} porDia={g.porDia} />
          </>
        )}
      </div>
    </section>
  );
}
