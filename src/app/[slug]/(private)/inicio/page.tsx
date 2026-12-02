import type { Metadata } from "next";
import { HomeGuard } from "@/widgets/app-layout";
import { WorkspaceHome } from "./workspace-home";

export const metadata: Metadata = { title: "Inicio" };

export default function InicioPage() {
  return (
    <HomeGuard>
      <WorkspaceHome />
    </HomeGuard>
  );
}
