// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * F2-2 · `POST /api/client-errors`: pública, sin Firestore. Lo que se prueba es que sólo deja
 * pasar lo que cabe en el esquema y que el log sale con el formato de Error Reporting.
 */

const { POST } = await import("@/app/api/client-errors/route");

let ipCounter = 0;
function request(body: unknown, ip = `10.0.0.${++ipCounter}`) {
  return new Request("http://localhost/api/client-errors", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const valid = (errors = 1) => ({
  version: "1.0.4",
  uid: "uid-1",
  errors: Array.from({ length: errors }, (_, index) => ({
    scope: "Action",
    context: `Guardar producto ${index}`,
    name: "Error",
    message: "falló",
    stack: "Error: falló\n    at onSubmit (https://stock.runaforge.app/_next/a.js:1:2)",
    page: "/charly/catalogo",
  })),
});

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

describe("POST /api/client-errors", () => {
  it("acepta un reporte válido y escribe una línea de Error Reporting por error", async () => {
    const response = await POST(request(valid(2)));
    expect(response.status).toBe(204);
    expect(consoleError).toHaveBeenCalledTimes(2);
    const event = JSON.parse(String(consoleError.mock.calls[0]?.[0]));
    expect(event).toMatchObject({
      severity: "ERROR",
      "@type": "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent",
      serviceContext: { service: "runa-stock-web", version: "1.0.4" },
      context: { user: "uid-1", httpRequest: { url: "/charly/catalogo" } },
    });
    expect(event.message).toContain("[RunaStock:Action] Guardar producto 0: falló");
  });

  it("rechaza JSON roto, campos de más largos o ámbitos inventados sin escribir nada", async () => {
    expect((await POST(request("{no"))).status).toBe(400);
    const tooLong = valid();
    tooLong.errors[0]!.message = "x".repeat(3_000);
    expect((await POST(request(tooLong))).status).toBe(400);
    const badScope = valid();
    (badScope.errors[0] as Record<string, unknown>).scope = "Hack";
    expect((await POST(request(badScope))).status).toBe(400);
    expect((await POST(request(valid(11)))).status).toBe(400);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("rechaza cuerpos de más de 16 KB", async () => {
    const response = await POST(request({ ...valid(), relleno: "x".repeat(20_000) }));
    expect(response.status).toBe(413);
  });

  it("frena a una misma IP pasado el tope por minuto", async () => {
    const ip = "10.9.9.9";
    expect((await POST(request(valid(10), ip))).status).toBe(204);
    expect((await POST(request(valid(10), ip))).status).toBe(204);
    expect((await POST(request(valid(1), ip))).status).toBe(429);
  });
});
