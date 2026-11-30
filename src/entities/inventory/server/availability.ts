import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { CONDITIONS, RECEIVE_CONDITIONS, type Condition } from "../model/schema";
import { productLabel } from "./operations";
import { num, text } from "./refs";

/**
 * Lo que un punto puede pedir (Ajustes 4): todo lo que se asigna, no sólo lo vendible; hay
 * puntos que mueven piezas, reparables o merma. Lo que está en reparación no.
 */
export const AVAILABLE_CONDITIONS: readonly Condition[] = RECEIVE_CONDITIONS;

export type AvailabilityRow = {
  productId: string;
  name: string;
  category: string | null;
  condition: Condition;
  qty: number;
};

/**
 * Disponibilidad de la bodega principal para los puntos (D-11.2): **sólo cantidades**, sin costo
 * ni precio de ningún tipo. Lo que tiene existencia en cualquier condición asignable, de productos
 * activos.
 */
export async function loadMainAvailability(
  db: Firestore,
  workspaceId: string,
): Promise<AvailabilityRow[]> {
  const root = db.collection("workspaces").doc(workspaceId);
  const stock = await root.collection("stock").where("locationId", "==", MAIN_LOCATION_ID).get();
  const rows = stock.docs
    .map((document) => document.data())
    .filter(
      (data) => AVAILABLE_CONDITIONS.includes(data.condition as Condition) && num(data.qty) > 0,
    );
  const productIds = [...new Set(rows.map((data) => String(data.productId)))];
  const products = new Map(
    await Promise.all(
      productIds.map(
        async (id) => [id, (await root.collection("products").doc(id).get()).data()] as const,
      ),
    ),
  );
  return rows
    .flatMap((data) => {
      const product = products.get(String(data.productId));
      if (!product || product.archivedAt) return [];
      return [
        {
          productId: String(data.productId),
          name: productLabel(product),
          category: text(product.category),
          condition: data.condition as Condition,
          qty: num(data.qty),
        },
      ];
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "es") ||
        CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition),
    );
}
