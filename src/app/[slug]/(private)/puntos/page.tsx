import type { Metadata } from "next";
import { BranchesScreen } from "./branches-screen";

export const metadata: Metadata = { title: "Puntos" };

export default function PuntosPage() {
  return <BranchesScreen />;
}
