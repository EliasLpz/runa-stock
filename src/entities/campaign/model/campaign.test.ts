import { describe, expect, it } from "vitest";
import { marketingStatus, teamCanOptIn } from "@/entities/customer/model/marketing";
import {
  announcementInputSchema,
  announcementRecipients,
  announcementWhatsAppText,
} from "./announcement";
import {
  campaignAudience,
  campaignContentSchema,
  campaignMonth,
  campaignParagraphs,
  parseCampaignLimit,
} from "./campaign";

const optIn = (email: string | null = null) => ({
  optIn: true,
  email,
  at: 1,
  source: "store" as const,
  optOutAt: null,
  optOutReason: null,
  token: null,
});

describe("novedades de Runa Stock", () => {
  it("texto para WhatsApp con negritas, viñetas y enlace", () => {
    const input = announcementInputSchema.parse({
      title: "Runa Stock 1.9",
      points: ["Campañas por correo", "", "Novedades por correo"],
      linkUrl: "https://stock.runaforge.app/guia",
      audience: "owners",
    });
    expect(input.points).toHaveLength(2);
    expect(announcementWhatsAppText(input)).toBe(
      "*Runa Stock 1.9*\n\n• Campañas por correo\n• Novedades por correo\n\nMás información: https://stock.runaforge.app/guia",
    );
  });

  it("rechaza enlaces sin https y sin puntos", () => {
    expect(
      announcementInputSchema.safeParse({
        title: "Hola",
        points: ["x"],
        linkUrl: "http://a.com",
        audience: "owners",
      }).success,
    ).toBe(false);
    expect(
      announcementInputSchema.safeParse({ title: "Hola", points: [" "], audience: "owners" })
        .success,
    ).toBe(false);
  });

  it("destinatarios: sólo bodegas y cuentas activas, admins si se pide, sin repetidos", () => {
    const candidates = [
      { email: "Dueno@x.com", kind: "owner", workspaceStatus: "active", userStatus: "active" },
      { email: "dueno@x.com", kind: "admin", workspaceStatus: "active", userStatus: "active" },
      { email: "admin@x.com", kind: "admin", workspaceStatus: "active", userStatus: null },
      { email: "pend@x.com", kind: "owner", workspaceStatus: "pending", userStatus: "active" },
      { email: "susp@x.com", kind: "owner", workspaceStatus: "active", userStatus: "suspended" },
      { email: null, kind: "owner", workspaceStatus: "active", userStatus: "active" },
    ] as const;
    expect(announcementRecipients([...candidates], "owners")).toEqual(["dueno@x.com"]);
    expect(announcementRecipients([...candidates], "admins")).toEqual([
      "admin@x.com",
      "dueno@x.com",
    ]);
  });
});

describe("campañas de una bodega", () => {
  it("audiencia: aceptaron, con correo, sin archivar, sin compras recientes y sin repetidos", () => {
    const audience = campaignAudience(
      [
        { linkId: "a", personId: "p1", email: "a@x.com", marketing: optIn(), archivedAt: null },
        { linkId: "b", personId: "p2", email: "b@x.com", marketing: null, archivedAt: null },
        { linkId: "c", personId: "p3", email: "c@x.com", marketing: optIn(), archivedAt: 5 },
        { linkId: "d", personId: "p4", email: null, marketing: optIn("D@x.com"), archivedAt: null },
        { linkId: "e", personId: "p5", email: "a@x.com", marketing: optIn(), archivedAt: null },
        { linkId: "f", personId: "p6", email: "f@x.com", marketing: optIn(), archivedAt: null },
      ],
      new Set(["p6"]),
    );
    expect(audience).toEqual([
      { linkId: "a", email: "a@x.com" },
      { linkId: "d", email: "d@x.com" },
    ]);
  });

  it("contenido, párrafos, mes y tope", () => {
    expect(campaignContentSchema.safeParse({ subject: "Hola", body: "corto" }).success).toBe(false);
    expect(
      campaignContentSchema.safeParse({ subject: "Hola", body: "Mensaje largo", inactiveDays: 45 })
        .success,
    ).toBe(false);
    expect(campaignParagraphs("Hola\n\n  Ya llegó  \n")).toEqual(["Hola", "Ya llegó"]);
    expect(campaignMonth(Date.UTC(2026, 11, 1, 3))).toBe("2026-11");
    expect(parseCampaignLimit(300)).toBe(300);
    expect(parseCampaignLimit(-1)).toBe(0);
    expect(parseCampaignLimit("5")).toBe(0);
  });

  it("consentimiento: el equipo no reactiva una baja del cliente", () => {
    expect(marketingStatus(null)).toBe("none");
    expect(marketingStatus(optIn())).toBe("subscribed");
    const out = { ...optIn(), optIn: false, optOutAt: 9, optOutReason: "link" as const };
    expect(marketingStatus(out)).toBe("unsubscribed");
    expect(teamCanOptIn(out, "a@x.com").ok).toBe(false);
    expect(teamCanOptIn({ ...out, optOutReason: "team" }, "a@x.com").ok).toBe(true);
    expect(teamCanOptIn(null, null).ok).toBe(false);
  });
});
