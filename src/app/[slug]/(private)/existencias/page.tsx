import type { Metadata } from "next";
import { LocationScreen } from "./location-screen";

export const metadata: Metadata = { title: "Existencias" };

export default function ExistenciasPage() {
  return <LocationScreen />;
}
