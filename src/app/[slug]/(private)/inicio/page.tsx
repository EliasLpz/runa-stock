import type { Metadata } from "next";
import { WorkspaceHome } from "./workspace-home";

export const metadata: Metadata = { title: "Inicio" };

export default function InicioPage() {
  return <WorkspaceHome />;
}
