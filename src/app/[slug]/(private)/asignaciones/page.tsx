import type { Metadata } from "next";
import { TransfersScreen } from "./transfers-screen";

export const metadata: Metadata = { title: "Asignaciones" };

export default function AsignacionesPage() {
  return <TransfersScreen />;
}
