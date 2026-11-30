import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  enqueueClientError,
  flushClientErrors,
  resetClientErrorSinkForTests,
  setClientErrorUser,
} from "./client-error-sink";

/** La cola del navegador (F2-2): junta, no repite y manda con el uid de la sesión. */
describe("client-error-sink", () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));

  beforeEach(() => {
    resetClientErrorSinkForTests();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("junta los errores en un envío y descarta los repetidos", () => {
    setClientErrorUser("uid-1");
    enqueueClientError("Action", "Guardar producto", new Error("falló"), { path: "products/1" });
    enqueueClientError("Action", "Guardar producto", new Error("falló"));
    enqueueClientError("Firestore", "Leer ventas", new Error("permiso"));
    flushClientErrors();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/client-errors");
    const body = JSON.parse(String(init.body));
    expect(body.uid).toBe("uid-1");
    expect(body.errors).toHaveLength(2);
    expect(body.errors[0]).toMatchObject({
      scope: "Action",
      context: "Guardar producto",
      name: "Error",
      message: "falló",
      extra: { path: "products/1" },
    });
  });

  it("no manda nada si no hay errores", () => {
    flushClientErrors();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
