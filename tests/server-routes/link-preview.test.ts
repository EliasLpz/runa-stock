// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAdminFirestore } from "./fake-admin";

/** 1.2.1 · el proxy responde la vista previa de la bodega a WhatsApp y compañía. */
const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
}));

const { proxy } = await import("@/proxy");
const { clearDomainCache } = await import("@/entities/domain/server");
const { clearBrandMetaCache } = await import("@/entities/workspace/server");

const firestore = () => state.firestore as FakeAdminFirestore;
const WHATSAPP = "WhatsApp/2.23.20.0 A";
const CHROME = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

function request(url: string, userAgent: string) {
  const { host } = new URL(url);
  return new NextRequest(url, { headers: { "user-agent": userAgent, host } });
}

beforeEach(() => {
  clearDomainCache();
  clearBrandMetaCache();
  const firestore = new FakeAdminFirestore();
  state.firestore = firestore;
  firestore.seed("workspaces/charly", {
    status: "active",
    username: "cdr",
    name: "Carlos Violante",
  });
  firestore.seed("usernames/cdr", { ownerId: "charly" });
  firestore.seed("domains/stock.cdr-store.mx", { workspaceId: "charly", status: "active" });
});

describe("vista previa en el proxy", () => {
  it("en el dominio propio, WhatsApp recibe el HTML con la marca en el <head>", async () => {
    const response = await proxy(request("https://stock.cdr-store.mx/", WHATSAPP));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    const html = await response.text();
    expect(html.slice(0, html.indexOf("</head>"))).toContain("<title>Carlos Violante</title>");
    expect(html).toContain('content="https://stock.cdr-store.mx/"');
    expect(html).toContain(
      '<meta property="og:description" content="Sitio oficial de Carlos Violante.">',
    );
  });

  it("con descripción propia en Marca, la vista previa la usa (1.2.3)", async () => {
    firestore().seed("workspaces/charly", {
      status: "active",
      username: "cdr",
      name: "Carlos Violante",
      theme: { shareDescription: "Celulares, accesorios y reparaciones." },
    });
    const html = await (await proxy(request("https://stock.cdr-store.mx/", WHATSAPP))).text();
    expect(html).toContain("Celulares, accesorios y reparaciones.");
  });

  it("un navegador en el dominio sigue con la reescritura de siempre, con la marca de <head>", async () => {
    const response = await proxy(request("https://stock.cdr-store.mx/", CHROME));
    expect(response.headers.get("x-middleware-rewrite")).toContain("/cdr/acceso");
    expect(response.headers.get("x-middleware-request-user-agent")).toBe(
      `${CHROME} RunaStockHeadMetadata`,
    );
    expect(response.headers.get("x-runa-agent")).toBe(CHROME.slice(0, 120));
  });

  it("la marca va en las páginas públicas de la bodega, no en el panel ni la landing (1.2.2)", async () => {
    const marked = (response: Response) =>
      (response.headers.get("x-middleware-request-user-agent") ?? "").includes(
        "RunaStockHeadMetadata",
      );
    expect(marked(await proxy(request("https://stock.runaforge.app/cdr", CHROME)))).toBe(true);
    expect(marked(await proxy(request("https://stock.runaforge.app/cdr/acceso", CHROME)))).toBe(
      true,
    );
    expect(marked(await proxy(request("https://stock.runaforge.app/cdr/p/norte", CHROME)))).toBe(
      true,
    );
    expect(marked(await proxy(request("https://stock.runaforge.app/cdr/inicio", CHROME)))).toBe(
      false,
    );
    expect(marked(await proxy(request("https://stock.runaforge.app/", CHROME)))).toBe(false);
    expect(marked(await proxy(request("https://stock.runaforge.app/login", CHROME)))).toBe(false);
    // Sin agente (como puede llegar en App Hosting) también.
    expect(marked(await proxy(request("https://stock.cdr-store.mx/login", "")))).toBe(true);
  });

  it("en la plataforma, /{enlace} también; la landing y /login no", async () => {
    const store = await proxy(request("https://stock.runaforge.app/cdr", WHATSAPP));
    expect(await store.text()).toContain("<title>Carlos Violante</title>");
    const landing = await proxy(request("https://stock.runaforge.app/", WHATSAPP));
    expect(landing.headers.get("x-middleware-next")).toBe("1");
    const unknown = await proxy(request("https://stock.runaforge.app/nadie", WHATSAPP));
    expect(unknown.headers.get("x-middleware-next")).toBe("1");
  });

  it("los íconos del dominio no se tocan aunque los pida un lector", async () => {
    const response = await proxy(request("https://stock.cdr-store.mx/favicon.ico", WHATSAPP));
    expect(response.headers.get("content-type") ?? "").not.toContain("text/html");
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
