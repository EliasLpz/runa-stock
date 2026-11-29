import type { Metadata } from "next";
import { TeamScreen } from "./team-screen";

export const metadata: Metadata = { title: "Equipo" };

export default function EquipoPage() {
  return <TeamScreen />;
}
