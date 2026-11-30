import type { Metadata } from "next";
import { SuppliersScreen } from "./suppliers-screen";

export const metadata: Metadata = { title: "Proveedores" };

export default function ProveedoresPage() {
  return <SuppliersScreen />;
}
