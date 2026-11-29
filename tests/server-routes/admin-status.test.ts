// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 1 · rutas del super admin y siembra del super admin. Corren con el Admin SDK, que ignora
 * `firestore.rules`: la única barrera es `authorizeRequest` y lo que cada handler valida. Cada
 * rechazo afirma también que **no hubo escrituras**.
 */

const ADMIN = "elias";
const DUENO = "charly";
const EMPLEADO = "empleado-1";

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

const { POST: bootstrap } = await import("@/app/api/account/bootstrap/route");
const { POST: workspaceStatus } = await import("@/app/api/admin/workspaces/[wid]/status/route");
const { POST: userStatus } = await import("@/app/api/admin/users/[uid]/status/route");

let firestore: FakeAdminFirestore;

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.claims = {
    [ADMIN]: { email: "elias@test.mx", email_verified: true },
    [DUENO]: { email: "charly@test.mx", email_verified: true },
  };
  process.env.INITIAL_ADMIN_EMAIL = "Elias@Test.mx";

  firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "active" });
  firestore.seed(`users/${DUENO}`, { roles: [], status: "active" });
  firestore.seed(`workspaces/${DUENO}`, { status: "pending", approvedAt: null });
  firestore.seed(`workspaces/${DUENO}/members/${EMPLEADO}`, { workspaceStatus: "pending" });
});

describe("POST /api/admin/workspaces/{wid}/status", () => {
  const url = `http://localhost/api/admin/workspaces/${DUENO}/status`;

  it("sin token responde 401", async () => {
    const response = await workspaceStatus(
      authedRequest(url, { body: { action: "approve" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(401);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("un dueño que no es super admin recibe 403 y no escribe nada (ni en su propia bodega)", async () => {
    const response = await workspaceStatus(
      authedRequest(url, { uid: DUENO, body: { action: "approve" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
    expect(firestore.raw(`workspaces/${DUENO}`)?.status).toBe("pending");
  });

  it("el super admin aprueba y el estado se propaga a los miembros en el mismo batch", async () => {
    const response = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "approve" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "active", membersUpdated: 1 });
    expect(firestore.raw(`workspaces/${DUENO}`)).toMatchObject({
      status: "active",
      approvedBy: ADMIN,
    });
    expect(firestore.raw(`workspaces/${DUENO}/members/${EMPLEADO}`)?.workspaceStatus).toBe(
      "active",
    );
  });

  it("suspender exige motivo y propaga `suspended` a los miembros", async () => {
    const sinMotivo = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "suspend" } }),
      params({ wid: DUENO }),
    );
    expect(sinMotivo.status).toBe(400);
    expect(firestore.writtenPaths).toEqual([]);

    const response = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "suspend", reason: "No ha pagado" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(200);
    expect(firestore.raw(`workspaces/${DUENO}`)).toMatchObject({
      status: "suspended",
      suspendedBy: ADMIN,
      suspendedReason: "No ha pagado",
    });
    expect(firestore.raw(`workspaces/${DUENO}/members/${EMPLEADO}`)?.workspaceStatus).toBe(
      "suspended",
    );
  });

  it("una transición fuera de lugar responde 409 sin escribir", async () => {
    const response = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "reactivate" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(409);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("una bodega inexistente responde 404", async () => {
    const response = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "approve" } }),
      params({ wid: "no-existe" }),
    );
    expect(response.status).toBe(404);
  });

  it("un super admin suspendido ya no puede usar la ruta", async () => {
    firestore.seed(`users/${ADMIN}`, { roles: ["admin"], status: "suspended" });
    const response = await workspaceStatus(
      authedRequest(url, { uid: ADMIN, body: { action: "approve" } }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
  });
});

describe("POST /api/admin/users/{uid}/status", () => {
  const url = (uid: string) => `http://localhost/api/admin/users/${uid}/status`;

  it("un no-admin recibe 403", async () => {
    const response = await userStatus(
      authedRequest(url(ADMIN), { uid: DUENO, body: { action: "suspend", reason: "porque sí" } }),
      params({ uid: ADMIN }),
    );
    expect(response.status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("el super admin suspende y reactiva una cuenta", async () => {
    const suspend = await userStatus(
      authedRequest(url(DUENO), {
        uid: ADMIN,
        body: { action: "suspend", reason: "Uso indebido" },
      }),
      params({ uid: DUENO }),
    );
    expect(suspend.status).toBe(200);
    expect(firestore.raw(`users/${DUENO}`)).toMatchObject({
      status: "suspended",
      suspendedReason: "Uso indebido",
    });

    const reactivate = await userStatus(
      authedRequest(url(DUENO), { uid: ADMIN, body: { action: "reactivate" } }),
      params({ uid: DUENO }),
    );
    expect(reactivate.status).toBe(200);
    expect(firestore.raw(`users/${DUENO}`)).toMatchObject({ status: "active", suspendedAt: null });
  });

  it("una cuenta suspendida recibe 403 en cualquier ruta", async () => {
    firestore.seed(`users/${DUENO}`, { roles: [], status: "suspended" });
    const response = await bootstrap(
      authedRequest("http://localhost/api/account/bootstrap", { uid: DUENO }),
    );
    expect(response.status).toBe(403);
  });

  it("no se suspende a sí mismo ni a otro super admin", async () => {
    const self = await userStatus(
      authedRequest(url(ADMIN), { uid: ADMIN, body: { action: "suspend", reason: "prueba" } }),
      params({ uid: ADMIN }),
    );
    expect(self.status).toBe(400);

    firestore.seed("users/otro-admin", { roles: ["admin"], status: "active" });
    const other = await userStatus(
      authedRequest(url("otro-admin"), {
        uid: ADMIN,
        body: { action: "suspend", reason: "prueba" },
      }),
      params({ uid: "otro-admin" }),
    );
    expect(other.status).toBe(409);
    expect(firestore.writtenPaths).toEqual([]);
  });
});

describe("POST /api/account/bootstrap", () => {
  const url = "http://localhost/api/account/bootstrap";

  it("una cuenta cualquiera no recibe roles", async () => {
    const response = await bootstrap(authedRequest(url, { uid: DUENO }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ isPlatformAdmin: false });
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("el correo de INITIAL_ADMIN_EMAIL verificado recibe el rol y su bodega queda aprobada", async () => {
    firestore.seed("users/nuevo", { roles: [], status: "active" });
    firestore.seed("workspaces/nuevo", { status: "pending" });
    state.claims.nuevo = { email: "elias@test.mx", email_verified: true };

    const response = await bootstrap(authedRequest(url, { uid: "nuevo" }));
    expect(await response.json()).toEqual({ isPlatformAdmin: true });
    expect(firestore.raw("users/nuevo")?.roles).toEqual(["admin"]);
    expect(firestore.raw("workspaces/nuevo")).toMatchObject({
      status: "active",
      approvedBy: "nuevo",
    });
  });

  it("con el correo sin verificar no hay rol", async () => {
    firestore.seed("users/nuevo", { roles: [], status: "active" });
    state.claims.nuevo = { email: "elias@test.mx", email_verified: false };
    const response = await bootstrap(authedRequest(url, { uid: "nuevo" }));
    expect(await response.json()).toEqual({ isPlatformAdmin: false });
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("sin INITIAL_ADMIN_EMAIL nadie es super admin por siembra", async () => {
    delete process.env.INITIAL_ADMIN_EMAIL;
    firestore.seed("users/nuevo", { roles: [], status: "active" });
    state.claims.nuevo = { email: "elias@test.mx", email_verified: true };
    const response = await bootstrap(authedRequest(url, { uid: "nuevo" }));
    expect(await response.json()).toEqual({ isPlatformAdmin: false });
  });
});
