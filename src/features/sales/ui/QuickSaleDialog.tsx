"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  changeCents,
  MethodSelect,
  methodTakesReference,
  PaymentReferenceField,
  type ManualPaymentMethod,
} from "@/entities/sale";
import { CustomerPicker } from "@/features/customers";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { parsePesosInput } from "@/shared/lib/money";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { SlideToConfirm } from "@/shared/ui/slide-to-confirm";
import { createSale } from "../api/sales";
import { useSellData } from "../lib/useSellData";
import { cartToLines, cartTotalCents, repriceLines } from "../model/cart";
import { useQuickCart } from "../model/quick-cart-store";
import { CartEditor } from "./CartEditor";

/**
 * Venta rápida (D-7.3): cajón inferior en el teléfono y diálogo centrado en la computadora
 * (`responsive-dialog`, patrón de Runa Forge), con escáner. "Cobrado" es el total; "Paga con" sólo
 * calcula el cambio y no se guarda. Cliente opcional. Avisa y no bloquea bajo referencia.
 */
export function QuickSaleDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const { workspaceId, access, context, customers } = useSellData(open);
  // El carrito vive fuera del cajón (4-dic-2026): también se llena desde Existencias e Inventario.
  const { lines, setLines, customerId, setCustomerId, clear } = useQuickCart(access.locationId);
  // Cliente preferente (Fase 27): en la principal se le sugiere el precio preferente.
  const preferredOf = (id: string | null) =>
    access.atMain && Boolean(customers.find((customer) => customer.id === id)?.preferred);
  const preferred = preferredOf(customerId);
  function chooseCustomer(id: string | null) {
    setCustomerId(id);
    setLines((current) => repriceLines(current, context, preferredOf(id)));
  }
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const [paysWith, setPaysWith] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const payload = cartToLines(lines, context);
  const total = cartTotalCents(lines, context);
  const paysWithCents = parsePesosInput(paysWith);
  const change =
    paysWithCents !== null && !Number.isNaN(paysWithCents)
      ? changeCents(total, paysWithCents)
      : null;

  async function charge() {
    if (!payload || !access.locationId) return;
    setBusy(true);
    try {
      const result = await createSale(workspaceId, {
        locationId: access.locationId,
        origin: "quick",
        customerId,
        lines: payload,
        paidCents: total,
        method,
        reference: methodTakesReference(method) ? reference : null,
        notes: null,
      });
      toast.success(`${result.folio} cobrada · ${formatCents(total)}`);
      for (const warning of result.warnings) toast.warning(warning);
      clear();
      setPaysWith("");
      setReference("");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cobrar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Venta rápida</DialogTitle>
          <DialogDescription>{access.locationName}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {lines.length > 0 && (
            <div className="flex justify-end">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" size="sm" variant="ghost">
                    <Trash2 />
                    Vaciar carrito
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Vaciar el carrito?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Se quita todo lo que llevas y el cliente. No se cobra nada.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={clear}>Vaciar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
          <CartEditor
            context={context}
            lines={lines}
            onChange={setLines}
            atMain={access.atMain}
            preferred={preferred}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <CustomerPicker
              workspaceId={workspaceId}
              locationId={access.locationId ?? "main"}
              locationName={access.locationName}
              customers={customers}
              value={customerId}
              onChange={chooseCustomer}
            />
            <MethodSelect value={method} onChange={setMethod} />
          </div>
          <PaymentReferenceField
            method={method}
            value={reference}
            onChange={setReference}
            id="quick-reference"
          />
          {method === "cash" && (
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="quick-pays-with">Paga con</Label>
                <Input
                  id="quick-pays-with"
                  inputMode="decimal"
                  className="font-mono"
                  placeholder="0.00"
                  value={paysWith}
                  onChange={(event) => setPaysWith(event.target.value)}
                />
              </div>
              <p className="pb-2 text-sm text-muted-foreground">
                Cambio{" "}
                <span className="font-mono text-lg text-foreground">
                  {change === null ? "—" : formatCents(change)}
                </span>
              </p>
            </div>
          )}
        </DialogBody>
        <DialogFooter className="sm:flex-col sm:justify-stretch">
          {/* Deslizar para cobrar (4-dic-2026): un toque por error en el teléfono ya no cobra. */}
          <SlideToConfirm
            label={payload ? `Desliza para cobrar ${formatCents(total)}` : "Agrega lo que se lleva"}
            onConfirm={() => void charge()}
            disabled={isOffline || !payload}
            busy={busy}
          />
          {isOffline && (
            <p className="text-center text-xs text-destructive">
              Sin conexión: no se puede vender.
            </p>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
