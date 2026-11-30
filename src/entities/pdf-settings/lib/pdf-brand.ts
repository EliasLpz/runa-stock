import { doc, getDoc } from "firebase/firestore";
import { auth, firestore } from "@/shared/api/firebase";
import { parseTheme } from "@/entities/workspace/model/theme";
import { getLocationContact, getPdfSettings } from "../api/pdf-settings";
import { DEFAULT_TAX_PCT, pdfContactLine, withLocationContact } from "../model/schema";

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
  /** IVA incluido con que se desglosa lo que no trae su propia tasa congelada (Ajustes 8). */
  taxPct: number;
};

function readAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

/** react-pdf sólo pinta PNG y JPG: lo demás (el logo se guarda en WebP) se redibuja como PNG. */
async function toPngDataUrl(blob: Blob): Promise<string | null> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context || canvas.width === 0) return null;
    context.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * El logo llega por `/api/workspace/logo` (mismo origen: Storage no necesita CORS) y pasa a data
 * URL antes de dárselo a react-pdf. Si no se puede leer o tarda, el documento sale sin logo en vez
 * de no salir.
 */
async function loadLogo(workspaceId: string): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    const response = await fetch(
      `/api/workspace/logo?workspaceId=${encodeURIComponent(workspaceId)}`,
      {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) return null;
    const blob = await response.blob();
    if (/^image\/(png|jpe?g)$/.test(blob.type)) return readAsDataUrl(blob);
    if (blob.type.startsWith("image/")) return toPngDataUrl(blob);
    return null;
  } catch {
    return null;
  }
}

/**
 * Marca de los PDF: Documentos PDF + Marca. Con `locationId` de un punto, sus datos de contacto
 * (1.1.6) reemplazan los de la bodega campo por campo. Si algo no se puede leer, sale con lo básico.
 */
export async function loadPdfBrand(workspaceId: string, locationId?: string): Promise<PdfBrand> {
  const [base, contact, workspace] = await Promise.all([
    getPdfSettings(workspaceId).catch(() => null),
    locationId ? getLocationContact(workspaceId, locationId).catch(() => null) : null,
    getDoc(doc(firestore, "workspaces", workspaceId)).catch(() => null),
  ]);
  const settings = base ? withLocationContact(base, contact) : null;
  const theme = parseTheme(workspace?.data()?.theme);
  const logo = settings?.showLogo !== false && theme.logoUrl ? await loadLogo(workspaceId) : null;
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
    taxPct: settings?.taxPct ?? DEFAULT_TAX_PCT,
  };
}
