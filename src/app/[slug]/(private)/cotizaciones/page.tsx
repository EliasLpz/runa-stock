import type { Metadata } from "next";
import { QuotationsScreen } from "./quotations-screen";

export const metadata: Metadata = { title: "Cotizaciones" };

export default function CotizacionesPage() {
  return <QuotationsScreen />;
}
