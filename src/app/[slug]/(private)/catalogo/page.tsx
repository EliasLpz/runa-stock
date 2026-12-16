import type { Metadata } from "next";
import { CatalogScreen } from "./catalog-screen";

export const metadata: Metadata = { title: "Productos" };

export default function CatalogoPage() {
  return <CatalogScreen />;
}
