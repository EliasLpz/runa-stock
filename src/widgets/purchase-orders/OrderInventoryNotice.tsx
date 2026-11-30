import { CircleCheck, Info } from "lucide-react";
import { orderPendingQty, type PurchaseOrder } from "@/entities/purchase-order";

/**
 * Aviso de la orden abierta (Ajustes 10): cuándo entra la mercancía al inventario y qué falta para
 * cerrarla. Hacía falta porque se creía que todo entraba hasta cerrar la orden, y no: entra al
 * clasificar. Cerrar sólo pone candado (y exige nada por revisar y los lotes prorrateados).
 */
export function OrderInventoryNotice({
  order,
  showsCosts,
}: {
  order: Pick<PurchaseOrder, "status" | "lines">;
  showsCosts: boolean;
}) {
  if (order.status === "closed") return null;
  const toReview = orderPendingQty(order);
  const bundles = order.lines.filter((line) => line.kind === "bundle");
  const unallocated = bundles.filter((line) => line.allocation !== "allocated").length;
  const inStock = order.lines.reduce((sum, line) => sum + line.receivedQty, 0);
  const missing: string[] = [];
  if (toReview > 0) missing.push(`clasificar ${toReview} pieza${toReview === 1 ? "" : "s"}`);
  if (unallocated > 0) {
    missing.push(
      `prorratear ${unallocated} ${unallocated === 1 ? "lote surtido" : "lotes surtidos"}`,
    );
  }
  const ready = inStock > 0 && missing.length === 0;

  return (
    <section
      aria-label="Cuándo entra al inventario"
      className="flex flex-col gap-2 rounded-xl border border-border bg-muted/60 p-4 text-sm"
    >
      <p className="flex items-center gap-2 font-medium text-foreground">
        <Info className="size-4 shrink-0 text-primary-text" aria-hidden />
        ¿Cuándo entra al inventario?
      </p>
      <ol className="flex list-decimal flex-col gap-1 pl-9 text-muted-foreground">
        <li>
          <strong className="font-medium text-foreground">Contar</strong>: lo contado queda por
          revisar y <strong className="font-medium text-foreground">todavía no</strong> está en el
          inventario.
        </li>
        <li>
          <strong className="font-medium text-foreground">Clasificar</strong>: cada pieza
          clasificada entra al inventario en ese momento y ya se vende o se asigna, aunque la orden
          siga abierta.
        </li>
        {bundles.length > 0 && (
          <li>
            <strong className="font-medium text-foreground">Prorratear el lote</strong>: reparte lo
            que pagaste entre sus piezas.
            {showsCosts &&
              " Mientras no, lo que se venda de ese lote queda con el costo pendiente en los reportes."}
          </li>
        )}
        <li>
          <strong className="font-medium text-foreground">Cerrar la orden</strong>: no mete nada
          más; le pone candado para que ya no se cuente ni se edite.
        </li>
      </ol>
      {missing.length > 0 && (
        <p className="pl-6 text-foreground">Falta {missing.join(" y ")} para poder cerrarla.</p>
      )}
      {ready && (
        <p className="flex items-center gap-1.5 pl-6 text-foreground">
          <CircleCheck className="size-4 shrink-0 text-primary-text" aria-hidden />
          Todo lo contado ya está en el inventario: si ya no llega nada más, ciérrala.
        </p>
      )}
    </section>
  );
}
