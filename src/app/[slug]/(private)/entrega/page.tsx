import type { Metadata } from "next";
import { FulfillmentScreen } from "./fulfillment-screen";

export const metadata: Metadata = { title: "Entrega" };

export default function EntregaPage() {
  return <FulfillmentScreen />;
}
