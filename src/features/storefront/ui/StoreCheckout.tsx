"use client";

import { CreditCard, Loader2, Send, Store, Truck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { requestPushNotice } from "@/entities/push";
import {
  deliveryAddressSchema,
  shippingFeeCents,
  type Fulfillment,
  type FulfillmentMethod,
} from "@/entities/storefront";
import { createTicket, ticketInputSchema } from "@/entities/ticket";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { placeStoreOrder } from "../api/storefront";
import { cartTotal, toTicketLines, type StoreCartLine } from "../model/cart";

/** Lo que la tienda pública sabe de su entrega (sin `updatedAt`). */
export type StoreFulfillment = Pick<Fulfillment, "pickup" | "delivery">;

const EMPTY_ADDRESS = {
  recipient: "",
  phone: "",
  street: "",
  neighborhood: "",
  postalCode: "",
  city: "",
  state: "",
  references: "",
};

const ADDRESS_FIELDS: Array<{
  key: keyof typeof EMPTY_ADDRESS;
  label: string;
  autoComplete: string;
  inputMode?: "tel" | "numeric";
  wide?: boolean;
}> = [
  { key: "recipient", label: "Quién recibe", autoComplete: "name" },
  { key: "phone", label: "Teléfono de quien recibe", autoComplete: "tel", inputMode: "tel" },
  { key: "street", label: "Calle y número", autoComplete: "address-line1", wide: true },
  { key: "neighborhood", label: "Colonia", autoComplete: "address-level3" },
  { key: "postalCode", label: "Código postal", autoComplete: "postal-code", inputMode: "numeric" },
  { key: "city", label: "Ciudad o municipio", autoComplete: "address-level2" },
  { key: "state", label: "Estado", autoComplete: "address-level1" },
  { key: "references", label: "Referencias (opcional)", autoComplete: "off", wide: true },
];

/**
 * Mandar el pedido (D-12.2): nombre, teléfono, correo opcional y nota. Desde la Fase 18:
 *
 * - **Entrega** (18.4): si la tienda envía, el cliente elige recoger o envío y deja su dirección.
 *   El costo que ve es orientativo: el servidor lo vuelve a calcular con la entrega de la tienda.
 * - **Cobro al pedir** (18.5): el botón dice "Pagar $X" y lleva a Mercado Pago; el ticket nace
 *   cuando el pago se aprueba.
 *
 * Sin nada de eso es el pedido de siempre: no se paga aquí y la ubicación confirma por WhatsApp.
 */
export function StoreCheckout({
  workspaceId,
  locationId,
  storeTitle,
  lines,
  fulfillment = null,
  payOnOrder = null,
  children,
  onPlaced,
  onCheckout,
}: {
  workspaceId: string;
  locationId: string;
  storeTitle: string;
  lines: StoreCartLine[];
  fulfillment?: StoreFulfillment | null;
  /** `minCents`: pedido mínimo de la ubicación para pagar aquí (productos, sin envío). */
  payOnOrder?: { acceptDelayed: boolean; minCents: number } | null;
  /** Lo que va arriba del formulario (las líneas del pedido), dentro de la misma zona con scroll. */
  children?: ReactNode;
  onPlaced: (ticketId: string) => void;
  onCheckout: (url: string) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const deliveryOn = Boolean(fulfillment?.delivery.enabled);
  const pickupOn = !deliveryOn || Boolean(fulfillment?.pickup.enabled);
  const [method, setMethod] = useState<FulfillmentMethod>(pickupOn ? "pickup" : "delivery");
  const [address, setAddress] = useState(EMPTY_ADDRESS);
  const [busy, setBusy] = useState(false);
  const parsed = ticketInputSchema.safeParse({
    customerName: name,
    customerPhone: phone,
    customerEmail: email,
    note,
    whatsappOptIn,
    marketingOptIn,
  });
  const emailError =
    !parsed.success && email.trim()
      ? parsed.error.issues.find((issue) => issue.path[0] === "customerEmail")?.message
      : undefined;
  const delivering = deliveryOn && method === "delivery";
  const parsedAddress = delivering ? deliveryAddressSchema.safeParse(address) : null;
  const addressError =
    parsedAddress && !parsedAddress.success && Object.values(address).some((value) => value.trim())
      ? parsedAddress.error.issues[0]?.message
      : undefined;
  const subtotal = cartTotal(lines);
  const fee = delivering && fulfillment ? shippingFeeCents(fulfillment.delivery, subtotal) : null;
  const total = subtotal + (fee ?? 0);
  const viaServer = deliveryOn || payOnOrder !== null;
  const belowMinimum = payOnOrder !== null && subtotal < payOnOrder.minCents;
  const ready =
    parsed.success &&
    lines.length > 0 &&
    !belowMinimum &&
    (!delivering || Boolean(parsedAddress?.success));

  async function submit() {
    if (!parsed.success || !ready) return;
    setBusy(true);
    try {
      if (!viaServer) {
        const id = await createTicket(workspaceId, locationId, parsed.data, toTicketLines(lines));
        requestPushNotice(workspaceId, "ticket", id);
        onPlaced(id);
        return;
      }
      const result = await placeStoreOrder({
        workspaceId,
        locationId,
        // Lo que escribió el cliente (el servidor lo vuelve a validar con el mismo esquema).
        customer: {
          customerName: name,
          customerPhone: phone,
          customerEmail: email,
          note,
          whatsappOptIn,
          marketingOptIn: marketingOptIn && email.trim() !== "",
        },
        lines: lines.map((line) => ({
          productId: line.productId,
          condition: line.condition,
          qty: line.qty,
        })),
        fulfillment:
          delivering && parsedAddress?.success
            ? { method: "delivery", address: parsedAddress.data }
            : { method: "pickup" },
      });
      if (result.checkoutUrl) onCheckout(result.checkoutUrl);
      else onPlaced(result.ticketId);
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : "No se pudo mandar tu pedido. Revisa tu conexión e inténtalo otra vez.",
      );
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {children}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-name">Tu nombre</Label>
        <Input
          id="store-name"
          autoComplete="name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-phone">Teléfono (WhatsApp)</Label>
        <Input
          id="store-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          maxLength={20}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-email">Correo (opcional)</Label>
        <Input
          id="store-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          maxLength={120}
          aria-invalid={Boolean(emailError)}
          onChange={(event) => setEmail(event.target.value)}
        />
        <p className={emailError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {emailError ?? "Si lo pones, te mandamos el registro de tu pedido."}
        </p>
      </div>
      {/* Fase 20 (D-20.9): el permiso que pedirá Meta para avisos automáticos; sin marcar. */}
      <label className="flex items-start gap-2 text-sm text-foreground">
        <Checkbox
          className="mt-0.5"
          checked={whatsappOptIn}
          onCheckedChange={(checked) => setWhatsappOptIn(checked === true)}
        />
        <span>Quiero recibir avisos de mi pedido por WhatsApp</span>
      </label>
      {email.trim() && (
        <label className="flex items-start gap-2 text-sm text-foreground">
          <Checkbox
            className="mt-0.5"
            checked={marketingOptIn}
            onCheckedChange={(checked) => setMarketingOptIn(checked === true)}
          />
          <span>
            Quiero recibir promociones por correo
            <span className="block text-xs text-muted-foreground">
              Te puedes dar de baja en cualquier correo.
            </span>
          </span>
        </label>
      )}

      {fulfillment && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium text-foreground">Entrega</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["pickup", "delivery"] as const)
              // Sólo lo que la tienda tiene encendido.
              .filter((option) => (option === "delivery" ? deliveryOn : pickupOn))
              .map((option) => {
                const Icon = option === "pickup" ? Store : Truck;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={method === option}
                    onClick={() => setMethod(option)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground transition-colors",
                      method === option &&
                        "border-primary bg-primary/10 font-medium text-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {option === "pickup" ? "Recoger" : "Envío"}
                  </button>
                );
              })}
          </div>
          {method === "pickup" && fulfillment.pickup.note && (
            <p className="text-xs text-muted-foreground">{fulfillment.pickup.note}</p>
          )}
          {delivering && (
            <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
              {(fulfillment.delivery.coverageNote || fulfillment.delivery.note) && (
                <p className="text-xs text-muted-foreground">
                  {[fulfillment.delivery.coverageNote, fulfillment.delivery.note]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {ADDRESS_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className={cn("flex flex-col gap-1.5", field.wide && "sm:col-span-2")}
                  >
                    <Label htmlFor={`store-address-${field.key}`}>{field.label}</Label>
                    <Input
                      id={`store-address-${field.key}`}
                      autoComplete={field.autoComplete}
                      inputMode={field.inputMode}
                      value={address[field.key]}
                      maxLength={field.key === "references" ? 200 : 120}
                      onChange={(event) =>
                        setAddress((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
              {addressError && <p className="text-xs text-destructive">{addressError}</p>}
            </div>
          )}
        </fieldset>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-note">Nota (opcional)</Label>
        <Textarea
          id="store-note"
          value={note}
          maxLength={500}
          placeholder={
            deliveryOn
              ? "Color, horario para recibir…"
              : fulfillment
                ? "Color, cuándo pasas…"
                : "Color, cuándo pasas, si quieres envío…"
          }
          onChange={(event) => setNote(event.target.value)}
        />
      </div>

      {/* Total, aviso y botón fijos abajo del panel; lo demás se desplaza (Elias, 2-dic-2026). */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-1 flex flex-col gap-2 border-t border-border bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {delivering && (
          <dl className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Productos</dt>
              <dd className="font-mono text-foreground">{formatCents(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Envío</dt>
              <dd className="font-mono text-foreground">
                {fee === null ? "Se arregla aparte" : fee === 0 ? "Gratis" : formatCents(fee)}
              </dd>
            </div>
          </dl>
        )}

        <p className="text-xs text-muted-foreground">
          {payOnOrder
            ? `Pagas en Mercado Pago con tarjeta o saldo${payOnOrder.acceptDelayed ? ", o en OXXO (tu pedido espera hasta 3 días a que pagues)" : ""}. El dinero llega directo a ${storeTitle}.${fee === null && delivering ? " El envío se arregla aparte con la tienda." : ""}`
            : "No se cobra aquí: te confirmamos disponibilidad y precio final por WhatsApp."}
        </p>
        {belowMinimum && payOnOrder && (
          <p className="text-xs font-medium text-destructive">
            El pedido mínimo para pagar en línea es de {formatCents(payOnOrder.minCents)} en
            productos (sin contar el envío). Te faltan{" "}
            <span className="font-mono">{formatCents(payOnOrder.minCents - subtotal)}</span>.
          </p>
        )}
        <Button type="submit" disabled={busy || isOffline || !ready}>
          {busy ? <Loader2 className="animate-spin" /> : payOnOrder ? <CreditCard /> : <Send />}
          {payOnOrder ? "Pagar" : "Mandar pedido"} ·{" "}
          <span className="font-mono">{formatCents(total)}</span>
        </Button>
      </div>
    </form>
  );
}
