import type { Metadata } from "next";
import { NewSaleScreen } from "./new-sale-screen";

export const metadata: Metadata = { title: "Venta normal" };

export default function NuevaVentaPage() {
  return <NewSaleScreen />;
}
