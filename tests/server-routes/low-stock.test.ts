// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 24 · existencia baja: mínimos por producto y ubicación, aviso sólo al cruzar, el correo
 * diario a los admins de la ubicación (sin lo ya resurtido) y las preferencias de cada quien.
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

const { POST: minimums } = await import("@/app/api/inventory/minimums/route");
const { POST: alertPrefs } = await import("@/app/api/account/alert-prefs/route");
const { POST: cron } = await import("@/app/api/cron/low-stock/route");
const { checkLowStock, sendLowStockDigests } = await import("@/entities/inventory/server");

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

function stock(productId: string, locationId: string, good: number, detail = 0) {
  firestore.seed(`${W}/stock/${productId}__good__${locationId}`, {
    productId,
    condition: "good",
    locationId,
    qty: good,
  });
  firestore.seed(`${W}/stock/${productId}__detail__${locationId}`, {
    productId,
    condition: "detail",
    locationId,
    qty: detail,
  });
}

const setMin = (uid: string, body: Record<string, unknown>) =>
  minimums(
    authedRequest("http://localhost/api/inventory/minimums", {
      uid,
      body: { workspaceId: WID, locationId: "tia", productId: "cargador", ...body },
    }),
  );

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "tiaadmin", "tiaventas", "tiaops"]) {
    firestore.seed(`users/${uid}`, {
      roles: [],
      status: "active",
      displayName: uid,
      email: `${uid}@test.mx`,
    });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active" });
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/members/tiaops`, member({ tia: "operaciones" }));
  firestore.seed(`${W}/products/cargador`, { name: "Cargador 20W" });
  firestore.seed(`${W}/products/funda`, { name: "Funda" });
});
afterEach(() => vi.unstubAllEnvs());

describe("Fase 24 · existencia baja", () => {
  it("el mínimo lo ponen admin y ventas de la ubicación; null lo regresa al de siempre", async () => {
    expect((await setMin("tiaops", { min: 5 })).status).toBe(403);
    expect((await setMin("tiaventas", { min: 5 })).status).toBe(200);
    expect((await setMin("tiaadmin", { productId: "funda", min: 0 })).status).toBe(200);
    expect(firestore.raw(`${W}/stockAlertSettings/tia`)?.minimums).toEqual({
      cargador: 5,
      funda: 0,
    });
    await setMin("tiaadmin", { min: null });
    expect(firestore.raw(`${W}/stockAlertSettings/tia`)?.minimums).toEqual({ funda: 0 });
    expect((await setMin("tiaadmin", { min: -1 })).status).toBe(400);
  });

  it("sólo avisa al cruzar su mínimo; 0 no avisa; lo que sube no cuenta", async () => {
    firestore.seed(`${W}/stockAlertSettings/tia`, { minimums: { cargador: 5, funda: 0 } });
    // Vendieron 2: de 7 a 5 (4 buenos + 1 con detalle) → cruza.
    stock("cargador", "tia", 4, 1);
    stock("funda", "tia", 0);
    expect(
      await checkLowStock(
        firestore as never,
        WID,
        [
          { productId: "cargador", locationId: "tia", delta: -2 },
          { productId: "funda", locationId: "tia", delta: -3 },
        ],
        1_000,
      ),
    ).toBe(1);
    expect(firestore.raw(`lowStockAlerts/${WID}__tia__cargador`)).toMatchObject({
      productName: "Cargador 20W",
      qty: 5,
      min: 5,
      at: 1_000,
      emailedAt: null,
    });
    // Ya estaba abajo: vender otra no vuelve a avisar.
    stock("cargador", "tia", 3, 1);
    expect(
      await checkLowStock(firestore as never, WID, [
        { productId: "cargador", locationId: "tia", delta: -1 },
      ]),
    ).toBe(0);
    expect(firestore.raw(`lowStockAlerts/${WID}__tia__cargador`)?.at).toBe(1_000);
    // Tránsito y entradas no se revisan.
    expect(
      await checkLowStock(firestore as never, WID, [
        { productId: "cargador", locationId: "tia", delta: 4 },
        { productId: "cargador", locationId: "transit:t1", delta: -4 },
      ]),
    ).toBe(0);
  });

  it("el correo diario va a los admins de la ubicación, sin lo ya resurtido ni a quien lo apagó", async () => {
    firestore.seed(`${W}/stockAlertSettings/tia`, { minimums: { cargador: 5 } });
    stock("cargador", "tia", 2);
    stock("funda", "tia", 10);
    firestore.seed(`lowStockAlerts/${WID}__tia__cargador`, {
      workspaceId: WID,
      locationId: "tia",
      productId: "cargador",
      productName: "Cargador 20W",
      emailedAt: null,
    });
    firestore.seed(`lowStockAlerts/${WID}__tia__funda`, {
      workspaceId: WID,
      locationId: "tia",
      productId: "funda",
      productName: "Funda",
      emailedAt: null,
    });
    const sent: Array<{ to: string; rows: unknown }> = [];
    const result = await sendLowStockDigests(firestore as never, {
      now: 5,
      send: async (input) => {
        sent.push({ to: input.to, rows: input.rows });
        return true;
      },
    });
    expect(result).toEqual({ groups: 1, emails: 1, resolved: 1 });
    expect(sent).toEqual([
      { to: "tiaadmin@test.mx", rows: [{ productName: "Cargador 20W", qty: 2, min: 5 }] },
    ]);
    expect(firestore.raw(`lowStockAlerts/${WID}__tia__funda`)?.emailedAt).toBe(5);

    // Otra vuelta: ya no hay pendientes.
    expect(await sendLowStockDigests(firestore as never, { send: async () => true })).toMatchObject(
      { groups: 0 },
    );

    // Quien apagó el correo no lo recibe.
    firestore.seed(`users/tiaadmin`, {
      ...firestore.raw("users/tiaadmin"),
      alertPrefs: { lowStockEmail: false },
    });
    firestore.seed(`lowStockAlerts/${WID}__tia__cargador`, {
      ...firestore.raw(`lowStockAlerts/${WID}__tia__cargador`),
      emailedAt: null,
    });
    const again = await sendLowStockDigests(firestore as never, { send: async () => true });
    expect(again.emails).toBe(0);
  });

  it("la ruta programada pide su clave", async () => {
    const call = (authorization?: string) =>
      cron(
        new Request("http://localhost/api/cron/low-stock", {
          method: "POST",
          headers: authorization ? { authorization } : {},
        }),
      );
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer x")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "secreto-largo");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer otro-largo!!")).status).toBe(401);
    const ok = await call("Bearer secreto-largo");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ groups: 0, emails: 0, resolved: 0 });
  });

  it("cada quien guarda sus preferencias", async () => {
    const response = await alertPrefs(
      authedRequest("http://localhost/api/account/alert-prefs", {
        uid: "tiaventas",
        body: { lowStockPush: false },
      }),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw("users/tiaventas")?.alertPrefs).toEqual({ lowStockPush: false });
  });
});
