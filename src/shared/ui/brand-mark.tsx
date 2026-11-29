import { cn } from "@/shared/lib/utils";

/**
 * Trazos de la marca: runa R (izquierda, la misma de Runa Forge) ligada a la runa S (Sowilo, el
 * zigzag de la derecha). Fuente única: `public/icons/icon-mark.svg` y los íconos de la PWA repiten
 * este mismo trazo (`scripts/generate-icons.mjs`).
 */
export const BRAND_MARK_PATH =
  "M370,80 L370,520 M370.44,299.13 L256.55,185.25 M366.5,87.37 L256.47,197.4 " +
  "M366.5,301.37 L256.47,411.4 M545.66,85.34 L430.44,200.56 L545.66,399.44 L430.44,514.66";

/**
 * Marca de Runa Stock (runas R + S). `stroke="currentColor"` para heredar el color como un ícono;
 * por omisión `text-primary-text`, que en la Fase 13 toma el color de cada bodega.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="181 80 440 440"
      fill="none"
      stroke="currentColor"
      strokeWidth="36"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-6 shrink-0 text-primary-text", className)}
      aria-hidden="true"
    >
      <path d={BRAND_MARK_PATH} />
    </svg>
  );
}
