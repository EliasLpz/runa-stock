import type { PurchaseOrder, PurchaseOrderInput } from "@/entities/purchase-order";
import { authedFetch } from "@/shared/api/authed-fetch";
import { deleteWorkspaceImage, uploadWorkspaceImage } from "@/shared/api/storage";
import type { GalleryItem } from "@/shared/lib/gallery";
import type { PurchaseOrderFormValues } from "../model/form";
import { formToInput } from "../model/form";

type Warnings = { warnings: string[] };

export function createPurchaseOrder(workspaceId: string, order: PurchaseOrderInput) {
  return authedFetch<{ orderId: string; folio: string } & Warnings>(
    "/api/inventory/purchase-orders",
    { method: "POST", body: JSON.stringify({ workspaceId, order }) },
  );
}

export function updatePurchaseOrder(
  workspaceId: string,
  orderId: string,
  order: PurchaseOrderInput,
) {
  return authedFetch<Warnings>(`/api/inventory/purchase-orders/${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ workspaceId, order }),
  });
}

/** Confirma o corrige el costo por pieza de una línea al recibir. */
export function setLineUnitCost(input: {
  workspaceId: string;
  orderId: string;
  lineId: string;
  unitCostCents: number;
}) {
  return authedFetch<{ classified: number }>(
    `/api/inventory/purchase-orders/${encodeURIComponent(input.orderId)}/line-cost`,
    {
      method: "POST",
      body: JSON.stringify({
        workspaceId: input.workspaceId,
        lineId: input.lineId,
        unitCostCents: input.unitCostCents,
      }),
    },
  );
}

/**
 * Guarda la orden con sus fotos. En el alta, el id lo da el servidor: se crea sin fotos, se suben
 * a `purchaseOrders/{id}/` y se vuelve a guardar con sus URLs.
 */
export async function savePurchaseOrder(input: {
  workspaceId: string;
  order: PurchaseOrder | null;
  values: PurchaseOrderFormValues;
  gallery: GalleryItem[];
}): Promise<{ orderId: string; warnings: string[] }> {
  const { workspaceId, order, values, gallery } = input;
  const kept = gallery.flatMap((item) => (item.kind === "url" ? [item.url] : []));
  const fresh = gallery.flatMap((item) => (item.kind === "file" ? [item.file] : []));

  let orderId = order?.id ?? null;
  let warnings: string[] = [];
  if (!orderId) {
    const created = await createPurchaseOrder(workspaceId, formToInput(values, []));
    orderId = created.orderId;
    warnings = created.warnings;
    if (fresh.length === 0) return { orderId, warnings };
  }
  const uploaded: string[] = [];
  for (const file of fresh) {
    uploaded.push(await uploadWorkspaceImage(workspaceId, `purchaseOrders/${orderId}`, file));
  }
  const result = await updatePurchaseOrder(
    workspaceId,
    orderId,
    formToInput(values, [...kept, ...uploaded]),
  );
  const removed = (order?.photos ?? []).filter((url) => !kept.includes(url));
  await Promise.all(removed.map((url) => deleteWorkspaceImage(url)));
  return { orderId, warnings: result.warnings.length > 0 ? result.warnings : warnings };
}

export type BundleSummary = {
  pieces: Array<{
    productId: string;
    productName: string;
    condition: string;
    qty: number;
    costCents: number;
    serial: string | null;
  }>;
  scrapPieces: number;
  missingPriceProducts: string[];
  frozenCents: number;
  unallocatedCents: number;
  reallocated: boolean;
};

export function closeBundle(workspaceId: string, orderId: string, lineId: string) {
  return authedFetch<BundleSummary>(
    `/api/inventory/purchase-orders/${encodeURIComponent(orderId)}/close-bundle`,
    { method: "POST", body: JSON.stringify({ workspaceId, lineId }) },
  );
}

export function closePurchaseOrder(workspaceId: string, orderId: string) {
  return authedFetch<Warnings>(
    `/api/inventory/purchase-orders/${encodeURIComponent(orderId)}/close`,
    { method: "POST", body: JSON.stringify({ workspaceId }) },
  );
}
