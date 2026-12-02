"use client";

import { useState, useTransition } from "react";
import { payBillAheadAction } from "@/app/(app)/contas/actions";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { formatDateChip } from "@/lib/engine";
import { formatEUR } from "@/lib/money";

/**
 * "Já paguei" ANTES do vencimento. Aparece quando o valor da conta já está todo guardado: não
 * precisa esperar a data para dizer que pagou. Pede uma confirmação curta (não tem desfazer).
 */
export function PayBillAhead({ billId, name, amountCents, due }: { billId: string; name: string; amountCents: number; due: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      setError(null);
      const result = await payBillAheadAction(billId);
      if (!result.ok) setError(result.error);
      else setConfirming(false);
    });

  if (!confirming) {
    return (
      <Button variant="outline" aria-label={`Já paguei ${name}`} onClick={() => setConfirming(true)}>
        Já paguei
      </Button>
    );
  }

  return (
    <div role="group" aria-label={`Confirmar que ${name} foi paga`} className="space-y-3 rounded-card border border-line bg-surface p-4">
      <p className="text-sm font-semibold">
        Você já pagou {name} ({formatEUR(amountCents)})?
      </p>
      <p className="text-xs text-muted">
        O valor guardado vira o pagamento do vencimento de {formatDateChip(due, "")} e a conta passa para o próximo.
      </p>
      {error && <FormError>{error}</FormError>}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>
          Cancelar
        </Button>
        <Button disabled={pending} onClick={confirm}>
          {pending ? "Salvando…" : "Sim, já paguei"}
        </Button>
      </div>
    </div>
  );
}
