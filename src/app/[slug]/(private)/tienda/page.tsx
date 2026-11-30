import type { Metadata } from "next";
import { StorefrontSettingsScreen } from "./storefront-settings-screen";

export const metadata: Metadata = { title: "Tienda en línea" };

export default function TiendaAjustesPage() {
  return <StorefrontSettingsScreen />;
}
