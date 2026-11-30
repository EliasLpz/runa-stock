// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 2 · equipo y puntos por servidor (D-2.4, D-2.5, D-2.6). Escenario: bodega de Charly con
 * los puntos "papas" y "tia"; la tía es admin de su punto; el primo es ventas en la principal.
 * Más una bodega ajena ("hector") para el caso cross-tenant.
 */

const WID = "charly";
const OTRA = "hector";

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
const { POST: acceptInvite } = await import("@/app/api/workspace/accept-invite/route");
const { POST: branchStatus } = await import("@/app/api/workspace/branches/[branchId]/status/route");

let firestore: FakeAdminFirestore;
const URL_MEMBERS = "http://localhost/api/workspace/members";

function member(access: Record<string, string>, extra: Record<string, unknown> = {}) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
    ...extra,
  };
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  state.claims = {
    nuevo: { email: "nuevo@test.mx", email_verified: true },
    falso: { email: "nuevo@test.mx", email_verified: false },
  };

  for (const uid of [WID, OTRA, "tia", "primo", "mama", "nuevo", "falso"]) {
    firestore.seed(`users/${uid}`, {
      roles: [],
      status: "active",
      email: `${uid}@test.mx`,
      memberships: [],
    });
  }
  firestore.seed(`workspaces/${WID}`, {
    status: "active",
    name: "Charly",
    username: "charly",
    ownerId: WID,
  });
  firestore.seed(`workspaces/${OTRA}`, {
    status: "active",
    name: "Héctor",
    username: "hector",
    ownerId: OTRA,
  });
  firestore.seed(`workspaces/${WID}/branches/papas`, { status: "active" });
  firestore.seed(`workspaces/${WID}/branches/tia`, { status: "active" });
  firestore.seed(
    `workspaces/${WID}/members/tia`,
    member({ tia: "admin" }, { email: "tia@test.mx" }),
  );
  firestore.seed(`workspaces/${WID}/members/primo`, member({ main: "ventas" }));
  firestore.seed(
    `workspaces/${WID}/members/mama`,
    member({ papas: "ventas", tia: "ventas" }, { email: "mama@test.mx" }),
  );
});

function invite(uid: string, body: Record<string, unknown>) {
  return members.POST(authedRequest(URL_MEMBERS, { uid, body: { workspaceId: WID, ...body } }));
}

describe("invitar (POST /api/workspace/members)", () => {
  it("el dueño invita a cualquier ubicación", async () => {
    const response = await invite(WID, {
      email: "nuevo@test.mx",
      access: { main: "operaciones", papas: "admin" },
    });
    expect(response.status).toBe(200);
    expect(firestore.raw(`invites/${WID}__nuevo@test.mx`)).toMatchObject({
      workspaceId: WID,
      access: { main: "operaciones", papas: "admin" },
      invitedBy: WID,
    });
  });

  it("la admin de un punto sólo invita a su punto: ni a la principal ni a otro punto", async () => {
    expect(
      (await invite("tia", { email: "nuevo@test.mx", access: { tia: "ventas" } })).status,
    ).toBe(200);
    expect(
      (await invite("tia", { email: "otro@test.mx", access: { main: "ventas" } })).status,
    ).toBe(403);
    expect(
      (await invite("tia", { email: "otro@test.mx", access: { papas: "ventas" } })).status,
    ).toBe(403);
    expect(firestore.raw("invites/charly__otro@test.mx")).toBeUndefined();
  });

  it("ventas no administra el equipo", async () => {
    expect(
      (await invite("primo", { email: "nuevo@test.mx", access: { main: "ventas" } })).status,
    ).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("el dueño de otra bodega no invita a la de Charly (cross-tenant)", async () => {
    expect((await invite(OTRA, { email: "nuevo@test.mx", access: { main: "admin" } })).status).toBe(
      403,
    );
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("rechaza ubicaciones inexistentes o archivadas y a quien ya es miembro", async () => {
    firestore.seed(`workspaces/${WID}/branches/vieja`, { status: "archived" });
    expect(
      (await invite(WID, { email: "nuevo@test.mx", access: { vieja: "ventas" } })).status,
    ).toBe(400);
    expect(
      (await invite(WID, { email: "nuevo@test.mx", access: { fantasma: "ventas" } })).status,
    ).toBe(400);
    expect((await invite(WID, { email: "mama@test.mx", access: { main: "ventas" } })).status).toBe(
      409,
    );
  });

  it("con la bodega en revisión no se invita", async () => {
    firestore.seed(`workspaces/${WID}`, {
      status: "pending",
      name: "Charly",
      username: "charly",
      ownerId: WID,
    });
    expect((await invite(WID, { email: "nuevo@test.mx", access: { main: "ventas" } })).status).toBe(
      409,
    );
  });
});

describe("editar y quitar", () => {
  function patch(uid: string, memberId: string, access: Record<string, string>) {
    return members.PATCH(
      authedRequest(URL_MEMBERS, {
        method: "PATCH",
        uid,
        body: { workspaceId: WID, memberId, access },
      }),
    );
  }
  function remove(uid: string, memberId: string) {
    return members.DELETE(
      authedRequest(`${URL_MEMBERS}?workspaceId=${WID}&memberId=${memberId}`, {
        method: "DELETE",
        uid,
      }),
    );
  }

  it("la admin de su punto sólo cambia el rol ahí y respeta el resto del acceso", async () => {
    const response = await patch("tia", "mama", { tia: "admin" });
    expect(response.status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}/members/mama`)?.access).toEqual({
      papas: "ventas",
      tia: "admin",
    });
  });

  it("la admin de su punto no puede darse ni dar acceso a otro punto", async () => {
    expect((await patch("tia", "mama", { papas: "admin" })).status).toBe(403);
    expect((await patch("tia", "tia", { tia: "admin", main: "admin" })).status).toBe(400);
  });

  it("quitar desde un punto sólo quita ese punto; el dueño quita del todo", async () => {
    expect((await remove("tia", "mama")).status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}/members/mama`)?.access).toEqual({ papas: "ventas" });

    expect((await remove(WID, "mama")).status).toBe(200);
    expect(firestore.raw(`workspaces/${WID}/members/mama`)).toBeUndefined();
  });

  it("nadie se quita a sí mismo y ventas no quita a nadie", async () => {
    expect((await remove("tia", "tia")).status).toBe(400);
    expect((await remove("primo", "mama")).status).toBe(403);
  });
});

describe("aceptar invitación", () => {
  const URL_ACCEPT = "http://localhost/api/workspace/accept-invite";

  beforeEach(async () => {
    await invite(WID, { email: "nuevo@test.mx", access: { papas: "ventas" } });
  });

  it("con correo verificado se une, con el estado de la bodega copiado", async () => {
    const response = await acceptInvite(authedRequest(URL_ACCEPT, { uid: "nuevo" }));
    expect(await response.json()).toMatchObject({
      joined: [{ workspaceId: WID, workspaceUsername: "charly" }],
    });
    expect(firestore.raw(`workspaces/${WID}/members/nuevo`)).toMatchObject({
      access: { papas: "ventas" },
      workspaceStatus: "active",
      suspendedLocations: [],
    });
    expect(firestore.raw(`invites/${WID}__nuevo@test.mx`)).toBeUndefined();
    expect(firestore.raw("users/nuevo")?.memberships).toEqual([
      { workspaceId: WID, workspaceName: "Charly", workspaceUsername: "charly", status: "active" },
    ]);
  });

  it("con el correo sin verificar no se une (nadie se queda con el lugar de otro)", async () => {
    const response = await acceptInvite(authedRequest(URL_ACCEPT, { uid: "falso" }));
    expect(await response.json()).toEqual({ joined: [], needsVerification: true });
    expect(firestore.raw(`workspaces/${WID}/members/falso`)).toBeUndefined();
  });

  it("una invitación vencida se borra sin dar acceso", async () => {
    const id = `invites/${WID}__nuevo@test.mx`;
    firestore.seed(id, { ...firestore.raw(id), expiresAt: Date.now() - 1 });
    const response = await acceptInvite(authedRequest(URL_ACCEPT, { uid: "nuevo" }));
    expect(await response.json()).toMatchObject({ joined: [] });
    expect(firestore.raw(`workspaces/${WID}/members/nuevo`)).toBeUndefined();
    expect(firestore.raw(id)).toBeUndefined();
  });
});

describe("estado de un punto (POST /api/workspace/branches/{id}/status)", () => {
  function setStatus(uid: string, branchId: string, action: string) {
    return branchStatus(
      authedRequest(`http://localhost/api/workspace/branches/${branchId}/status`, {
        uid,
        body: { workspaceId: WID, action },
      }),
      { params: Promise.resolve({ branchId }) } as never,
    );
  }

  it("el dueño suspende un punto y el corte llega a quien tiene acceso ahí", async () => {
    const response = await setStatus(WID, "papas", "suspend");
    expect(await response.json()).toEqual({ status: "suspended", membersUpdated: 1 });
    expect(firestore.raw(`workspaces/${WID}/branches/papas`)?.status).toBe("suspended");
    expect(firestore.writtenPaths).toContain(`workspaces/${WID}/members/mama`);
    expect(firestore.writtenPaths).not.toContain(`workspaces/${WID}/members/tia`);
  });

  it("la admin de un punto no suspende puntos (ni el suyo)", async () => {
    expect((await setStatus("tia", "tia", "suspend")).status).toBe(403);
    expect(firestore.writtenPaths).toEqual([]);
  });

  it("transición inválida responde 409", async () => {
    expect((await setStatus(WID, "papas", "reactivate")).status).toBe(409);
  });
});
