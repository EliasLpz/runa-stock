import type { Metadata } from "next";
import { TransfersScreen } from "./transfers-screen";

export const metadata: Metadata = { title: "Envíos a puntos" };

export default function AsignacionesPage() {
  return <TransfersScreen />;
}
