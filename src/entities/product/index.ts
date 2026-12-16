export {
  createProduct,
  newProductId,
  parseProduct,
  productFieldsFromInput,
  setProductArchived,
  setProductsOnlineVisible,
  subscribeProduct,
  subscribeProducts,
  updateProduct,
} from "./api/products";
export { useProduct, useProducts } from "./lib/useProducts";
export {
  BARCODE_PATTERN,
  copyName,
  duplicateProductInput,
  MAX_BARCODES_PER_PRODUCT,
  MAX_PRODUCT_IMAGES,
  normalizeBarcode,
  productDisplayName,
  productInputSchema,
  productSchema,
} from "./model/schema";
export type { Product, ProductInput } from "./model/schema";
export { newProductFromQuery } from "./model/scanned";
