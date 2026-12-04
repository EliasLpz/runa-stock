// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 2 · correo con Resend (F2-4, F2-5) y pruebas de Super admin. `fetch` a Resend es un doble:
 * lo que se afirma es a quién se manda, desde qué nombre, con qué Reply-To, que el tope diario por
 * bodega se respeta y que sin llave no se manda nada ni se escribe nada.
 */

const state = vi.hoisted(() => ({
  firestore: null as unknown,
  claims: {} as Record<string, { email?: string; email_verified?: boolean }>,
}));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth(state.claims),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const members = await import("@/app/api/workspace/members/route");
const { POST: workspaceStatus } = await import("@/app/api/admin/workspaces/[wid]/status/route");
const { POST: diagnostics } = await import("@/app/api/admin/diagnostics/route");
const { emailBrandFromWorkspace, mexicoDay, sendWorkspaceEmail } =
  await import("@/shared/api/email/server");

const WID = "charly";
const ADMIN = "elias";
let firestore: FakeAdminFirestore;
const fetchMock = vi.fn();

function resendBody(call = 0): Record<string, unknown> {
  const init = fetchMock.mock.calls[call]?.[1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.claims = {
    [ADMIN]: { email: "elias@test.mx", email_verified: true },
    [WID]: { email: "charly@test.mx", email_verified: true },
  };
  firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "active", email: "elias@test.mx" });
  firestore.seed(`users/${WID}`, {
    roles: [],
    status: "active",
    email: "charly@test.mx",
    displayName: "Charly",
    memberships: [],
  });
  firestore.seed(`workspaces/${WID}`, {
    status: "active",
    name: "CDR",
    username: "cdr",
    ownerId: WID,
  });

  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ id: "re_123" })));
  vi.stubGlobal("fetch", fetchMock);
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_FROM_ADDRESS = "stock@runaforge.app";
  process.env.NEXT_PUBLIC_APP_URL = "https://stock.runaforge.app";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.RESEND_API_KEY;
});

describe("invitación por correo (POST /api/workspace/members)", () => {
  const invite = () =>
    members.POST(
      authedRequest("http://localhost/api/workspace/members", {
        uid: WID,
        body: { workspaceId: WID, email: "nuevo@test.mx", access: { main: "ventas" } },
      }),
    );

  it("manda el correo a nombre de la bodega, con Reply-To de quien invita, y deja bitácora", async () => {
    const response = await invite();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ emailStatus: "sent" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails");
    const headers = (fetchMock.mock.calls[0]?.[1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    const body = resendBody();
    expect(body).toMatchObject({
      from: '"CDR vía Runa Stock" <stock@runaforge.app>',
      to: ["nuevo@test.mx"],
      reply_to: "charly@test.mx",
      subject: "Te invitaron a CDR en Runa Stock",
    });
    expect(String(body.html)).toContain("https://stock.runaforge.app/login");
    expect(String(body.text)).toContain("Charly te dio acceso a CDR");

    const log = firestore.list(`workspaces/${WID}/emailLog`);
    expect(log).toHaveLength(1);
    expect(log[0]?.data).toMatchObject({
      template: "invitacion",
      to: "nuevo@test.mx",
      status: "sent",
      providerId: "re_123",
    });
  });

  it("si Resend falla la invitación igual se crea y la respuesta lo dice", async () => {
    fetchMock.mockResolvedValue(Response.json({ message: "domain not verified" }, { status: 403 }));
    const response = await invite();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ emailStatus: "failed" });
    expect(firestore.raw(`invites/${WID}__nuevo@test.mx`)).toBeDefined();
  });

  it("sin RESEND_API_KEY no llama a Resend ni escribe tope o bitácora", async () => {
    delete process.env.RESEND_API_KEY;
    const response = await invite();
    expect(await response.json()).toMatchObject({ emailStatus: "skipped" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(firestore.list(`workspaces/${WID}/emailLog`)).toEqual([]);
    expect(firestore.list(`workspaces/${WID}/emailUsage`)).toEqual([]);
  });
});

describe("tope diario por bodega (EMAIL_DAILY_LIMIT_PER_WORKSPACE)", () => {
  const now = Date.UTC(2026, 10, 30, 18);
  const send = () =>
    sendWorkspaceEmail(firestore as never, {
      workspaceId: WID,
      template: "prueba",
      actorUid: null,
      to: "x@test.mx",
      subject: "s",
      html: "<p>h</p>",
      text: "t",
      now,
    });

  afterEach(() => {
    delete process.env.EMAIL_DAILY_LIMIT_PER_WORKSPACE;
  });

  it("sin la variable no hay tope, pero se lleva la cuenta del día", async () => {
    firestore.seed(`workspaces/${WID}/emailUsage/${mexicoDay(now)}`, { count: 500 });
    expect(await send()).toEqual({ status: "sent", id: "re_123" });
    expect(firestore.raw(`workspaces/${WID}/emailUsage/${mexicoDay(now)}`)).toMatchObject({
      count: 501,
    });
  });

  it("un valor inválido o cero cuenta como sin tope", async () => {
    process.env.EMAIL_DAILY_LIMIT_PER_WORKSPACE = "0";
    firestore.seed(`workspaces/${WID}/emailUsage/${mexicoDay(now)}`, { count: 5 });
    expect((await send()).status).toBe("sent");
  });

  it("con tope, pasado el tope no manda y lo anota como omitido", async () => {
    process.env.EMAIL_DAILY_LIMIT_PER_WORKSPACE = "30";
    firestore.seed(`workspaces/${WID}/emailUsage/${mexicoDay(now)}`, { count: 30 });
    const result = await send();
    expect(result).toEqual({ status: "skipped", reason: "tope-diario" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(firestore.list(`workspaces/${WID}/emailLog`)[0]?.data).toMatchObject({
      status: "skipped",
      detail: "tope-diario",
    });
  });

  it("cuenta por día de la Ciudad de México", () => {
    // 05:00 UTC del 1-dic todavía es 30-nov en México.
    expect(mexicoDay(Date.UTC(2026, 11, 1, 5))).toBe("2026-11-30");
  });
});

describe("bodega aprobada (POST /api/admin/workspaces/{wid}/status)", () => {
  it("al aprobar le avisa al dueño", async () => {
    firestore.seed(`workspaces/${WID}`, {
      status: "pending",
      name: "CDR",
      username: "cdr",
      ownerId: WID,
    });
    const response = await workspaceStatus(
      authedRequest(`http://localhost/api/admin/workspaces/${WID}/status`, {
        uid: ADMIN,
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ wid: WID }) } as never,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "active", emailStatus: "sent" });
    expect(resendBody()).toMatchObject({
      to: ["charly@test.mx"],
      from: '"Runa Stock" <stock@runaforge.app>',
      reply_to: "support@runaforge.app",
    });
    expect(String(resendBody().html)).toContain("https://stock.runaforge.app/cdr");
    // Datos concretos (1.1.4) y botón de vuelta (1.1.5).
    expect(String(resendBody().subject)).toMatch(/^Bodega aprobada: /);
    expect(String(resendBody().text)).toMatch(/Aprobada\s+\d+ de \w+ de \d{4}/);
    expect(String(resendBody().text)).toContain("Abrir mi bodega: https://stock.runaforge.app/cdr");
    // Sin marca guardada: nombre arriba y botón con el teal de Runa Stock.
    expect(String(resendBody().html)).toContain("background:#0f766e");
    expect(String(resendBody().html)).not.toContain("<img");
  });

  it("con marca, el correo lleva el logo plano de Storage y el botón con el color de la bodega", async () => {
    const original =
      "https://firebasestorage.googleapis.com/v0/b/runa-stock.appspot.com/o/workspaces%2Fcharly%2Fbranding%2Flogo.webp?alt=media&token=abc";
    const logo =
      "https://firebasestorage.googleapis.com/v0/b/runa-stock.appspot.com/o/workspaces%2Fcharly%2Fbranding%2Fplano.png?alt=media&token=abc";
    firestore.seed(`workspaces/${WID}`, {
      status: "pending",
      name: "CDR",
      username: "cdr",
      ownerId: WID,
      theme: { primary: "#c2410c", logoUrl: original, logoFlatUrl: logo },
    });
    await workspaceStatus(
      authedRequest(`http://localhost/api/admin/workspaces/${WID}/status`, {
        uid: ADMIN,
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ wid: WID }) } as never,
    );
    const html = String(resendBody().html);
    expect(html).toContain(`<img src="${logo.replace(/&/g, "&amp;")}" alt="CDR"`);
    expect(html).toContain("background:#c2410c");
  });

  it("suspender no manda correo", async () => {
    await workspaceStatus(
      authedRequest(`http://localhost/api/admin/workspaces/${WID}/status`, {
        uid: ADMIN,
        body: { action: "suspend", reason: "sin pago" },
      }),
      { params: Promise.resolve({ wid: WID }) } as never,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("pruebas de Super admin (POST /api/admin/diagnostics)", () => {
  const url = "http://localhost/api/admin/diagnostics";

  it("sólo el super admin", async () => {
    const response = await diagnostics(authedRequest(url, { uid: WID, body: { check: "email" } }));
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("el correo de prueba va sólo al correo de quien lo pide", async () => {
    const response = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email" } }),
    );
    expect(response.status).toBe(200);
    expect(resendBody()).toMatchObject({ to: ["elias@test.mx"] });
  });

  it("manda la plantilla elegida con datos de ejemplo y marcada como prueba", async () => {
    for (const template of ["invitacion", "bodega-aprobada", "ticket-recibido", "ticket-listo"]) {
      const response = await diagnostics(
        authedRequest(url, { uid: ADMIN, body: { check: "email", template } }),
      );
      expect(response.status).toBe(200);
    }
    const subjects = fetchMock.mock.calls.map(
      (call) => JSON.parse(String((call[1] as RequestInit).body)).subject as string,
    );
    expect(subjects[0]).toMatch(/^\[Prueba\] Te invitaron a Bodega de ejemplo/);
    expect(subjects[3]).toMatch(/^\[Prueba\] Tu pedido T-PRUEBA está listo/);
    expect(resendBody(3)).toMatchObject({ to: ["elias@test.mx"] });
    const unknown = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "otra" } }),
    );
    expect(unknown.status).toBe(400);
  });

  it("con bodega propia, las plantillas salen con su marca y sólo a quien lo pide", async () => {
    firestore.seed(`workspaces/${ADMIN}`, { name: "Runa Bodega", username: "runa-stock" });
    firestore.seed(`storefronts/${ADMIN}__main`, { title: "Tienda Runa" });
    firestore.seed(`workspaces/${ADMIN}/pdfSettings/main`, { email: "ventas@runa.mx" });
    await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "ticket-recibido" } }),
    );
    expect(resendBody()).toMatchObject({
      to: ["elias@test.mx"],
      from: '"Tienda Runa vía Runa Stock" <stock@runaforge.app>',
      reply_to: "ventas@runa.mx",
    });
    expect(String(resendBody().html)).toContain("https://stock.runaforge.app/runa-stock");
    await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "invitacion" } }),
    );
    expect(String(resendBody(1).subject)).toMatch(/^\[Prueba\] Te invitaron a Runa Bodega/);
    expect(resendBody(1)).toMatchObject({ to: ["elias@test.mx"] });
  });

  it("sin llave avisa que falta en vez de fingir que salió", async () => {
    delete process.env.RESEND_API_KEY;
    const response = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email" } }),
    );
    expect(response.status).toBe(503);
  });

  it("la prueba de Firestore lee con el Admin SDK y mide el tiempo", async () => {
    const response = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "firestore" } }),
    );
    expect(response.status).toBe(200);
    expect(typeof (await response.json()).ms).toBe("number");
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("el correo de la mañana y la campaña de ejemplo, sólo a quien lo pide", async () => {
    const low = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "existencia-baja" } }),
    );
    expect(low.status).toBe(200);
    expect(String(resendBody().subject)).toMatch(
      /^\[Prueba\] Se está acabando en Bodega principal/,
    );
    expect(String(resendBody().html)).toContain("Agotado (mín. 2)");

    delete process.env.CAMPAIGN_FROM_ADDRESS;
    const noSender = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "campana" } }),
    );
    expect(noSender.status).toBe(503);
    process.env.CAMPAIGN_FROM_ADDRESS = "promos@correo.runaforge.app";
    const campaign = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "email", template: "campana" } }),
    );
    expect(campaign.status).toBe(200);
    expect(resendBody(1)).toMatchObject({ to: ["elias@test.mx"] });
    expect(String(resendBody(1).from)).toContain("<promos@correo.runaforge.app>");
    delete process.env.CAMPAIGN_FROM_ADDRESS;
  });

  it("el push de prueba pide bodega propia", async () => {
    const response = await diagnostics(
      authedRequest(url, { uid: ADMIN, body: { check: "push-existencia" } }),
    );
    expect(response.status).toBe(400);
  });

  it("la prueba de registro responde con la marca para buscarla", async () => {
    const response = await diagnostics(authedRequest(url, { uid: ADMIN, body: { check: "log" } }));
    expect(response.status).toBe(200);
    expect((await response.json()).marker).toMatch(/^prueba-/);
  });
});

describe("logo de los correos (1.2.4: nunca con transparencia)", () => {
  const file = (name: string) =>
    `https://firebasestorage.googleapis.com/v0/b/x/o/workspaces%2Fw%2Fbranding%2F${name}?alt=media&token=t`;

  it("usa la versión plana del logo", () => {
    const brand = emailBrandFromWorkspace({
      name: "CDR",
      theme: { logoUrl: file("a.webp"), logoFlatUrl: file("b.png") },
    });
    expect(brand.logoUrl).toBe(file("b.png"));
  });

  it("sin versión plana, un logo WebP o PNG no entra (podría salir negro): va el nombre", () => {
    expect(
      emailBrandFromWorkspace({ name: "CDR", theme: { logoUrl: file("a.webp") } }).logoUrl,
    ).toBeNull();
    expect(
      emailBrandFromWorkspace({ name: "CDR", theme: { logoUrl: file("a.png") } }).logoUrl,
    ).toBeNull();
  });

  it("sin versión plana, un logo JPEG sí entra (ya es opaco)", () => {
    expect(
      emailBrandFromWorkspace({ name: "CDR", theme: { logoUrl: file("a.jpg") } }).logoUrl,
    ).toBe(file("a.jpg"));
  });

  it("una versión plana sin logo no se usa", () => {
    expect(
      emailBrandFromWorkspace({ name: "CDR", theme: { logoFlatUrl: file("b.png") } }).logoUrl,
    ).toBeNull();
  });
});
