import type { Metadata } from "next";
import { RequestsScreen } from "./requests-screen";

export const metadata: Metadata = { title: "Solicitudes" };

export default function SolicitudesPage() {
  return <RequestsScreen />;
}
