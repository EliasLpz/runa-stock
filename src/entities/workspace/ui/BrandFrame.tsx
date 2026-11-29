import { themeCss, type WorkspaceTheme } from "../model/theme";

/**
 * Inyecta la marca de la bodega como variables CSS (D-13.2). Sin colores elegidos no pinta nada y
 * se queda el tema de Runa Stock. No es cliente ni servidor: sirve en el panel y en la tienda.
 */
export function BrandStyle({ theme }: { theme: WorkspaceTheme | null | undefined }) {
  const css = theme ? themeCss(theme) : null;
  return css ? <style>{css}</style> : null;
}

/**
 * Contenedor de la tienda pública: aplica la marca y, si la bodega lo eligió, fuerza el esquema
 * claro u oscuro (las clases `.light`/`.dark` de `globals.css` funcionan anidadas).
 */
export function BrandFrame({
  theme,
  children,
}: {
  theme: WorkspaceTheme | null | undefined;
  children: React.ReactNode;
}) {
  const scheme = theme?.colorScheme ?? "system";
  return (
    <div
      className={`runa-brand ${scheme === "system" ? "" : scheme} flex min-h-svh flex-1 flex-col bg-background text-foreground`}
    >
      <BrandStyle theme={theme} />
      {children}
    </div>
  );
}
