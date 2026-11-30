import { formatCents } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";

export type MoneySummaryRow = {
  label: string;
  /** Centavos; negativo pinta el signo menos (un descuento). `null` = "—". */
  cents: number | null;
  /** Texto pequeño bajo la etiqueta (la tasa, de dónde sale). */
  hint?: string | null;
  tone?: "default" | "muted" | "positive" | "negative";
};

/**
 * Resumen de una cotización o una venta (Ajustes 8, patrón "Resumen matemático" de Runa Forge):
 * renglones con su importe y el total resaltado. Lo que se calcula lo decide quien lo usa; esto
 * sólo lo pinta igual en todas partes.
 */
export function MoneySummary({
  rows,
  total,
  after = [],
  className,
}: {
  rows: MoneySummaryRow[];
  total: { label: string; cents: number };
  /** Renglones bajo el total (IVA incluido, costo, ganancia, pagado, saldo). */
  after?: MoneySummaryRow[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2.5 text-sm", className)}>
      {rows.map((row) => (
        <Row key={row.label} row={row} />
      ))}
      <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5">
        <span className="font-medium text-foreground">{total.label}</span>
        <span className="font-mono text-lg font-semibold text-primary-text">
          {formatCents(total.cents)}
        </span>
      </div>
      {after.length > 0 && (
        <div className="flex flex-col gap-2.5 border-t border-border pt-2.5">
          {after.map((row) => (
            <Row key={row.label} row={row} />
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ row }: { row: MoneySummaryRow }) {
  const tone = {
    default: "text-foreground",
    muted: "text-muted-foreground",
    positive: "text-primary-text",
    negative: "text-destructive",
  }[row.tone ?? "default"];
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="flex min-w-0 flex-col text-muted-foreground">
        {row.label}
        {row.hint && <span className="text-xs">{row.hint}</span>}
      </span>
      <span className={cn("shrink-0 font-mono", tone)}>
        {row.cents === null
          ? "—"
          : row.cents < 0
            ? `−${formatCents(-row.cents)}`
            : formatCents(row.cents)}
      </span>
    </div>
  );
}
