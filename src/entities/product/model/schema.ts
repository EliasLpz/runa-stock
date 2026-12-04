import { z } from "zod";
import { parsePesosInput } from "@/shared/lib/money";

/** D-3.5: hasta 6 fotos por producto. */
export const MAX_PRODUCT_IMAGES = 6;
export const MAX_BARCODES_PER_PRODUCT = 20;

/**
 * Código de barras (D-3.3): lo que la pistola teclea, sin espacios ni `/` (es parte del id del
 * índice `barcodeIndex/{code}`), de 1 a 64 caracteres ASCII visibles. Se respeta mayúscula y
 * minúscula: Code128 las distingue.
 */
export const BARCODE_PATTERN = /^[!-.0-~]{1,64}$/;

export function normalizeBarcode(raw: string): string | null {
  const code = raw.trim();
  return BARCODE_PATTERN.test(code) ? code : null;
}

export const productSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  brand: z.string().max(60).nullable(),
  model: z.string().max(80).nullable(),
  category: z.string().max(60).nullable(),
  /** Los escribe sólo el servidor (`/api/catalog/barcodes`), con unicidad por bodega. */
  barcodes: z.array(z.string()),
  supplierId: z.string().nullable(),
  images: z.array(z.string()).max(MAX_PRODUCT_IMAGES),
  /** Precio público de mercado, en centavos (D-3.4). Lo ven todos y la tienda. */
  publicPriceCents: z.number().int().nonnegative().nullable(),
  /** D-3.2: se rastrea por unidad (serie/IMEI) o por cantidad. */
  serialized: z.boolean(),
  notes: z.string().max(1000).nullable(),
  /**
   * Se vende en línea (Ajustes 2): la puerta general del catálogo para todas las tiendas. Sin el
   * campo (productos de antes) vale `true`, así nada desaparece de una vitrina el día del cambio.
   * Encima de esto cada tienda sigue con su modo "todo" o "elegir".
   */
  onlineVisible: z.boolean().default(true),
  createdAt: z.number(),
  createdBy: z.string().nullable().optional(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable(),
});
export type Product = z.infer<typeof productSchema>;

const priceField = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(parsePesosInput(value)), "Precio inválido (ej. 1250.50)");

/** Captura del formulario: precios en pesos como texto, se guardan en centavos. */
export const productInputSchema = z
  .object({
    name: z.string().trim().min(1, "Ponle un nombre").max(120, "Máximo 120 caracteres"),
    brand: z.string().trim().max(60, "Máximo 60 caracteres"),
    model: z.string().trim().max(80, "Máximo 80 caracteres"),
    category: z.string().trim().max(60, "Máximo 60 caracteres"),
    supplierId: z.string(),
    publicPrice: priceField,
    /** Precio preferente (Fase 27; antes "venta directa"). */
    directPrice: priceField,
    /** Precio de mayoreo y desde cuántas piezas (Fase 27): los dos o ninguno. */
    wholesalePrice: priceField,
    wholesaleMinQty: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || (/^\d+$/.test(value) && Number(value) >= 2),
        "Desde 2 piezas o más",
      ),
    serialized: z.boolean(),
    notes: z.string().trim().max(1000, "Máximo 1000 caracteres"),
    onlineVisible: z.boolean(),
    barcodes: z.array(z.string()).max(MAX_BARCODES_PER_PRODUCT, "Máximo 20 códigos"),
  })
  .superRefine((input, ctx) => {
    const hasPrice = input.wholesalePrice !== "";
    const hasQty = input.wholesaleMinQty !== "";
    if (hasPrice && !hasQty) {
      ctx.addIssue({
        code: "custom",
        path: ["wholesaleMinQty"],
        message: "¿Desde cuántas piezas?",
      });
    }
    if (hasQty && !hasPrice) {
      ctx.addIssue({
        code: "custom",
        path: ["wholesalePrice"],
        message: "Pon el precio de mayoreo",
      });
    }
  });
export type ProductInput = z.infer<typeof productInputSchema>;

/** Datos que se copian al duplicar (D-3.3: los códigos no se heredan; las fotos tampoco, porque
 * viven en la carpeta del producto original y se borrarían con él). */
export function duplicateProductInput(
  product: Product,
  directPriceCents: number | null,
  name: string = copyName(product.name, []),
): Omit<ProductInput, "publicPrice" | "directPrice" | "wholesalePrice" | "wholesaleMinQty"> & {
  publicPriceCents: number | null;
  directPriceCents: number | null;
} {
  return {
    name,
    brand: product.brand ?? "",
    model: product.model ?? "",
    category: product.category ?? "",
    supplierId: product.supplierId ?? "",
    publicPriceCents: product.publicPriceCents,
    directPriceCents,
    serialized: product.serialized,
    notes: product.notes ?? "",
    // Como en Runa Forge: la copia nace oculta de la tienda hasta que alguien la revise.
    onlineVisible: false,
    barcodes: [],
  };
}

/** Nombre para listas y tickets: "Producto · Marca Modelo". */
export function productDisplayName(product: Pick<Product, "name" | "brand" | "model">): string {
  const detail = [product.brand, product.model].filter(Boolean).join(" ");
  return detail ? `${product.name} · ${detail}` : product.name;
}

/**
 * Nombre de la copia: "X (copia)", y "X (copia 2)", "X (copia 3)"… si ya existe, para que se
 * encuentre en la tabla justo después de duplicar (patrón de Runa Forge).
 */
export function copyName(name: string, existingNames: string[]): string {
  const taken = new Set(existingNames.map((value) => value.trim().toLowerCase()));
  const base = name.replace(/ \(copia(?: \d+)?\)$/, "");
  for (let index = 1; ; index += 1) {
    const suffix = index === 1 ? " (copia)" : ` (copia ${index})`;
    const candidate = `${base.slice(0, 120 - suffix.length)}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
