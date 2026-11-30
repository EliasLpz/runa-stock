import type { Metadata } from "next";
import { InventoryScreen } from "./inventory-screen";

export const metadata: Metadata = { title: "Inventario" };

export default function InventarioPage() {
  return <InventoryScreen />;
}
