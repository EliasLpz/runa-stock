import type { Metadata } from "next";
import { CollectionScreen } from "./collection-screen";

export const metadata: Metadata = { title: "Cobro" };

export default function CobroPage() {
  return <CollectionScreen />;
}
