// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authedRequest, createFakeAdminAuth, FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 18 · conectar la cuenta de cobro en línea (bloque 18.2). Sólo el admin de ESA ubicación
 * conecta y desconecta (D-P3): el dueño no conecta la de un punto. El `state` de OAuth es de un
 * solo uso y vence. D-P14: si quien la conectó deja de ser admin ahí, o se archiva el punto, la
 * conexión se corta en la misma operación. Se prueba con el proveedor simulado (D-18.6).
 */
const WID = "charly";
const W = `workspaces/${WID}`;

const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
  getAdminAuth: () => createFakeAdminAuth({}),
  getAdminStorageBucket: () => null,
  getStorageBucketName: () => "test-bucket",
}));

const { POST: connect } = await import("@/app/api/payments/[provider]/connect/route");
const { GET: callback } = await import("@/app/api/payments/[provider]/callback/route");
const { POST: disconnect } = await import("@/app/api/payments/[provider]/disconnect/route");
const members = await import("@/app/api/workspace/members/route");
const { POST: branchStatus } = await import("@/app/api/workspace/branches/[branchId]/status/route");
const { decryptToken } = await import("@/entities/payment/server");

let firestore: FakeAdminFirestore;

const params = <T>(value: T) => ({ params: Promise.resolve(value) }) as never;

function member(access: Record<string, string>) {
  return {
    status: "active",
    access,
    locationIds: Object.keys(access),
    workspaceStatus: "active",
    suspendedLocations: [],
  };
}

function postConnect(uid: string, locationId: string, returnTo?: string, provider = "fake") {
  return connect(
    authedRequest(`http://localhost/api/payments/${provider}/connect`, {
      uid,
      body: { workspaceId: WID, locationId, returnTo },
    }),
    params({ provider }),
  );
}

function postDisconnect(uid: string, locationId: string) {
  return disconnect(
    authedRequest("http://localhost/api/payments/fake/disconnect", {
      uid,
      body: { workspaceId: WID, locationId },
    }),
    params({ provider: "fake" }),
  );
}

async function followConnect(uid: string, locationId: string, returnTo?: string) {
  const response = await postConnect(uid, locationId, returnTo);
  expect(response.status).toBe(200);
  const { url } = (await response.json()) as { url: string };
  return callback(new Request(url, { method: "GET" }), params({ provider: "fake" }));
}

function pilot() {
  firestore.seed("appConfig/featureFlags", { pilotEnableOnlinePayments: true });
  firestore.seed(W, { ...firestore.raw(W), featurePilots: ["enableOnlinePayments"] });
}

beforeEach(() => {
  firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  for (const uid of [WID, "primo", "tiaadmin", "tiaventas"]) {
    firestore.seed(`users/${uid}`, { roles: [], status: "active", displayName: uid });
  }
  firestore.seed(W, { status: "active", name: "Charly", ownerId: WID, username: "cdr" });
  firestore.seed(`${W}/members/primo`, member({ main: "admin" }));
  firestore.seed(`${W}/members/tiaadmin`, member({ tia: "admin" }));
  firestore.seed(`${W}/members/tiaventas`, member({ tia: "ventas" }));
  firestore.seed(`${W}/branches/tia`, { name: "Tía", status: "active", archivedAt: null });
  pilot();
});

describe("bandera y piloto (D-18.1)", () => {
  it("nace apagada: 404 aunque la bodega esté en la lista de piloto", async () => {
    firestore.seed("appConfig/featureFlags", {});
    expect((await postConnect("tiaadmin", "tia")).status).toBe(404);
  });

  it("en Sólo piloto, una bodega fuera de la lista también da 404", async () => {
    firestore.seed(W, { ...firestore.raw(W), featurePilots: [] });
    expect((await postConnect("tiaadmin", "tia")).status).toBe(404);
  });

  it("apagada en la bodega gana sobre su piloto", async () => {
    firestore.seed(W, {
      ...firestore.raw(W),
      featureOverrides: { enableOnlinePayments: false },
    });
    expect((await postConnect("tiaadmin", "tia")).status).toBe(404);
  });
});

describe("conectar (D-P3)", () => {
  it("en un punto sólo su admin: ni el dueño, ni la principal, ni ventas", async () => {
    expect((await postConnect(WID, "tia")).status).toBe(403);
    expect((await postConnect("primo", "tia")).status).toBe(403);
    expect((await postConnect("tiaventas", "tia")).status).toBe(403);
    expect(firestore.list("oauthStates")).toHaveLength(0);
  });

  it("el admin del punto conecta: cuenta sin secretos, tokens cifrados y 'cobra en línea'", async () => {
    const response = await followConnect("tiaadmin", "tia", "http://localhost:3000/cdr/cobro");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/cdr/cobro?pago=conectado");
    const account = firestore.raw(`${W}/paymentAccounts/tia`)!;
    expect(account).toMatchObject({
      provider: "fake",
      status: "active",
      connectedBy: "tiaadmin",
      externalUserId: "fake-collector",
    });
    expect(JSON.stringify(account)).not.toContain("fake-access");
    const secret = firestore.raw(`paymentSecrets/${WID}__tia`)!;
    expect(String(secret.accessTokenEnc)).not.toContain("fake-access");
    expect(decryptToken(String(secret.accessTokenEnc), Number(secret.keyVersion))).toMatch(
      /^fake-access-/,
    );
    expect(firestore.raw(`${W}/paymentStatus/tia`)).toMatchObject({ onlineEnabled: true });
  });

  it("el dueño conecta la de la principal", async () => {
    const response = await followConnect(WID, "main");
    expect(response.headers.get("location")).toContain("pago=conectado");
    expect(firestore.raw(`${W}/paymentAccounts/main`)).toMatchObject({ connectedBy: WID });
  });

  it("el state es de un solo uso y vence", async () => {
    const first = await postConnect("tiaadmin", "tia");
    const { url } = (await first.json()) as { url: string };
    await callback(new Request(url), params({ provider: "fake" }));
    const again = await callback(new Request(url), params({ provider: "fake" }));
    expect(again.headers.get("location")).toContain("motivo=used");

    const second = await postConnect("tiaadmin", "tia");
    const nonce = new URL(((await second.json()) as { url: string }).url).searchParams.get(
      "state",
    )!;
    firestore.seed(`oauthStates/${nonce}`, {
      ...firestore.raw(`oauthStates/${nonce}`),
      expiresAt: 1,
    });
    const expired = await callback(
      new Request(`http://localhost/api/payments/fake/callback?code=fake-code-x&state=${nonce}`),
      params({ provider: "fake" }),
    );
    expect(expired.headers.get("location")).toContain("motivo=expired");

    const bogus = await callback(
      new Request("http://localhost/api/payments/fake/callback?code=x&state=no-existe-este-state"),
      params({ provider: "fake" }),
    );
    expect(bogus.headers.get("location")).toContain("pago=error");
  });

  it("si perdió el permiso entre ir y volver, no guarda nada", async () => {
    const response = await postConnect("tiaadmin", "tia");
    const { url } = (await response.json()) as { url: string };
    firestore.seed(`${W}/members/tiaadmin`, member({ tia: "ventas" }));
    const back = await callback(new Request(url), params({ provider: "fake" }));
    expect(back.headers.get("location")).toContain("motivo=permiso");
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toBeUndefined();
  });

  it("no regresa a sitios ajenos (redirect abierto)", async () => {
    const response = await followConnect("tiaadmin", "tia", "https://malo.example.com/robar");
    expect(response.headers.get("location")).toMatch(
      /^https:\/\/stock\.runaforge\.app\/cdr\/cobro\?/,
    );
  });

  it("un proveedor que no existe da 404", async () => {
    expect((await postConnect("tiaadmin", "tia", undefined, "stripe")).status).toBe(404);
  });
});

describe("desconectar y D-P14", () => {
  beforeEach(async () => {
    await followConnect("tiaadmin", "tia");
  });

  const cut = () => {
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toMatchObject({ status: "disconnected" });
    expect(firestore.raw(`paymentSecrets/${WID}__tia`)).toBeUndefined();
    expect(firestore.raw(`${W}/paymentStatus/tia`)).toMatchObject({ onlineEnabled: false });
  };

  it("sólo su admin desconecta; el dueño no", async () => {
    expect((await postDisconnect(WID, "tia")).status).toBe(403);
    expect((await postDisconnect("tiaadmin", "tia")).status).toBe(200);
    cut();
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toMatchObject({ disconnectReason: "manual" });
  });

  it("bajarle el rol a quien la conectó la corta en el mismo cambio", async () => {
    const response = await members.PATCH(
      authedRequest("http://localhost/api/workspace/members", {
        uid: WID,
        method: "PATCH",
        body: { workspaceId: WID, memberId: "tiaadmin", access: { tia: "ventas" } },
      }),
    );
    expect(response.status).toBe(200);
    cut();
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toMatchObject({
      disconnectReason: "admin_left",
    });
  });

  it("quitarlo del equipo la corta", async () => {
    const response = await members.DELETE(
      authedRequest(`http://localhost/api/workspace/members?workspaceId=${WID}&memberId=tiaadmin`, {
        uid: WID,
        method: "DELETE",
      }),
    );
    expect(response.status).toBe(200);
    cut();
  });

  it("cambiar el acceso de otra persona no toca la cuenta", async () => {
    await members.PATCH(
      authedRequest("http://localhost/api/workspace/members", {
        uid: WID,
        method: "PATCH",
        body: { workspaceId: WID, memberId: "tiaventas", access: { tia: "admin" } },
      }),
    );
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toMatchObject({ status: "active" });
  });

  it("archivar el punto la corta", async () => {
    const response = await branchStatus(
      authedRequest(`http://localhost/api/workspace/branches/tia/status`, {
        uid: WID,
        body: { workspaceId: WID, action: "archive" },
      }),
      params({ branchId: "tia" }),
    );
    expect(response.status).toBe(200);
    cut();
    expect(firestore.raw(`${W}/paymentAccounts/tia`)).toMatchObject({
      disconnectReason: "branch_archived",
    });
  });
});
