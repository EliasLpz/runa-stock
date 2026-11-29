import type { Metadata } from "next";
import { SalesScreen } from "./sales-screen";

export const metadata: Metadata = { title: "Ventas" };

export default function VentasPage() {
  return <SalesScreen />;
}
