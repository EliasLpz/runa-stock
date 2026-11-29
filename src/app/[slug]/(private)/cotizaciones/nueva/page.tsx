import type { Metadata } from "next";
import { NewQuotationScreen } from "./new-quotation-screen";

export const metadata: Metadata = { title: "Nueva cotización" };

export default function NuevaCotizacionPage() {
  return <NewQuotationScreen />;
}
