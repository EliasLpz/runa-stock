import type { Metadata } from "next";
import { InventoryScreen } from "./inventory-screen";

export const metadata: Metadata = { title: "Existencias" };

export default function InventarioPage() {
  return <InventoryScreen />;
}
