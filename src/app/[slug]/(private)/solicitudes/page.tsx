import type { Metadata } from "next";
import { RequestsScreen } from "./requests-screen";

export const metadata: Metadata = { title: "Surtido de puntos" };

export default function SolicitudesPage() {
  return <RequestsScreen />;
}
