import type { Metadata } from "next";
import { TERMS_SECTIONS } from "@/shared/lib/legal-content";
import { LegalDocument } from "../_components/LegalDocument";

export const metadata: Metadata = { title: "Términos y condiciones" };

export default function TerminosPage() {
  return <LegalDocument title="Términos y condiciones" sections={TERMS_SECTIONS} />;
}
