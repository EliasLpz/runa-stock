import type { Metadata } from "next";
import { BrandingScreen } from "./branding-screen";

export const metadata: Metadata = { title: "Marca" };

export default function MarcaPage() {
  return <BrandingScreen />;
}
