import {
  createProduct,
  newProductId,
  productFieldsFromInput,
  updateProduct,
  type Product,
  type ProductInput,
} from "@/entities/product";
import { sameTiers, setPriceTiers, type PriceTiers } from "@/entities/product-pricing";
import { deleteWorkspaceImage, uploadWorkspaceImage } from "@/shared/api/storage";
import { parsePesosInput } from "@/shared/lib/money";
import { diffBarcodes, type GalleryItem } from "../model/gallery";
import { changeProductBarcode } from "./barcodes";

export type SaveProductResult = {
  productId: string;
  /** Códigos que el servidor rechazó (ya son de otro producto, inválidos…), con el motivo. */
  barcodeErrors: string[];
};

/**
 * Guarda un producto completo: fotos (sube las nuevas, borra las quitadas), documento, precio
 * directo (si el rol lo puede poner) y códigos por servidor. Los códigos van al final y uno por
 * uno: si alguno falla, el producto queda guardado y se avisa cuál no entró ("avisa y no
 * bloquea").
 */
export async function saveProduct(input: {
  workspaceId: string;
  actorUid: string;
  product: Product | null;
  values: ProductInput;
  gallery: GalleryItem[];
  canSetDirectPrice: boolean;
  /** Los precios privados como estaban (preferente y mayoreo); sólo se escriben si cambian. */
  previousTiers: PriceTiers;
}): Promise<SaveProductResult> {
  const { workspaceId, product, values } = input;
  const productId = product?.id ?? newProductId(workspaceId);
  const folder = `products/${productId}`;

  const images: string[] = [];
  for (const item of input.gallery) {
    images.push(
      item.kind === "url" ? item.url : await uploadWorkspaceImage(workspaceId, folder, item.file),
    );
  }

  const fields = productFieldsFromInput(values);
  if (product) {
    await updateProduct(workspaceId, productId, fields, images);
    const removed = product.images.filter((url) => !images.includes(url));
    await Promise.all(removed.map((url) => deleteWorkspaceImage(url)));
  } else {
    await createProduct(workspaceId, productId, fields, images, input.actorUid);
  }

  if (input.canSetDirectPrice) {
    const tiers = tiersFromInput(values);
    if (!sameTiers(tiers, input.previousTiers)) {
      await setPriceTiers(workspaceId, productId, tiers, input.actorUid);
    }
  }

  const barcodeErrors: string[] = [];
  const { toAssign, toRelease } = diffBarcodes(product?.barcodes ?? [], values.barcodes);
  for (const code of toRelease) {
    await changeProductBarcode(workspaceId, productId, code, "release").catch((error: unknown) =>
      barcodeErrors.push(`${code}: ${error instanceof Error ? error.message : "no se liberó"}`),
    );
  }
  for (const code of toAssign) {
    await changeProductBarcode(workspaceId, productId, code, "assign").catch((error: unknown) =>
      barcodeErrors.push(`${code}: ${error instanceof Error ? error.message : "no se asignó"}`),
    );
  }

  return { productId, barcodeErrors };
}

function cents(raw: string): number | null {
  const parsed = parsePesosInput(raw);
  return parsed === null || Number.isNaN(parsed) ? null : parsed;
}

/** Preferente y mayoreo capturados en el formulario (el esquema ya validó que van completos). */
export function tiersFromInput(
  values: Pick<ProductInput, "directPrice" | "wholesalePrice" | "wholesaleMinQty">,
): PriceTiers {
  const wholesaleCents = cents(values.wholesalePrice);
  const minQty = values.wholesaleMinQty.trim() === "" ? null : Number(values.wholesaleMinQty);
  const wholesale = wholesaleCents !== null && minQty !== null && Number.isInteger(minQty);
  return {
    preferredCents: cents(values.directPrice),
    wholesaleCents: wholesale ? wholesaleCents : null,
    wholesaleMinQty: wholesale ? minQty : null,
  };
}
