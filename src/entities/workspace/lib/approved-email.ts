import { renderEmail, type RenderedEmail } from "@/shared/api/email/layout";

/** Aviso al dueño de que su bodega salió de revisión (fase 2, F2-5; D-9). */
export function workspaceApprovedEmail(input: {
  workspaceName: string;
  workspaceUrl: string;
}): RenderedEmail & { subject: string } {
  return {
    subject: `${input.workspaceName} ya está activa en Runa Stock`,
    ...renderEmail({
      preheader: "Tu bodega salió de revisión. Ya puedes usarla.",
      title: `${input.workspaceName} ya está activa`,
      paragraphs: [
        "Revisamos tu bodega y ya quedó aprobada.",
        "Desde ahora puedes dar de alta tus productos, tus puntos y a tu equipo. Si algo no cuadra, contesta este correo.",
      ],
      cta: { label: "Abrir mi bodega", url: input.workspaceUrl },
    }),
  };
}
