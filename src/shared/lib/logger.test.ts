import { afterEach, describe, expect, it, vi } from "vitest";
import { logger, parseCallSite } from "./logger";

/**
 * El parser del sitio de llamada (FIX-2001) es la única pieza del logger con lógica real, y es la
 * que se rompe callada: el día que Next cambie el prefijo con el que envuelve sus módulos, la
 * salida seguiría imprimiéndose, sólo que sin decir de dónde vino. Estos casos son stacks reales
 * de los cuatro entornos donde corre la app.
 */
describe("parseCallSite", () => {
  it("resuelve el primer marco de la app en un stack del navegador y salta los del logger", () => {
    const stack = [
      "Error",
      "    at resolveCallSite (webpack-internal:///(app-pages-browser)/./src/shared/lib/logger.ts:88:15)",
      "    at Object.actionError (webpack-internal:///(app-pages-browser)/./src/shared/lib/logger.ts:231:20)",
      "    at onSubmit (webpack-internal:///(app-pages-browser)/./src/features/products/ui/ProductFormDialog.tsx:71:14)",
      "    at HTMLUnknownElement.callCallback (webpack-internal:///(app-pages-browser)/./node_modules/react-dom/cjs/react-dom.development.js:16502:18)",
    ].join("\n");

    expect(parseCallSite(stack)).toBe(
      "src/features/products/ui/ProductFormDialog.tsx:71:14 · onSubmit()",
    );
  });

  it("resuelve un marco de servidor con `async` y ruta de Turbopack", () => {
    const stack = [
      "Error",
      "    at Object.serverError ([project]/src/shared/lib/logger.ts:245:19)",
      "    at async POST ([project]/src/app/api/inventory/receive/route.ts:155:5)",
    ].join("\n");

    expect(parseCallSite(stack)).toBe("src/app/api/inventory/receive/route.ts:155:5 · POST()");
  });

  it("acepta el formato de Firefox y las rutas absolutas de Windows", () => {
    const stack = [
      "actionError@file:///F:/Develop/Personal/Projects/RunaStock/runa-stock/src/shared/lib/logger.ts:231:20",
      "handleDelete@file:///F:/Develop/Personal/Projects/RunaStock/runa-stock/src/features/products/ui/DeleteProductAction.tsx:21:9",
    ].join("\n");

    expect(parseCallSite(stack)).toBe(
      "src/features/products/ui/DeleteProductAction.tsx:21:9 · handleDelete()",
    );
  });

  it("omite el nombre cuando el marco es anónimo", () => {
    const stack = [
      "Error",
      "    at (webpack-internal:///(app-pages-browser)/./src/widgets/tickets/TicketsInbox/TicketsInbox.tsx:120:7)",
    ].join("\n");

    expect(parseCallSite(stack)).toBe("src/widgets/tickets/TicketsInbox/TicketsInbox.tsx:120:7");
  });

  it("salta las dependencias que traen su propio `src/` compilado", () => {
    const stack = [
      "Error",
      "    at ContextAPI.with (F:\\runa-forge\\node_modules\\@opentelemetry\\api\\build\\src\\api\\context.js:51:46)",
      "    at GET (F:\\runa-forge\\src\\app\\api\\pdf\\logo-proxy\\route.ts:24:5)",
    ].join("\n");

    expect(parseCallSite(stack)).toBe("src/app/api/pdf/logo-proxy/route.ts:24:5 · GET()");
  });

  it("devuelve null cuando ningún marco pertenece a la app", () => {
    const stack = [
      "Error",
      "    at Module._compile (node:internal/modules/cjs/loader:1105:14)",
      "    at listOnTimeout (node:internal/timers:557:17)",
    ].join("\n");

    expect(parseCallSite(stack)).toBeNull();
  });

  it("tolera un stack ausente", () => {
    expect(parseCallSite(undefined)).toBeNull();
  });
});

/**
 * La salida en sí. Estas pruebas corren con `NODE_ENV=test` y entorno jsdom, o sea por la misma
 * rama que ve quien programa en `npm run dev`: navegador y desarrollo.
 */
describe("salida de desarrollo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("abre un grupo con insignia, contexto y sitio de llamada, y adjunta el error crudo", () => {
    const group = vi.spyOn(console, "group").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const groupEnd = vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});

    const boom = Object.assign(new Error("Missing or insufficient permissions."), {
      code: "permission-denied",
    });
    logger.actionError("ProductFormDialog.onSubmit", boom);

    expect(group).toHaveBeenCalledTimes(1);
    const [format, badge] = group.mock.calls[0] as [string, string];
    expect(format).toContain(" Action ");
    expect(format).toContain("ProductFormDialog.onSubmit");
    expect(format).toContain("src/shared/lib/logger.test.ts");
    expect(badge).toContain("background:#f59e0b");
    expect(error).toHaveBeenCalledWith(boom);
    expect(groupEnd).toHaveBeenCalledTimes(1);
  });

  it("baja `ignored` a debug: nunca usa console.error ni el grupo expandido", () => {
    const group = vi.spyOn(console, "group").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const collapsed = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});

    logger.ignored("ThemeSync", new Error("QuotaExceededError"), "localStorage bloqueado");

    expect(collapsed).toHaveBeenCalledTimes(1);
    expect(group).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("%cmotivo", expect.any(String), "localStorage bloqueado");
  });
});
