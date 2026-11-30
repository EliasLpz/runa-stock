import { FileText, Receipt } from "lucide-react";
import { cn } from "@/shared/lib/utils";

const COPY = {
  sale: {
    Icon: Receipt,
    title: "Venta: se cobra y se entrega ya",
    body: "Al precio de tu lista (o el que acuerdes en el momento), la mercancía sale del inventario al guardar. Si hay que pactar algo antes, usa una cotización.",
  },
  quotation: {
    Icon: FileText,
    title: "Cotización: primero se acuerda, luego se vende",
    body: "Para dejar por escrito un precio especial, un descuento, un anticipo o condiciones. No mueve inventario: al aprobarla se vuelve venta. Si el cliente paga al precio de lista, haz una venta directa.",
  },
} as const;

/**
 * Venta o cotización (Ajustes 9): la misma explicación que el ticket en las pantallas de cada una,
 * porque la duda de cuál usar sale justo ahí.
 */
export function SellModeHint({ mode, className }: { mode: keyof typeof COPY; className?: string }) {
  const { Icon, title, body } = COPY[mode];
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border border-border bg-muted/40 p-3 text-sm",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
      <div className="flex flex-col gap-0.5">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
