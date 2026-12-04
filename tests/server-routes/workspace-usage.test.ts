// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, FakeAdminFirestore } from "./fake-admin";

/**
 * Actividad y uso de cada bodega en Super admin (4-dic-2026). Sólo el super admin lo ve; la última
 * actividad sale de movimientos, ventas y cotizaciones, y el uso es un estimado.
 */

const DAY = 24 * 60 * 60 * 1000;

const state = vi.hoisted(() => ({
  firestore: null as unknown,
  files: [] as Array<{ name: string; size: number }>,
}));

vi.mock("@/shared/api/firebase-admin", async () => {
  const { createFakeAdminAuth: fakeAuth } = await import("./fake-admin");
  return {
    getAdminFirestore: () => state.firestore,
    getAdminAuth: () => fakeAuth({}),
    getAdminStorageBucket: () => ({
      getFiles: async ({ prefix }: { prefix: string }) => [
        state.files
          .filter((file) => file.name.startsWith(prefix))
          .map((file) => ({ name: file.name, metadata: { size: String(file.size) } })),
      ],
    }),
    getStorageBucketName: () => "test-bucket",
  };
});

const route = await import("@/app/api/admin/workspace-usage/route");

let firestore: FakeAdminFirestore;

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.files = [
    { name: "workspaces/charly/products/p1/a.webp", size: 300_000 },
    { name: "workspaces/charly/branding/logo.png", size: 20_000 },
    { name: "workspaces/hector/products/p9/b.webp", size: 1_000 },
  ];
  firestore.seed("users/elias", { uid: "elias", roles: ["admin"], status: "active" });
  firestore.seed("users/charly", { uid: "charly", roles: [], status: "active" });
  firestore.seed("workspaces/charly", { name: "Charly", ownerId: "charly", createdAt: 1 });
  firestore.seed("workspaces/hector", { name: "Héctor", ownerId: "hector", createdAt: 1 });
  const now = Date.now();
  firestore.seed("workspaces/charly/products/p1", { name: "Mouse" });
  firestore.seed("workspaces/charly/products/p2", { name: "Cable" });
  firestore.seed("workspaces/charly/stockMovements/m1", { at: now - 5 * DAY });
  firestore.seed("workspaces/charly/stockMovements/m2", { at: now - 2 * DAY });
  firestore.seed("workspaces/charly/sales/s1", { createdAt: now - 3 * DAY });
  firestore.seed("workspaces/charly/quotations/q1", { createdAt: now - 10 * DAY });
  const month = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
  }).format(new Date(now));
  firestore.seed(`workspaces/charly/emailUsage/${month}-01`, { count: 4 });
  firestore.seed(`workspaces/charly/emailUsage/${month}-02`, { count: 3 });
  firestore.seed("workspaces/charly/emailUsage/2000-01-01", { count: 99 });
});

const get = (uid: string) =>
  route.GET(authedRequest("http://localhost/api/admin/workspace-usage", { method: "GET", uid }));

describe("GET /api/admin/workspace-usage", () => {
  it("sólo el super admin", async () => {
    expect((await get("charly")).status).toBe(403);
  });

  it("última actividad, conteos, fotos y correos del mes por bodega", async () => {
    const response = await get("elias");
    expect(response.status).toBe(200);
    const { workspaces } = (await response.json()) as {
      workspaces: Array<Record<string, unknown>>;
    };
    const charly = workspaces.find((row) => row.workspaceId === "charly");
    const hector = workspaces.find((row) => row.workspaceId === "hector");
    expect(charly).toMatchObject({
      products: 2,
      sales: 1,
      movements: 2,
      emailsThisMonth: 7,
      storageBytes: 320_000,
    });
    // Lo más reciente: el movimiento de hace 2 días.
    expect(Math.round((Date.now() - Number(charly?.lastActivityAt)) / DAY)).toBe(2);
    expect(hector).toMatchObject({
      lastActivityAt: null,
      products: 0,
      sales: 0,
      storageBytes: 1_000,
    });
  });
});
