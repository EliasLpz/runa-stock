import { doc, getDoc } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { parseTheme } from "@/entities/workspace/model/theme";
import { getPdfSettings } from "../api/pdf-settings";
import { pdfContactLine } from "../model/schema";

/** Lo que cada PDF pinta de la bodega. `logo` ya viene como data URL (o `null`). */
export type PdfBrand = {
  /** `null`: no se configuró; el encabezado lleva sólo el logo (nunca el nombre de la cuenta). */
  businessName: string | null;
  contactLine: string | null;
  /** Texto de fondo en diagonal, o `null`. */
  watermark: string | null;
  footer: string | null;
  logo: string | null;
  /** Color de Marca para el título y las líneas; `null` = negro de siempre. */
  accentHex: string | null;
};

/**
 * La imagen remota pasa a data URL antes de dársela a react-pdf: si Storage no deja leerla desde
 * el navegador (CORS) o tarda, el documento sale igual, sin logo, en vez de no salir.
 */
async function toDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!/^image\/(png|jpe?g)$/.test(blob.type)) return null;
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Marca de los PDF: Documentos PDF + Marca. Si algo no se puede leer, sale con lo básico. */
export async function loadPdfBrand(workspaceId: string): Promise<PdfBrand> {
  const [settings, workspace] = await Promise.all([
    getPdfSettings(workspaceId).catch(() => null),
    getDoc(doc(firestore, "workspaces", workspaceId)).catch(() => null),
  ]);
  const theme = parseTheme(workspace?.data()?.theme);
  const logo =
    settings?.showLogo !== false && theme.logoUrl ? await toDataUrl(theme.logoUrl) : null;
  return {
    businessName: settings?.businessName || null,
    contactLine: settings ? pdfContactLine(settings) : null,
    // Sin texto propio va el nombre del negocio: los tres documentos comparten la marca de agua.
    watermark: settings?.watermarkEnabled
      ? settings.watermarkText || settings.businessName || null
      : null,
    footer: settings?.footer ?? null,
    logo,
    accentHex: theme.primary,
  };
}
