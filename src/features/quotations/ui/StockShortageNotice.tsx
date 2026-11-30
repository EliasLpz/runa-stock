import { PackageX } from "lucide-react";
import { CONDITION_LABELS } from "@/entities/inventory";
import type { EditorShortage } from "../model/editor";

/**
 * Aviso de que las existencias no alcanzan para lo que se está cotizando (como Runa Forge).
 *
 * **Avisa y se aparta**: no deshabilita nada ni pide confirmación, porque quien cotiza sabe cosas
 * que el inventario no (que llega mercancía, que el cliente acepta otra calidad). Dice qué falta y
 * cuánto para poder pedirlo antes de prometer. Al aprobar se vuelve a avisar, ya con la venta.
 */
export function StockShortageNotice({
  shortages,
  locationName,
}: {
  shortages: EditorShortage[];
  locationName: string;
}) {
  if (shortages.length === 0) return null;
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3 text-sm"
    >
      <p className="flex items-start gap-1.5 font-medium text-destructive">
        <PackageX className="mt-0.5 size-4 shrink-0" aria-hidden />
        {shortages.length === 1
          ? `Con lo que hay en ${locationName} no alcanza para un producto`
          : `Con lo que hay en ${locationName} no alcanza para ${shortages.length} productos`}
      </p>
      <ul className="flex flex-col gap-1.5">
        {shortages.map((shortage) => (
          <li key={`${shortage.productId}|${shortage.condition}`} className="flex flex-col text-xs">
            <span className="text-foreground">
              {shortage.name}{" "}
              <span className="text-muted-foreground">
                · {CONDITION_LABELS[shortage.condition]}
              </span>
            </span>
            <span className="text-muted-foreground">
              faltan <span className="font-mono text-destructive">{shortage.missing}</span> (pides{" "}
              <span className="font-mono">{shortage.required}</span>, hay{" "}
              <span className="font-mono">{shortage.available}</span>)
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Es sólo un aviso: puedes emitirla igual. Sirve para pedir mercancía antes de prometer.
      </p>
    </div>
  );
}
