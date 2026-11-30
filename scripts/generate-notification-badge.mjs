/**
 * Rasteriza `public/icons/icon-badge.svg` a `public/icons/badge-96.png` (Ajustes 3, copiado de Runa Forge).
 *
 * Por qué un PNG y no el SVG directo: Chrome en Android **no** acepta SVG en el `badge` de una
 * notificación — el icono pequeño de la barra de estado. Y por qué monocromo con fondo
 * transparente: Android descarta el color del badge y lo usa como máscara de alfa, así que un
 * icono con fondo sale como un cuadro blanco sólido, que es justo el defecto que este archivo
 * corrige.
 *
 * 96x96 porque el badge se dibuja a 24dp y xxxhdpi (4x) es la densidad más alta que hay que
 * cubrir. Se ejecuta a mano cuando cambia la marca; el PNG viaja versionado en el repo para que
 * un despliegue nunca dependa de esta corrida:
 *
 *   node scripts/generate-notification-badge.mjs
 *
 * `sharp` llega como dependencia transitiva de Next (optimización de imágenes); no se declara
 * aparte porque este script no corre en ningún build ni en CI.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "public", "icons", "icon-badge.svg");
const target = join(root, "public", "icons", "badge-96.png");

const info = await sharp(readFileSync(source))
  .resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(target);

console.log(`badge generado: ${target} (${info.width}x${info.height}, ${info.size} bytes)`);
