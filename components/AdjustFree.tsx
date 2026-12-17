"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { adjustFreeAction, undoAdjustmentAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { MoneyField } from "@/components/ui/MoneyField";
import { UndoToast } from "@/components/UndoToast";
import { checkFreeAdjustment } from "@/lib/engine";
import { formatEUR, type Cents } from "@/lib/money";

/**
 * "Ajustar" o livre para gastar da semana: o usuário digita o valor que deveria constar
 * e o app grava a diferença como um ajuste no extrato (com "Desfazer").
 */
export function AdjustFree({ freeLeftCents }: { freeLeftCents: Cents }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [newCents, setNewCents] = useState(Math.max(freeLeftCents, 0));
  const [fieldKey, setFieldKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ adjustmentId: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const check = checkFreeAdjustment(freeLeftCents, newCents);

  const start = () => {
    setNewCents(Math.max(freeLeftCents, 0));
    setFieldKey((k) => k + 1);
    setError(null);
    setOpen(true);
  };

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await adjustFreeAction(newCents);
      if (result.ok) {
        setOpen(false);
        setToast({ adjustmentId: result.adjustmentId });
      } else {
        setError(result.error);
      }
    });

  return (
    <>
      <button
        type="button"
        onClick={start}
        aria-label="Ajustar o livre para gastar"
        className="-mr-2 flex min-h-11 items-center px-2 text-xs font-bold underline underline-offset-2"
      >
        Ajustar
      </button>

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-label="Ajustar o livre para gastar"
        className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-2xl bg-surface p-5 text-ink backdrop:bg-black/40"
      >
        <div className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-extrabold">Ajustar o livre</h2>
            <p className="text-sm text-muted" data-testid="current-free">
              Livre para gastar agora: <strong className="text-ink">{formatEUR(freeLeftCents)}</strong>
            </p>
          </div>

          <MoneyField
            key={fieldKey}
            label="Quanto deveria constar de livre"
            value={newCents}
            onChange={(c) => setNewCents(c)}
          />

          {check.ok && (
            <p className="text-sm text-muted" data-testid="free-effect">
              {check.deltaCents > 0
                ? `O livre aumenta ${formatEUR(check.deltaCents)} e passa a ser ${formatEUR(newCents)}.`
                : `O livre diminui ${formatEUR(-check.deltaCents)} e passa a ser ${formatEUR(newCents)}.`}{" "}
              Isso não muda suas contas nem metas. A correção fica no extrato e dá para desfazer.
            </p>
          )}
          {!check.ok && newCents !== Math.max(freeLeftCents, 0) && <FormError>{check.error}</FormError>}
          {error && <FormError>{error}</FormError>}

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={pending || !check.ok} onClick={submit}>
              {pending ? "Salvando…" : "Confirmar"}
            </Button>
          </div>
        </div>
      </dialog>

      {toast && (
        <UndoToast
          key={toast.adjustmentId}
          message="Livre ajustado"
          onUndo={() => undoAdjustmentAction(toast.adjustmentId)}
          onClose={() => setToast(null)}
        />
      )}
    </>
  );
}
