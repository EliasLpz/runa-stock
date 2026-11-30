import type { Metadata } from "next";
import { PRIVACY_SECTIONS } from "@/shared/lib/legal-content";
import { LegalDocument } from "../_components/LegalDocument";

export const metadata: Metadata = { title: "Aviso de privacidad" };

export default function PrivacidadPage() {
  return <LegalDocument title="Aviso de privacidad" sections={PRIVACY_SECTIONS} />;
}
