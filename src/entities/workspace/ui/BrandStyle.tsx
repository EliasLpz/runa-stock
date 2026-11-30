"use client";

import { useLayoutEffect } from "react";
import { themeCss, type WorkspaceTheme } from "../model/theme";

/**
 * Marca de la bodega en todo el documento (D-13.2): panel, diálogos y avisos que se montan en
 * `body`. Sin colores elegidos no pinta nada y se queda el tema de Runa Stock.
 *
 * Va en `<head>` desde un efecto y no como `<style>` en el árbol (hotfix 1.0.1): con
 * `cacheComponents`, Next oculta la ruta anterior con `<Activity>` pero deja su DOM, así que un
 * `<style>` global seguía pintando el login general y las demás pantallas con la marca de la
 * última bodega abierta. `<Activity>` sí desmonta los efectos al ocultar: al salir de la bodega,
 * la marca se va.
 */
export function BrandStyle({ theme }: { theme: WorkspaceTheme | null | undefined }) {
  const css = theme ? themeCss(theme) : null;
  useLayoutEffect(() => {
    if (!css) return;
    const style = document.createElement("style");
    style.dataset.runaBrand = "";
    style.textContent = css;
    document.head.appendChild(style);
    return () => style.remove();
  }, [css]);
  return null;
}
