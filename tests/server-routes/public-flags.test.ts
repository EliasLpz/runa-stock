// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 18 · bloque 18.6: guía y landing leen las banderas globales en caché; al guardar las
 * banderas en `/admin`, el super admin (y nadie más) marca vieja esa caché.
 */
const state = vi.hoisted(() => ({ firestore: null as unknown, revalidated: [] as string[] }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  revalidateTag: (tag: string) => state.revalidated.push(tag),
}));

const { POST: refresh } = await import("@/app/api/admin/feature-flags/route");
const { getPublicFeatureFlags, PUBLIC_FLAGS_TAG } = await import("@/entities/feature-flags/server");
const { publicGuideModules, ONLINE_PAYMENTS_GUIDE_SLUG } =
  await import("@/shared/config/guide-content");

let firestore: FakeAdminFirestore;

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.revalidated = [];
  firestore.seed("users/elias", { roles: ["admin"], status: "active" });
  firestore.seed("users/charly", { roles: [], status: "active" });
});

describe("banderas públicas", () => {
  it("sólo el super admin refresca la caché", async () => {
    const as = (uid: string) =>
      refresh(authedRequest("http://localhost/api/admin/feature-flags", { uid, body: {} }));
    expect((await as("charly")).status).toBe(403);
    expect(state.revalidated).toEqual([]);
    expect((await as("elias")).status).toBe(200);
    expect(state.revalidated).toEqual([PUBLIC_FLAGS_TAG]);
  });

  it("piloto o apagada: la guía no lista cobro en línea; encendida, sí", async () => {
    const listed = async () =>
      publicGuideModules(await getPublicFeatureFlags()).some(
        (entry) => entry.slug === ONLINE_PAYMENTS_GUIDE_SLUG,
      );
    expect(await listed()).toBe(false);
    firestore.seed("appConfig/featureFlags", { pilotEnableOnlinePayments: true });
    expect(await listed()).toBe(false);
    firestore.seed("appConfig/featureFlags", {
      enableOnlinePayments: true,
      pilotEnableOnlinePayments: true,
    });
    expect(await listed()).toBe(true);
  });

  it("sin Admin SDK, lo gobernado se lee apagado", async () => {
    state.firestore = null;
    expect(await getPublicFeatureFlags()).toEqual({ enableOnlinePayments: false });
  });
});
