import type { Metadata } from "next";
import { RepairsScreen } from "./repairs-screen";

export const metadata: Metadata = { title: "Reparaciones" };

export default function ReparacionesPage() {
  return <RepairsScreen />;
}
