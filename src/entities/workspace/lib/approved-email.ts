import { renderEmail, type RenderedEmail } from "@/shared/api/email/layout";

/**
 * Aviso al dueño de que su bodega salió de revisión (fase 2, F2-5; D-9). Escrito como constancia
 * (qué, quién, cuándo y dónde entrar) y no como bienvenida: con tono de anuncio Gmail lo mandaba a
 * Promociones.
 */
export function workspaceApprovedEmail(input: {
  workspaceName: string;
  workspaceUrl: string;
  /** Quién la aprobó; sin nombre, "Runa Stock". */
  approverName?: string | null;
  approvedAt: number;
}): RenderedEmail & { subject: string } {
  const date = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(input.approvedAt));
  const approver = input.approverName?.trim() || "Runa Stock";
  const link = input.workspaceUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");

  return {
    subject: `Bodega aprobada: ${input.workspaceName}`,
    ...renderEmail({
      preheader: `${approver} aprobó ${input.workspaceName} el ${date}.`,
      title: "Bodega aprobada",
      paragraphs: [`${approver} aprobó tu bodega ${input.workspaceName} en Runa Stock.`],
      rows: [
        { label: "Bodega", value: input.workspaceName },
        { label: "Aprobada", value: date },
        { label: "Aprobó", value: approver },
        { label: "Enlace", value: link },
      ],
      after: ["Si algo no cuadra, contesta este correo."],
      cta: { label: "Entrar", url: input.workspaceUrl },
    }),
  };
}
