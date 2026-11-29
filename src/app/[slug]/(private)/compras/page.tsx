import type { Metadata } from "next";
import { PurchasesScreen } from "./purchases-screen";

export const metadata: Metadata = { title: "Órdenes de compra" };

export default function ComprasPage() {
  return <PurchasesScreen />;
}
