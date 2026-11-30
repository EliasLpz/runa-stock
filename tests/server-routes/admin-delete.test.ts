// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, FakeAdminFirestore } from "./fake-admin";

/**
 * Eliminar cuentas y bodegas desde Super admin (30-nov-2026). Corren con el Admin SDK, que ignora
 * las reglas: la barrera es la ruta. Se afirma qué se borra (Firestore, Storage y Auth), qué se
 * queda (el historial con el nombre congelado, las cuentas que siguen en otra bodega) y que cada
 * rechazo no escribe nada.
 */

const ADMIN = "elias";
const DUENO = "charly";
const SOLO = "emp-solo"; // sólo trabaja en la bodega de Charly
const DOBLE = "emp-doble"; // trabaja en Charly y en la de Héctor
const HECTOR = "hector"; // dueño de su bodega y además miembro de la de Charly
const W = `workspaces/${DUENO}`;

const state = vi.hoisted(() => ({
  firestore: null as unknown,
  authUsers: new Map<string, { uid: string; email: string }>(),
  deletedAuth: [] as string[],
  files: [] as string[],
  deletedFiles: [] as string[],
}));

vi.mock("@/shared/api/firebase-admin", async () => {
  const { createFakeAdminAuth: fakeAuth } = await import("./fake-admin");
  return {
    getAdminFirestore: () => state.firestore,
    getAdminAuth: () => ({
      ...fakeAuth({}),
      getUser: async (uid: string) => {
        const user = state.authUsers.get(uid);
        if (!user) throw Object.assign(new Error("no existe"), { code: "auth/user-not-found" });
        return user;
      },
      deleteUser: async (uid: string) => {
        state.deletedAuth.push(uid);
        state.authUsers.delete(uid);
      },
    }),
    getAdminStorageBucket: () => ({
      getFiles: async ({ prefix }: { prefix: string }) => [
        state.files
          .filter((name) => name.startsWith(prefix))
          .map((name) => ({ name, delete: async () => void state.deletedFiles.push(name) })),
      ],
    }),
    getStorageBucketName: () => "test-bucket",
  };
});

const workspaceRoute = await import("@/app/api/admin/workspaces/[wid]/route");
const userRoute = await import("@/app/api/admin/users/[uid]/route");
const userExport = await import("@/app/api/admin/users/[uid]/export/route");

let firestore: FakeAdminFirestore;

function params<T>(value: T) {
  return { params: Promise.resolve(value) } as never;
}

function profile(uid: string, extra: Record<string, unknown> = {}) {
  return {
    uid,
    email: `${uid}@test.mx`,
    username: uid,
    displayName: uid.toUpperCase(),
    roles: [],
    status: "active",
    memberships: [],
    createdAt: 1,
    ...extra,
  };
}

function membership(workspaceId: string, name: string) {
  return { workspaceId, workspaceName: name, workspaceUsername: workspaceId, status: "active" };
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.deletedAuth = [];
  state.deletedFiles = [];
  state.files = [`${W}/products/p1/foto.webp`, `${W}/branding/logo.png`, "workspaces/hector/x.png"];
  state.authUsers = new Map(
    [ADMIN, DUENO, SOLO, DOBLE, HECTOR].map((uid) => [uid, { uid, email: `${uid}@test.mx` }]),
  );

  firestore.seed(`users/${ADMIN}`, profile(ADMIN, { roles: ["admin"] }));
  firestore.seed(`workspaces/${ADMIN}`, { name: "Runa", username: "runa-stock", ownerId: ADMIN });

  firestore.seed(`users/${DUENO}`, profile(DUENO));
  firestore.seed(W, { name: "Charly", username: "cdr", ownerId: DUENO, status: "active" });
  firestore.seed(`${W}/branches/plaza`, { name: "Plaza" });
  firestore.seed(`${W}/products/p1`, { name: "Cargador" });
  firestore.seed(`usernames/cdr`, { username: "cdr", ownerId: DUENO });
  firestore.seed(`usernames/${DUENO}`, { username: DUENO, ownerId: DUENO });
  firestore.seed(`storefronts/${DUENO}__main`, { workspaceId: DUENO, locationId: "main" });
  firestore.seed(`publicListings/${DUENO}__main__p1`, { workspaceId: DUENO });
  firestore.seed(`domains/cdr.com`, { workspaceId: DUENO, status: "active" });
  firestore.seed(`invites/${DUENO}__nuevo@test.mx`, { workspaceId: DUENO, email: "nuevo@test.mx" });

  firestore.seed(`users/${SOLO}`, profile(SOLO, { memberships: [membership(DUENO, "Charly")] }));
  firestore.seed(`usernames/${SOLO}`, { username: SOLO, ownerId: SOLO });
  firestore.seed(`${W}/members/${SOLO}`, { uid: SOLO, access: { plaza: "operaciones" } });

  firestore.seed(
    `users/${DOBLE}`,
    profile(DOBLE, { memberships: [membership(DUENO, "Charly"), membership(HECTOR, "Héctor")] }),
  );
  firestore.seed(`${W}/members/${DOBLE}`, { uid: DOBLE, access: { main: "admin" } });

  firestore.seed(
    `users/${HECTOR}`,
    profile(HECTOR, { memberships: [membership(DUENO, "Charly")] }),
  );
  firestore.seed(`workspaces/${HECTOR}`, { name: "Héctor", username: HECTOR, ownerId: HECTOR });
  firestore.seed(`workspaces/${HECTOR}/members/${DOBLE}`, {
    uid: DOBLE,
    access: { main: "ventas" },
  });
  firestore.seed(`${W}/members/${HECTOR}`, { uid: HECTOR, access: { plaza: "admin" } });
  // Historial de otra bodega con el uid y el nombre congelado de quien vendió.
  firestore.seed(`workspaces/${HECTOR}/sales/v1`, { soldBy: DOBLE, soldByName: "Doble" });
});

function removeWorkspace(uid: string | undefined, wid: string, confirm: unknown) {
  return workspaceRoute.DELETE(
    authedRequest(`http://localhost/api/admin/workspaces/${wid}`, {
      method: "DELETE",
      uid,
      body: { confirm },
    }),
    params({ wid }),
  );
}

function removeUser(uid: string | undefined, target: string, confirm: unknown) {
  return userRoute.DELETE(
    authedRequest(`http://localhost/api/admin/users/${target}`, {
      method: "DELETE",
      uid,
      body: { confirm },
    }),
    params({ uid: target }),
  );
}

describe("DELETE /api/admin/workspaces/{wid}", () => {
  it("sin token 401 y sin super admin 403, sin escribir nada", async () => {
    expect((await removeWorkspace(undefined, DUENO, "cdr")).status).toBe(401);
    expect((await removeWorkspace(DUENO, DUENO, "cdr")).status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
    expect(state.deletedAuth).toEqual([]);
  });

  it("la vista previa separa las cuentas que se van de las que sólo pierden la bodega", async () => {
    const response = await workspaceRoute.GET(
      authedRequest(`http://localhost/api/admin/workspaces/${DUENO}`, {
        method: "GET",
        uid: ADMIN,
      }),
      params({ wid: DUENO }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.blocked).toBeNull();
    expect(body.deleteAccounts.map((account: { email: string }) => account.email).sort()).toEqual(
      [`${DUENO}@test.mx`, `${SOLO}@test.mx`].sort(),
    );
    expect(body.keepAccounts.map((account: { email: string }) => account.email).sort()).toEqual(
      [`${DOBLE}@test.mx`, `${HECTOR}@test.mx`].sort(),
    );
    expect(JSON.stringify(body)).not.toContain(`"${SOLO}"`);
  });

  it("una confirmación que no coincide responde 400 y no borra nada", async () => {
    const response = await removeWorkspace(ADMIN, DUENO, "Charly");
    expect(response.status).toBe(400);
    expect(firestore.writtenPaths).toEqual([]);
    expect(state.deletedAuth).toEqual([]);
    expect(state.deletedFiles).toEqual([]);
  });

  it("borra la bodega, sus archivos, lo de fuera y las cuentas que sólo existían por ella", async () => {
    const response = await removeWorkspace(ADMIN, DUENO, "cdr");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      files: 2,
      deletedAccounts: 2,
      detachedAccounts: 2,
    });

    for (const path of [
      W,
      `${W}/branches/plaza`,
      `${W}/products/p1`,
      `${W}/members/${SOLO}`,
      "usernames/cdr",
      `usernames/${DUENO}`,
      `usernames/${SOLO}`,
      `storefronts/${DUENO}__main`,
      `publicListings/${DUENO}__main__p1`,
      "domains/cdr.com",
      `invites/${DUENO}__nuevo@test.mx`,
      `users/${DUENO}`,
      `users/${SOLO}`,
    ]) {
      expect(firestore.raw(path), path).toBeUndefined();
    }
    expect(state.deletedFiles.sort()).toEqual(
      [`${W}/branding/logo.png`, `${W}/products/p1/foto.webp`].sort(),
    );
    expect(state.deletedAuth.sort()).toEqual([DUENO, SOLO].sort());

    // Quien sigue en otra bodega sólo pierde ésta.
    expect(firestore.raw(`users/${DOBLE}`)?.memberships).toEqual([membership(HECTOR, "Héctor")]);
    expect(firestore.raw(`users/${HECTOR}`)?.memberships).toEqual([]);
    expect(firestore.raw(`workspaces/${HECTOR}/members/${DOBLE}`)).toBeDefined();
    expect(firestore.raw(`workspaces/${HECTOR}/sales/v1`)).toEqual({
      soldBy: DOBLE,
      soldByName: "Doble",
    });
    expect(state.authUsers.has(DOBLE)).toBe(true);
    expect(state.authUsers.has(HECTOR)).toBe(true);
  });

  it("acepta el correo del dueño (desde Cuentas)", async () => {
    expect((await removeWorkspace(ADMIN, DUENO, "CHARLY@test.mx")).status).toBe(200);
    expect(firestore.raw(W)).toBeUndefined();
  });

  it("no borra la bodega de un super admin ni la propia", async () => {
    expect((await removeWorkspace(ADMIN, ADMIN, "runa-stock")).status).toBe(400);
    firestore.seed(`users/otro-admin`, profile("otro-admin", { roles: ["admin"] }));
    firestore.seed(`workspaces/otro-admin`, {
      name: "Otra",
      username: "otra",
      ownerId: "otro-admin",
    });
    const response = await removeWorkspace(ADMIN, "otro-admin", "otra");
    expect(response.status).toBe(409);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("una bodega que no existe responde 404", async () => {
    expect((await removeWorkspace(ADMIN, "nadie", "nadie")).status).toBe(404);
  });
});

describe("DELETE /api/admin/users/{uid}", () => {
  it("no deja borrarse a sí mismo, a otro super admin ni al dueño de una bodega", async () => {
    expect((await removeUser(ADMIN, ADMIN, `${ADMIN}@test.mx`)).status).toBe(400);
    firestore.seed(`users/otro-admin`, profile("otro-admin", { roles: ["admin"] }));
    expect((await removeUser(ADMIN, "otro-admin", "otro-admin@test.mx")).status).toBe(409);
    const owner = await removeUser(ADMIN, HECTOR, `${HECTOR}@test.mx`);
    expect(owner.status).toBe(409);
    expect((await owner.json()).error).toContain("Héctor");
    expect(firestore.writtenPaths).toEqual([]);
    expect(state.deletedAuth).toEqual([]);
  });

  it("sin super admin 403, y una confirmación que no coincide 400", async () => {
    expect((await removeUser(DUENO, SOLO, `${SOLO}@test.mx`)).status).toBe(403);
    expect((await removeUser(ADMIN, SOLO, "otro@test.mx")).status).toBe(400);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("borra la cuenta de todas sus bodegas, su enlace, su perfil y su acceso; el historial queda", async () => {
    firestore.seed(`invites/${HECTOR}__${DOBLE}@test.mx`, {
      workspaceId: HECTOR,
      email: `${DOBLE}@test.mx`,
    });
    firestore.seed(`usernames/${DOBLE}`, { username: DOBLE, ownerId: DOBLE });

    const response = await removeUser(ADMIN, DOBLE, `${DOBLE}@TEST.mx`);
    expect(response.status).toBe(200);

    expect(firestore.raw(`users/${DOBLE}`)).toBeUndefined();
    expect(firestore.raw(`usernames/${DOBLE}`)).toBeUndefined();
    expect(firestore.raw(`${W}/members/${DOBLE}`)).toBeUndefined();
    expect(firestore.raw(`workspaces/${HECTOR}/members/${DOBLE}`)).toBeUndefined();
    expect(firestore.raw(`invites/${HECTOR}__${DOBLE}@test.mx`)).toBeUndefined();
    expect(state.deletedAuth).toEqual([DOBLE]);

    // Lo demás no se toca: la venta conserva el nombre, las bodegas siguen.
    expect(firestore.raw(`workspaces/${HECTOR}/sales/v1`)?.soldByName).toBe("Doble");
    expect(firestore.raw(W)).toBeDefined();
    expect(firestore.raw(`${W}/members/${SOLO}`)).toBeDefined();
    expect(state.deletedFiles).toEqual([]);
  });

  it("una cuenta que no existe en ningún lado responde 404", async () => {
    expect((await removeUser(ADMIN, "fantasma", "fantasma@test.mx")).status).toBe(404);
  });
});

describe("GET /api/admin/users/{uid}/export", () => {
  function download(uid: string, target: string) {
    return userExport.GET(
      authedRequest(`http://localhost/api/admin/users/${target}/export`, { method: "GET", uid }),
      params({ uid: target }),
    );
  }

  it("sólo el super admin la descarga", async () => {
    expect((await download(DUENO, SOLO)).status).toBe(403);
  });

  it("en español, con sus bodegas y roles, sin ids", async () => {
    const response = await download(ADMIN, DOBLE);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.cuenta.correo).toBe(`${DOBLE}@test.mx`);
    expect(body.bodegas.map((entry: { bodega: string }) => entry.bodega)).toEqual([
      "Charly",
      "Héctor",
    ]);
    expect(body.bodegas[0].accesos).toEqual([{ lugar: "Bodega principal", rol: "Admin" }]);
    const text = JSON.stringify(body);
    expect(text).not.toContain(`"${DUENO}"`);
    expect(text).not.toContain("workspaces/");
  });
});
