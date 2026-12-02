import { brandKey, scopedThemeCss, themeCss, type WorkspaceTheme } from "../model/theme";
import { BrandStyle } from "./BrandStyle";

export { BrandStyle } from "./BrandStyle";

/**
 * Contenedor de la tienda pública y del login de una bodega: aplica la marca y, si la bodega lo
 * eligió, fuerza el esquema claro u oscuro (las clases `.light`/`.dark` de `globals.css` funcionan
 * anidadas).
 *
 * La marca sale del servidor acotada a este contenedor (`data-brand`), para que el primer pintado
 * ya lleve los colores sin tocar `<html>`; `BrandStyle` la extiende a los diálogos al hidratar y la
 * quita al salir (hotfix 1.0.1).
 */
export function BrandFrame({
  theme,
  children,
}: {
  theme: WorkspaceTheme | null | undefined;
  children: React.ReactNode;
}) {
  const scheme = theme?.colorScheme ?? "system";
  const global = theme ? themeCss(theme) : null;
  const key = global ? brandKey(global) : null;
  const css = theme && key ? scopedThemeCss(theme, `[data-brand="${key}"]`) : null;
  return (
    <div
      data-brand={key ?? undefined}
      className={`runa-brand ${scheme === "system" ? "" : scheme} flex min-h-svh flex-1 flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-foreground`}
    >
      {css && <style>{css}</style>}
      <BrandStyle theme={theme} />
      {children}
    </div>
  );
}
