import { describe, expect, it } from "vitest";
import { buildErrorEvent, formatErrorMessage, REPORTED_ERROR_EVENT_TYPE } from "./error-event";

/**
 * El formato que lee Error Reporting (F2-1). Si cambia, los errores siguen llegando a Cloud Logging
 * pero dejan de agruparse, y nadie se entera: por eso se fija aquí campo por campo.
 */
describe("buildErrorEvent", () => {
  it("un error con stack sale como stack de JavaScript con el contexto en la primera línea", () => {
    const error = new Error("Missing or insufficient permissions.");
    error.stack = [
      "Error: Missing or insufficient permissions.",
      "    at POST (/workspace/.next/server/app/api/x/route.js:1:200)",
      "    at async handler (/workspace/node_modules/next/dist/server.js:5:10)",
    ].join("\n");

    const event = buildErrorEvent({
      service: "server",
      scope: "Server",
      context: "POST /api/x",
      error,
      extra: { workspaceId: "charly", ignorado: undefined },
      workspaceId: "charly",
      version: "1.0.4",
    });

    expect(event).toMatchObject({
      severity: "ERROR",
      "@type": REPORTED_ERROR_EVENT_TYPE,
      serviceContext: { service: "runa-stock-server", version: "1.0.4" },
      "logging.googleapis.com/labels": { scope: "Server", workspaceId: "charly" },
      detalle: { workspaceId: "charly" },
    });
    const message = event.message as string;
    expect(message.split("\n")[0]).toBe(
      "Error: [RunaStock:Server] POST /api/x: Missing or insufficient permissions.",
    );
    expect(message).toContain("    at POST (");
    // Con stack no hace falta `reportLocation`.
    expect((event.context as Record<string, unknown>).reportLocation).toBeUndefined();
    expect(event.detalle).not.toHaveProperty("ignorado");
  });

  it("sin stack usa reportLocation con el contexto como función", () => {
    const event = buildErrorEvent({
      service: "web",
      scope: "Action",
      context: "Guardar producto",
      error: "algo raro",
      httpRequest: { method: "GET", url: "/charly/catalogo", userAgent: "" },
      user: "uid-1",
    });
    expect(event.serviceContext).toMatchObject({ service: "runa-stock-web" });
    expect(event.context).toEqual({
      httpRequest: { method: "GET", url: "/charly/catalogo" },
      user: "uid-1",
      reportLocation: {
        filePath: "runa-stock/Action",
        lineNumber: 0,
        functionName: "Guardar producto",
      },
    });
  });

  it("un `extra` no puede pisar los campos del formato", () => {
    const event = buildErrorEvent({
      service: "server",
      scope: "App",
      context: "x",
      error: new Error("y"),
      extra: { message: "otro", severity: "INFO" },
    });
    expect(event.severity).toBe("ERROR");
    expect(event.message).toContain("[RunaStock:App] x: y");
    expect(event.detalle).toEqual({ message: "otro", severity: "INFO" });
  });

  it("reconoce los marcos de Firefox y recorta mensajes enormes", () => {
    const message = formatErrorMessage("App", "ctx", {
      name: "TypeError",
      message: "x".repeat(20_000),
      stack: "onClick@https://stock.runaforge.app/_next/static/chunks/a.js:1:2",
    });
    expect(message.length).toBeLessThanOrEqual(8_001);
    expect(message.startsWith("TypeError: [RunaStock:App] ctx: ")).toBe(true);
  });
});
