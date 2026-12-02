"use client";

import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { Dashboard } from "@/lib/dashboard/types";

export default function GanhosChart({ barras, porDia }: { barras: Dashboard["ganhos"]["barras"]; porDia: boolean }) {
  const data = barras.map((b) => ({ rotulo: b.rotulo, ganho: b.cents / 100 }));
  return (
    <div className="h-44" role="img" aria-label={porDia ? "Ganhos de cada dia da semana" : "Ganhos de cada semana"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
          <XAxis dataKey="rotulo" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `€${v}`} width={48} />
          <Bar dataKey="ganho" fill="var(--color-brand)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
