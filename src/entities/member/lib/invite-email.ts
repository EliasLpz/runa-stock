import { renderEmail, type EmailBrand, type RenderedEmail } from "@/shared/api/email/layout";

/**
 * Correo de invitación al equipo (fase 2, F2-5). Hasta ahora no se mandaba nada (D-2.5): la persona
 * tenía que enterarse por fuera de que debía entrar con ese correo.
 */
export function inviteEmail(input: {
  workspaceName: string;
  inviterName: string | null;
  email: string;
  expiresAt: number;
  loginUrl: string;
  brand?: EmailBrand;
}): RenderedEmail & { subject: string } {
  const expires = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "long",
  }).format(new Date(input.expiresAt));
  const who = input.inviterName ? `${input.inviterName} te dio acceso` : "Te dieron acceso";

  return {
    subject: `Te invitaron a ${input.workspaceName} en Runa Stock`,
    ...renderEmail({
      preheader: `Entra con ${input.email} para empezar.`,
      title: `Te invitaron a ${input.workspaceName}`,
      paragraphs: [
        `${who} a ${input.workspaceName} en Runa Stock, el sistema de inventario y ventas que usan.`,
      ],
      rows: [
        { label: "Bodega", value: input.workspaceName },
        { label: "Entra con", value: input.email },
        { label: "Vence", value: expires },
      ],
      after: ["Inicia sesión con ese mismo correo, con Google o con correo y contraseña."],
      cta: { label: "Entrar a Runa Stock", url: input.loginUrl },
      brand: input.brand,
      footnote: "Si no esperabas esta invitación, ignora este correo.",
    }),
  };
}
