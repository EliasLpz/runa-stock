// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 25 · campañas y novedades: consentimiento (equipo y tienda), campaña con tope y baja,
 * rebotes por el webhook de Resend y las novedades del super admin.
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
  getAdminMessaging: () => null,
}));

const { POST: marketing } = await import("@/app/api/customers/marketing/route");
const { POST: campaigns } = await import("@/app/api/campaigns/route");
const { POST: unsubscribe } = await import("@/app/api/unsubscribe/[token]/route");
const { POST: webhook } = await import("@/app/api/webhooks/resend/route");
const { GET: countAnnouncement, POST: announce } =
  await import("@/app/api/admin/announcements/route");
const { POST: campaignLimit } =
  await import("@/app/api/admin/workspaces/[wid]/campaign-limit/route");
const { recordStoreMarketingConsent } = await import("@/entities/customer/server");

let firestore: FakeAdminFirestore;
const sent: Array<{ url: string; body: unknown }> = [];

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

function link(personId: string, extra: Record<string, unknown> = {}) {
  firestore.seed(`${W}/customerLinks/tia__${personId}`, {
    personId,
    locationId: "tia",
    name: personId,
    phone: null,
    email: `${personId}@cliente.mx`,
    createdAt: 1,
    archivedAt: null,
    ...extra,
  });
}

const optIn = (email: string | null = null) => ({
  optIn: true,
  email,
  at: 1,
  source: "store",
  optOutAt: null,
  optOutReason: null,
  token: null,
});

const content = { subject: "Llegaron fundas", body: "Tenemos fundas nuevas para tu teléfono." };
const send = (uid: string, extra: Record<string, unknown> = {}) =>
  campaigns(
    authedRequest("http://localhost/api/campaigns", {
      uid,
      body: { workspaceId: WID, locationId: "tia", content, ...extra },
    }),
  );

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  sent.length = 0;
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("CAMPAIGN_FROM_ADDRESS", "promos@correo.runaforge.app");
  let next = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as unknown;
      sent.push({ url, body });
      const payload = Array.isArray(body)
        ? { data: body.map(() => ({ id: `re_${(next += 1)}` })) }
        : { id: `re_${(next += 1)}` };
      return new Response(JSON.stringify(payload), { status: 200 });
    }),
  );
  for (const uid of [WID, "tiaadmin", "tiaventas", "elias"]) {
    firestore.seed(`users/${uid}`, {
      roles: uid === "elias" ? ["admin"] : [],
      status: "active",
      displayName: uid,
      email: `${uid}@test.mx`,
    });
  }
  firestore.seed(W, {
    status: "active",
    name: "Charly",
    ownerId: WID,
    username: "cdr",
    campaignMonthlyLimit: 3,
  });
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active" });
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("consentimiento", () => {
  it("ventas lo prende con correo; una baja del cliente no la revierte el equipo", async () => {
    link("ana");
    link("beto", { email: null });
    link("caro", { marketing: { ...optIn(), optIn: false, optOutAt: 5, optOutReason: "link" } });
    const toggle = (linkId: string, value: boolean, uid = "tiaventas") =>
      marketing(
        authedRequest("http://localhost/api/customers/marketing", {
          uid,
          body: { workspaceId: WID, linkId, optIn: value },
        }),
      );
    expect((await toggle("tia__ana", true)).status).toBe(200);
    expect(firestore.raw(`${W}/customerLinks/tia__ana`)?.marketing).toMatchObject({
      optIn: true,
      email: "ana@cliente.mx",
      source: "team",
    });
    expect((await toggle("tia__beto", true)).status).toBe(409);
    expect((await toggle("tia__caro", true)).status).toBe(409);
    expect((await toggle("tia__ana", false)).status).toBe(200);
    expect(firestore.raw(`${W}/customerLinks/tia__ana`)?.marketing).toMatchObject({
      optIn: false,
      optOutReason: "team",
    });
  });

  it("la tienda da de alta al cliente con su permiso", async () => {
    const ok = await recordStoreMarketingConsent(firestore as never, {
      workspaceId: WID,
      locationId: "tia",
      name: "Dora",
      phone: "5511112222",
      email: "Dora@Cliente.mx",
    });
    expect(ok).toBe(true);
    const links = firestore.list(`${W}/customerLinks`);
    expect(links).toHaveLength(1);
    expect(links[0]?.data.marketing).toMatchObject({
      optIn: true,
      email: "dora@cliente.mx",
      source: "store",
    });
  });
});

describe("campañas", () => {
  beforeEach(() => {
    link("ana", { marketing: optIn() });
    link("beto", { marketing: optIn("beto@otro.mx") });
    link("caro");
    firestore.seed(`${W}/sales/s1`, {
      locationId: "tia",
      customerId: "beto",
      status: "completed",
      createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
    });
  });

  it("cuenta, manda con baja y descuenta del tope", async () => {
    const preview = await send("tiaadmin", { dryRun: true });
    expect(await preview.json()).toEqual({ recipients: 2, limit: 3, remaining: 3 });
    expect(sent).toHaveLength(0);

    const inactive = await send("tiaadmin", {
      dryRun: true,
      content: { ...content, inactiveDays: 30 },
    });
    expect((await inactive.json()).recipients).toBe(1);

    const response = await send("tiaadmin");
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      recipients: 2,
      sent: 2,
      failed: 0,
      remaining: 1,
    });
    const emails = sent[0]?.body as Array<{
      to: string[];
      from: string;
      headers: Record<string, string>;
      html: string;
    }>;
    expect(sent[0]?.url).toContain("/emails/batch");
    expect(emails.map((email) => email.to[0])).toEqual(["ana@cliente.mx", "beto@otro.mx"]);
    expect(emails[0]?.from).toBe('"Charly" <promos@correo.runaforge.app>');
    expect(emails[0]?.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const token = firestore.raw(`${W}/customerLinks/tia__ana`)?.marketing as { token: string };
    expect(emails[0]?.headers["List-Unsubscribe"]).toContain(`/api/unsubscribe/${token.token}`);
    expect(emails[0]?.html).toContain(`/baja/${token.token}`);
    expect(
      firestore.raw(`${W}/campaignUsage/${new Date().toISOString().slice(0, 7)}`),
    ).toBeDefined();
    expect(firestore.list(`${W}/campaigns`)).toHaveLength(1);
    expect(firestore.raw("campaignDeliveries/re_1")).toMatchObject({ linkId: "tia__ana" });

    // Ya no cabe otra igual (quedó 1 de 3).
    expect((await send("tiaadmin")).status).toBe(409);
  });

  it("sólo el admin de la ubicación; sin tope o sin remitente no se manda", async () => {
    expect((await send("tiaventas", { dryRun: true })).status).toBe(403);
    vi.stubEnv("CAMPAIGN_FROM_ADDRESS", "");
    expect((await send("tiaadmin")).status).toBe(503);
    firestore.seed(W, { ...firestore.raw(W), campaignMonthlyLimit: 0 });
    expect((await send("tiaadmin", { dryRun: true })).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it("baja con un clic y rebote por el webhook", async () => {
    await send("tiaadmin");
    const token = (firestore.raw(`${W}/customerLinks/tia__ana`)?.marketing as { token: string })
      .token;
    const bad = await unsubscribe(new Request("http://localhost/x", { method: "POST" }), {
      params: Promise.resolve({ token: "no-existe-0000000000" }),
    });
    expect(bad.status).toBe(404);
    const ok = await unsubscribe(new Request("http://localhost/x", { method: "POST" }), {
      params: Promise.resolve({ token }),
    });
    expect(ok.status).toBe(200);
    expect(firestore.raw(`${W}/customerLinks/tia__ana`)?.marketing).toMatchObject({
      optIn: false,
      optOutReason: "link",
    });

    const secret = Buffer.from("secreto-de-prueba").toString("base64");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", `whsec_${secret}`);
    const body = JSON.stringify({ type: "email.bounced", data: { email_id: "re_2" } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", Buffer.from(secret, "base64"))
      .update(`msg_1.${timestamp}.${body}`)
      .digest("base64");
    const hook = (sig: string) =>
      webhook(
        new Request("http://localhost/api/webhooks/resend", {
          method: "POST",
          headers: { "svix-id": "msg_1", "svix-timestamp": timestamp, "svix-signature": sig },
          body,
        }),
      );
    expect((await hook("v1,firma-falsa")).status).toBe(401);
    expect((await hook(`v1,${signature}`)).status).toBe(200);
    expect(firestore.raw(`${W}/customerLinks/tia__beto`)?.marketing).toMatchObject({
      optIn: false,
      optOutReason: "bounce",
    });
  });
});

describe("Super admin", () => {
  it("pone el tope de una bodega; nadie más", async () => {
    const set = (uid: string, limit: number) =>
      campaignLimit(
        authedRequest(`http://localhost/api/admin/workspaces/${WID}/campaign-limit`, {
          uid,
          body: { limit },
        }),
        { params: Promise.resolve({ wid: WID }) },
      );
    expect((await set(WID, 500)).status).toBe(403);
    expect((await set("elias", 500)).status).toBe(200);
    expect(firestore.raw(W)?.campaignMonthlyLimit).toBe(500);
  });

  it("cuenta y manda una novedad a dueños de bodegas activas", async () => {
    firestore.seed("workspaces/pendiente", { status: "pending", ownerId: "pendiente" });
    firestore.seed("users/pendiente", { status: "active", email: "pend@test.mx", roles: [] });
    const counts = await countAnnouncement(
      authedRequest("http://localhost/api/admin/announcements", { method: "GET", uid: "elias" }),
    );
    expect(await counts.json()).toEqual({ owners: 1, admins: 2 });
    const response = await announce(
      authedRequest("http://localhost/api/admin/announcements", {
        uid: "elias",
        body: { title: "Runa Stock 1.9", points: ["Campañas"], audience: "admins" },
      }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ recipients: 2, sent: 2, failed: 0 });
    expect(firestore.list("platformAnnouncements")[0]?.data).toMatchObject({
      status: "sent",
      sent: 2,
    });
    const test = await announce(
      authedRequest("http://localhost/api/admin/announcements", {
        uid: "elias",
        body: { title: "Runa Stock 1.9", points: ["Campañas"], audience: "admins", test: true },
      }),
    );
    expect(test.status).toBe(200);
    expect(await test.json()).toMatchObject({ to: "elias@test.mx" });
    const testEmail = sent.at(-1)?.body as { to: string[]; subject: string };
    expect(testEmail).toMatchObject({ to: ["elias@test.mx"], subject: "[Prueba] Runa Stock 1.9" });
    expect(firestore.list("platformAnnouncements")).toHaveLength(1);
    const notAdmin = await announce(
      authedRequest("http://localhost/api/admin/announcements", {
        uid: WID,
        body: { title: "Hola", points: ["x"], audience: "owners" },
      }),
    );
    expect(notAdmin.status).toBe(403);
  });
});
