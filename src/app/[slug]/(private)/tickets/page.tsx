import type { Metadata } from "next";
import { TicketsScreen } from "./tickets-screen";

export const metadata: Metadata = { title: "Pedidos en línea" };

export default function TicketsPage() {
  return <TicketsScreen />;
}
