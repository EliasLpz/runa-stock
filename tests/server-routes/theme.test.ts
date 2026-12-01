// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/** Fase 13 · marca: sólo dueño o admin de la principal; el logo tiene que ser de su bodega. */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST } = await import("@/app/api/workspace/theme/route");
const { resolvePublicStore } = await import("@/entities/storefront/server");

let firestore: FakeAdminFirestore;

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

const LOGO = `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/workspaces%2F${WID}%2Fbranding%2Flogo.png?alt=media&token=x`;

function save(uid: string, theme: Record<string, unknown> = {}, labels = {}) {
  return POST(
    authedRequest("http://localhost/api/workspace/theme", {
      uid,
      body: {
        workspaceId: WID,
        theme: { primary: "#2563EB", colorScheme: "dark", logoUrl: LOGO, ...theme },
        labels: { branchSingular: "Sucursal", branchPlural: "Sucursales", ...labels },
      },
    }),
  );
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "vendedor", "tiaadmin"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, {
    status: "active",
    name: "Charly",
    ownerId: WID,
    username: "cdr",
    settings: { otra: 1 },
  });
  firestore.seed("usernames/cdr", { ownerId: WID });
  // Con dominio propio activo: los extras de la app y al compartir se guardan (1.2.6).
  firestore.seed("domains/cdr.com", { workspaceId: WID, status: "active" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/vendedor`, member({ main: "ventas" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`storefronts/${WID}__main`, {
    workspaceId: WID,
    workspaceSlug: "cdr",
    locationId: "main",
    branchSlug: null,
    title: "Charly",
    isOpen: true,
    whatsapp: null,
    message: null,
    publishMode: "all",
    listingsBuiltAt: null,
  });
});

describe("marca de la bodega", () => {
  it("dueño y admin de la principal la cambian; ventas y el admin de un punto no", async () => {
    expect((await save("vendedor")).status).toBe(403);
    expect((await save("tiaadmin")).status).toBe(403);
    expect((await save("primo")).status).toBe(200);
    expect((await save(WID, { primary: "#0f766e" })).status).toBe(200);
    const workspace = firestore.raw(W)!;
    expect(workspace.theme).toMatchObject({ primary: "#0f766e", colorScheme: "dark" });
    expect(workspace.settings).toEqual({
      otra: 1,
      labels: { branchSingular: "Sucursal", branchPlural: "Sucursales" },
    });
  });

  it("rechaza colores inválidos y logos de fuera de la bodega", async () => {
    expect((await save(WID, { primary: "red" })).status).toBe(400);
    expect((await save(WID, { logoUrl: "https://evil.example/pixel.png" })).status).toBe(400);
    const otherWorkspace = LOGO.replace(`workspaces%2F${WID}`, "workspaces%2Fotra");
    expect((await save(WID, { logoUrl: otherWorkspace })).status).toBe(400);
    expect((await save(WID, { logoUrl: null })).status).toBe(200);
  });

  it("el logo plano (1.2.4) tiene que ser de la bodega y no vive sin su logo", async () => {
    const flat = LOGO.replace("logo.png", "plano.png");
    expect((await save(WID, { logoUrl: LOGO, logoFlatUrl: flat })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ logoUrl: LOGO, logoFlatUrl: flat });
    expect((await save(WID, { logoUrl: null, logoFlatUrl: flat })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ logoUrl: null, logoFlatUrl: null });
    const evil = { logoUrl: LOGO, logoFlatUrl: "https://evil.example/pixel.png" };
    expect((await save(WID, evil)).status).toBe(400);
  });

  it("el ícono de la app (1.2.0) tiene que ser de la bodega, archivo por archivo", async () => {
    const own = (file: string) => LOGO.replace("logo.png", `${file}.png`);
    const appIcon = {
      icon192: own("a"),
      icon512: own("b"),
      maskable512: own("c"),
      apple180: own("d"),
      favicon48: own("e"),
      background: "#FFFFFF",
    };
    expect((await save(WID, { appIcon, appName: "CDR" })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({
      appName: "CDR",
      appIcon: { ...appIcon, background: "#ffffff" },
    });
    const evil = { ...appIcon, favicon48: "https://evil.example/pixel.png" };
    expect((await save(WID, { appIcon: evil })).status).toBe(400);
  });

  it("sin dominio propio, app y descripción al compartir no cambian; quitar el ícono sí (1.2.6)", async () => {
    firestore.seed("domains/cdr.com", { workspaceId: WID, status: "disabled" });
    const own = (file: string) => LOGO.replace("logo.png", `${file}.png`);
    const appIcon = {
      icon192: own("a"),
      icon512: own("b"),
      maskable512: own("c"),
      apple180: own("d"),
      favicon48: own("e"),
      background: "#ffffff",
    };
    const extras = { appIcon, appName: "CDR", shareDescription: "Celulares en CDMX" };
    expect((await save(WID, extras)).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({
      primary: "#2563eb",
      appIcon: null,
      appName: null,
      shareDescription: null,
    });
    // Un ícono de cuando sí tenía dominio se queda aunque manden otro, y se puede quitar.
    const theme = firestore.raw(W)?.theme as Record<string, unknown>;
    firestore.seed(W, { ...firestore.raw(W), theme: { ...theme, appIcon } });
    const other = { ...appIcon, icon512: own("z") };
    expect((await save(WID, { appIcon: other })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ appIcon });
    expect((await save(WID, { appIcon: null })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ appIcon: null });
  });

  it("la descripción al compartir (1.2.3): se recorta, vacía queda en null y tiene tope", async () => {
    expect((await save(WID, { shareDescription: "  Celulares en CDMX  " })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ shareDescription: "Celulares en CDMX" });
    expect((await save(WID, { shareDescription: "   " })).status).toBe(200);
    expect(firestore.raw(W)?.theme).toMatchObject({ shareDescription: null });
    expect((await save(WID, { shareDescription: "x".repeat(161) })).status).toBe(400);
  });

  it("la tienda pública lee la marca de la bodega", async () => {
    await save(WID);
    const found = await resolvePublicStore(firestore as never, "cdr", null);
    expect(found?.theme).toMatchObject({ primary: "#2563eb", colorScheme: "dark", logoUrl: LOGO });
  });
});
