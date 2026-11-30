import { MAX_BARCODES_PER_PRODUCT, normalizeBarcode, productSchema } from "./schema";

export { MAX_BARCODES_PER_PRODUCT, normalizeBarcode };

const productDataSchema = productSchema.omit({ id: true });

/** Documento de producto leído por el Admin SDK. `null` si no existe o no cumple el esquema. */
export function parseProductData(data: Record<string, unknown> | undefined) {
  if (!data) return null;
  const parsed = productDataSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
