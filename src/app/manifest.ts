import type { MetadataRoute } from "next";

/**
 * Manifiesto de la PWA (patrón de Runa Forge). `start_url` es `/login` y no `/`: la landing sólo
 * vive en el dominio de la plataforma, y `/login` con sesión abierta lleva directo al panel. En el
 * dominio propio de una bodega `/login` es su login con su marca (`src/proxy.ts`), así que la app
 * instalada desde ahí abre la bodega correcta.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Runa Stock",
    short_name: "Runa Stock",
    description:
      "Inventario para bodegas y sus puntos de venta: compras, asignaciones, ventas, cuenta corriente y tienda en línea.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#09090b",
    theme_color: "#09090b",
    lang: "es",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
