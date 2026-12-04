// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAdminFirestore } from "./fake-admin";

/** Fase 23 · archivo de catálogo para Meta y Google, sólo en el dominio propio de la bodega. */
const state = vi.hoisted(() => ({ firestore: null as unknown }));

vi.mock("@/shared/api/firebase-admin", () => ({
  getAdminFirestore: () => state.firestore,
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

const { GET: mainFeed } = await import("@/app/[slug]/catalogo.xml/route");
const { GET: branchFeed } = await import("@/app/[slug]/p/[branchSlug]/catalogo.xml/route");
const { clearDomainCache } = await import("@/entities/domain/server");

const WID = "charly";
const firestore = () => state.firestore as FakeAdminFirestore;
const NOW = Date.now();

function get(url: string) {
  const { host } = new URL(url);
  return new Request(url, { headers: { host, "x-forwarded-proto": "https" } });
}

const main = (url: string) => mainFeed(get(url), { params: Promise.resolve({ slug: "cdr" }) });

function listing(productId: string, extra: Record<string, unknown> = {}) {
  return {
    storefrontId: `${WID}__main`,
    workspaceId: WID,
    locationId: "main",
    productId,
    condition: "good",
    name: productId === "cargador" ? "Cargador 20W" : "Funda",
    category: "Accesorios",
    image: "https://img.test/x.jpg",
    qty: 2,
    detailQty: 0,
    conditionQty: { good: 2 },
    priceCents: 19_900,
    publicPriceCents: null,
    published: true,
    updatedAt: NOW,
    ...extra,
  };
}

beforeEach(() => {
  clearDomainCache();
  const db = new FakeAdminFirestore();
  state.firestore = db;
  db.seed(`workspaces/${WID}`, { status: "active", username: "cdr", name: "CDR Store" });
  db.seed("usernames/cdr", { ownerId: WID });
  db.seed("domains/stock.cdr-store.mx", { workspaceId: WID, status: "active" });
  db.seed("workspaces/otra", { status: "active", username: "otra", name: "Otra" });
  db.seed("domains/otra.mx", { workspaceId: "otra", status: "active" });
  db.seed(`storefronts/${WID}__main`, {
    workspaceId: WID,
    workspaceSlug: "cdr",
    locationId: "main",
    branchSlug: null,
    title: "CDR Store",
    isOpen: true,
    domainPath: "tienda",
    whatsapp: null,
    message: null,
    publishMode: "all",
    conditions: ["good", "detail"],
    items: {},
    listingsBuiltAt: NOW,
    listingsVersion: 3,
  });
  db.seed(`publicListings/${WID}__main__cargador__good`, listing("cargador"));
  db.seed(`publicListings/${WID}__main__funda__good`, listing("funda", { priceCents: null }));
  db.seed(`workspaces/${WID}/products/cargador`, {
    name: "Cargador 20W",
    brand: "Steren",
    model: "CEL-520",
    barcodes: ["4006381333931"],
    updatedAt: 1,
  });
});

describe("Fase 23 · catálogo para Meta y Google", () => {
  it("en el dominio propio sale el XML con la tienda y sus productos con precio", async () => {
    const response = await main("https://stock.cdr-store.mx/catalogo.xml");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/xml");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=900");
    const xml = await response.text();
    expect(xml).toContain("<g:id>cargador-good</g:id>");
    expect(xml).toContain(
      "<g:link>https://stock.cdr-store.mx/tienda?producto=cargador__good</g:link>",
    );
    expect(xml).toContain("<g:brand>Steren</g:brand>");
    expect(xml).toContain("<g:gtin>4006381333931</g:gtin>");
    expect(xml).not.toContain("funda-good");
  });

  it("en la plataforma o en el dominio de otra bodega no se publica", async () => {
    const platform = await main("https://stock.runaforge.app/cdr/catalogo.xml");
    expect(platform.status).toBe(404);
    expect(await platform.text()).toContain("dominio propio");
    expect((await main("https://otra.mx/catalogo.xml")).status).toBe(404);
  });

  it("tienda cerrada: archivo válido sin productos", async () => {
    firestore().seed(`storefronts/${WID}__main`, {
      ...firestore().raw(`storefronts/${WID}__main`),
      isOpen: false,
    });
    const xml = await (await main("https://stock.cdr-store.mx/catalogo.xml")).text();
    expect(xml).toContain("<channel>");
    expect(xml).not.toContain("<item>");
  });

  it("un punto sin tienda da 404", async () => {
    const response = await branchFeed(get("https://stock.cdr-store.mx/p/norte/catalogo.xml"), {
      params: Promise.resolve({ slug: "cdr", branchSlug: "norte" }),
    });
    expect(response.status).toBe(404);
  });
});
