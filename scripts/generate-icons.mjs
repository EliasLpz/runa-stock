/**
 * Rasteriza la marca de Runa Stock (runas R + S, patrón de Runa Forge) a los íconos de la PWA y al
 * favicon. Fuentes: `public/icons/icon-mark.svg` (con fondo, para "any") e
 * `icon-mark-maskable.svg` (la marca dentro de la zona segura del 80 %, para "maskable": Android
 * recorta el ícono en círculo o en gota y sin ese margen se come las puntas).
 *
 * Se corre a mano cuando cambia la marca; los PNG y el `.ico` viajan versionados para que un
 * despliegue nunca dependa de esta corrida:
 *
 *   node scripts/generate-icons.mjs
 *
 * `sharp` llega como dependencia transitiva de Next (optimización de imágenes), igual que en Runa
 * Forge; no se declara aparte porque este script no corre en ningún build ni en CI.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.join(import.meta.dirname, "..");
const iconsDir = path.join(root, "public", "icons");
const mark = readFileSync(path.join(iconsDir, "icon-mark.svg"));
const maskable = readFileSync(path.join(iconsDir, "icon-mark-maskable.svg"));

const jobs = [
  { source: mark, out: "icon-192.png", size: 192 },
  { source: mark, out: "icon-512.png", size: 512 },
  { source: maskable, out: "icon-maskable-512.png", size: 512 },
  { source: mark, out: "apple-touch-icon.png", size: 180 },
];

for (const job of jobs) {
  await sharp(job.source, { density: 300 })
    .resize(job.size, job.size)
    .png()
    .toFile(path.join(iconsDir, job.out));
  console.log(`✓ ${job.out}`);
}

/**
 * `favicon.ico` con PNG embebidos (16, 32 y 48). El formato ICO acepta PNG dentro desde Vista y
 * todos los navegadores lo leen; armarlo a mano evita otra dependencia sólo para esto.
 */
const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map((size) => sharp(mark, { density: 300 }).resize(size, size).png().toBuffer()),
);
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reservado
header.writeUInt16LE(1, 2); // 1 = ícono
header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const entries = images.map((image, index) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(sizes[index], 0);
  entry.writeUInt8(sizes[index], 1);
  entry.writeUInt8(0, 2); // sin paleta
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4); // planos
  entry.writeUInt16LE(32, 6); // bits por pixel
  entry.writeUInt32LE(image.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += image.length;
  return entry;
});
writeFileSync(
  path.join(root, "src", "app", "favicon.ico"),
  Buffer.concat([header, ...entries, ...images]),
);
console.log("✓ src/app/favicon.ico");

// `src/app/icon.png` es el ícono que Next enlaza solo (convención de archivos). PNG y no SVG desde la
// 1.2.0: en el dominio propio de una bodega `src/proxy.ts` sirve ahí su ícono, que es PNG, y un
// `<link type="image/svg+xml">` no lo aceptaría.
copyFileSync(path.join(iconsDir, "icon-192.png"), path.join(root, "src", "app", "icon.png"));
console.log("✓ src/app/icon.png");
copyFileSync(
  path.join(iconsDir, "apple-touch-icon.png"),
  path.join(root, "src", "app", "apple-icon.png"),
);
console.log("✓ src/app/apple-icon.png");
