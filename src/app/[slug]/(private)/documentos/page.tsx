import type { Metadata } from "next";
import { DocumentsScreen } from "./documents-screen";

export const metadata: Metadata = { title: "Documentos PDF" };

export default function DocumentosPage() {
  return <DocumentsScreen />;
}
