import type { Metadata } from "next";
import { SettingsIndexScreen } from "./settings-index-screen";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return <SettingsIndexScreen />;
}
