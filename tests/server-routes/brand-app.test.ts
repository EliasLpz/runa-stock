// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAdminFirestore } from "./fake-admin";

/** 1.2.0 · la app instalable de la bodega en su dominio: manifiesto e íconos por `/api/brand`. */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({
  firestore: null as unknown,
  downloads: [] as string[],
}));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminStorageBucket: () => ({
    file: (path: string) => ({
      download: async () => {
        state.downloads.push(path);
        return [Buffer.from("png")];
      },
    }),
  }),
}));

const { GET } = await import("@/app/api/brand/[workspaceId]/[asset]/route");

const url = (workspaceId: string, file: string) =>
  `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/workspaces%2F${workspaceId}%2Fbranding%2F${file}.png?alt=media&token=x`;

const APP_ICON = {
  icon192: url(WID, "a"),
  icon512: url(WID, "b"),
  maskable512: url(WID, "c"),
  apple180: url(WID, "d"),
  favicon48: url(WID, "e"),
  background: "#112233",
};

let firestore: FakeAdminFirestore;

function get(asset: string, workspaceId = WID) {
  return GET(new Request(`http://localhost/api/brand/${workspaceId}/${asset}`), {
    params: Promise.resolve({ workspaceId, asset }),
  });
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.downloads = [];
  firestore.seed(W, {
    status: "active",
    name: "CDR Store",
    username: "cdr",
    themeUpdatedAt: 77,
    theme: { primary: "#0f766e", colorScheme: "light", appName: "CDR", appIcon: APP_ICON },
  });
});

describe("app instalable de la bodega", () => {
  it("el manifiesto lleva su nombre, sus colores y sus íconos con versión", async () => {
    const response = await get("manifest");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/manifest+json");
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      name: "CDR",
      short_name: "CDR",
      start_url: "/login",
      theme_color: "#0f766e",
      background_color: "#112233",
    });
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([
      "/api/brand/charly/icon-192?v=77",
      "/api/brand/charly/icon-512?v=77",
      "/api/brand/charly/maskable-512?v=77",
    ]);
    expect(JSON.stringify(manifest)).not.toContain("Runa");
  });

  it("sólo nombre propio: el manifiesto es suyo con los íconos de Runa Stock", async () => {
    firestore.seed(W, { status: "active", name: "CDR Store", theme: { appName: "CDR" } });
    const manifest = await (await get("manifest")).json();
    expect(manifest.name).toBe("CDR");
    expect(manifest.icons[0].src).toBe("/icons/icon-192.png");
  });

  it("sirve cada ícono desde su archivo de branding", async () => {
    const response = await get("favicon");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toContain("private");
    expect(state.downloads).toEqual([`${W}/branding/e.png`]);
  });

  it("sin personalizar, de otra bodega, suspendida o archivo raro: 404", async () => {
    expect((await get("nada")).status).toBe(404);
    firestore.seed(W, { status: "active", name: "CDR Store", theme: {} });
    expect((await get("manifest")).status).toBe(404);
    expect((await get("apple")).status).toBe(404);
    firestore.seed(W, {
      status: "active",
      name: "CDR Store",
      theme: { appIcon: { ...APP_ICON, apple180: url("otra", "x") } },
    });
    expect((await get("apple")).status).toBe(404);
    firestore.seed(W, { status: "suspended", name: "CDR Store", theme: { appIcon: APP_ICON } });
    expect((await get("favicon")).status).toBe(404);
    expect(state.downloads).toEqual([]);
  });
});
