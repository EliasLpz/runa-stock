import { describe, expect, it } from "vitest";
import { normalizeHostname } from "../model/schema";
import {
  brandAssetPath,
  isPagePath,
  isPlatformHost,
  isPublicSlugPage,
  platformSlugFromPath,
  rewriteForDomain,
  type DomainRoute,
} from "./rewrite";

const OPEN: DomainRoute = { slug: "cdr", storeOpen: true, storePath: null };
const CLOSED: DomainRoute = { slug: "cdr", storeOpen: false, storePath: null };
const WITH_PATH: DomainRoute = { slug: "cdr", storeOpen: true, storePath: "tienda" };

describe("ruteo por dominio propio", () => {
  it("lo de la bodega se sirve bajo su slug", () => {
    expect(rewriteForDomain("/", OPEN)).toBe("/cdr");
    expect(rewriteForDomain("/p/papas", OPEN)).toBe("/cdr/p/papas");
    expect(rewriteForDomain("/pedido/abc", OPEN)).toBe("/cdr/pedido/abc");
    expect(rewriteForDomain("/inicio", OPEN)).toBe("/cdr/inicio");
    expect(rewriteForDomain("/login", OPEN)).toBe("/cdr/acceso");
  });

  it("el catálogo para Meta y Google se sirve en el dominio (Fase 23), los demás archivos no", () => {
    expect(rewriteForDomain("/catalogo.xml", OPEN)).toBe("/cdr/catalogo.xml");
    expect(rewriteForDomain("/catalogo.xml", WITH_PATH)).toBe("/cdr/catalogo.xml");
    expect(rewriteForDomain("/p/norte/catalogo.xml", CLOSED)).toBe("/cdr/p/norte/catalogo.xml");
    expect(rewriteForDomain("/otro.xml", OPEN)).toBeNull();
    expect(rewriteForDomain("/tienda/catalogo.xml", OPEN)).toBeNull();
  });

  it("con la tienda cerrada la raíz es el login", () => {
    expect(rewriteForDomain("/", CLOSED)).toBe("/cdr/acceso");
    expect(rewriteForDomain("/login", CLOSED)).toBe("/cdr/acceso");
    expect(rewriteForDomain("/p/norte", CLOSED)).toBe("/cdr/p/norte");
    expect(rewriteForDomain("/pedido/abc", CLOSED)).toBe("/cdr/pedido/abc");
  });

  it("con ruta propia la tienda vive ahí y la raíz es el login", () => {
    expect(rewriteForDomain("/", WITH_PATH)).toBe("/cdr/acceso");
    expect(rewriteForDomain("/tienda", WITH_PATH)).toBe("/cdr");
    expect(rewriteForDomain("/tienda/", WITH_PATH)).toBe("/cdr");
    expect(rewriteForDomain("/p/norte", WITH_PATH)).toBe("/cdr/p/norte");
    expect(rewriteForDomain("/login", WITH_PATH)).toBe("/cdr/acceso");
    // Cerrada, la ruta sigue enseñando la tienda (con su aviso de cerrada).
    expect(rewriteForDomain("/tienda", { ...WITH_PATH, storeOpen: false })).toBe("/cdr");
    // Sin ruta propia, `/tienda` es la de la configuración del panel, como siempre.
    expect(rewriteForDomain("/tienda", OPEN)).toBe("/cdr/tienda");
  });

  it("lo que ya trae el slug y lo global pasa tal cual", () => {
    expect(rewriteForDomain("/cdr", OPEN)).toBeNull();
    expect(rewriteForDomain("/cdr/ventas", OPEN)).toBeNull();
    expect(rewriteForDomain("/api/sales", OPEN)).toBeNull();
    expect(rewriteForDomain("/_next/static/x.js", OPEN)).toBeNull();
    expect(rewriteForDomain("/admin", OPEN)).toBeNull();
    expect(rewriteForDomain("/legal/terminos", OPEN)).toBeNull();
    expect(rewriteForDomain("/reset-password", OPEN)).toBeNull();
    expect(rewriteForDomain("/guia/ventas", OPEN)).toBeNull();
    expect(rewriteForDomain("/favicon.ico", OPEN)).toBeNull();
    // Un slug que empieza igual que otro no se confunde.
    expect(rewriteForDomain("/cdrx", OPEN)).toBe("/cdr/cdrx");
  });

  it("los hosts de la plataforma no se buscan", () => {
    expect(isPlatformHost("localhost", undefined)).toBe(true);
    expect(isPlatformHost("runa-stock--runa-stock.us-central1.hosted.app", undefined)).toBe(true);
    expect(isPlatformHost("runastock.app", "https://runastock.app")).toBe(true);
    expect(isPlatformHost("cdr.com", "https://runastock.app")).toBe(false);
  });

  it("el dominio de producción es de la plataforma aunque falte NEXT_PUBLIC_APP_URL (hotfix 1.0.1)", () => {
    expect(isPlatformHost("stock.runaforge.app", undefined)).toBe(true);
    expect(isPlatformHost("stock.runaforge.app", "https://otro.app")).toBe(true);
    expect(isPlatformHost("tienda.runaforge.app", undefined)).toBe(false);
  });

  it("normaliza el hostname", () => {
    expect(normalizeHostname("https://CDR.com:443/login")).toBe("cdr.com");
    expect(normalizeHostname("www.cdr.com.")).toBe("www.cdr.com");
    expect(normalizeHostname("localhost")).toBeNull();
    expect(normalizeHostname("cdr .com")).toBeNull();
  });

  it("en un dominio propio, el manifiesto y los íconos son los de la bodega si los personalizó (1.2.0)", () => {
    const app = { workspaceId: "charly", icons: true, manifest: true, version: 1 };
    expect(brandAssetPath("/manifest.webmanifest", app)).toBe("/api/brand/charly/manifest");
    expect(brandAssetPath("/favicon.ico", app)).toBe("/api/brand/charly/favicon");
    expect(brandAssetPath("/icon.png", app)).toBe("/api/brand/charly/icon-192");
    expect(brandAssetPath("/apple-icon.png", app)).toBe("/api/brand/charly/apple");
    expect(brandAssetPath("/login", app)).toBeNull();
    expect(brandAssetPath("/icons/icon-192.png", app)).toBeNull();
    // Sólo nombre propio: el manifiesto es suyo, los íconos se quedan los de Runa Stock.
    const nameOnly = { ...app, icons: false };
    expect(brandAssetPath("/manifest.webmanifest", nameOnly)).toBe("/api/brand/charly/manifest");
    expect(brandAssetPath("/favicon.ico", nameOnly)).toBeNull();
    // Sin personalizar: todo como Runa Stock.
    expect(brandAssetPath("/manifest.webmanifest", null)).toBeNull();
  });

  it("páginas y enlaces de bodega para la vista previa (1.2.1)", () => {
    expect(isPagePath("/")).toBe(true);
    expect(isPagePath("/login")).toBe(true);
    expect(isPagePath("/favicon.ico")).toBe(false);
    expect(isPagePath("/legal/terminos")).toBe(false);
    expect(platformSlugFromPath("/cdr")).toBe("cdr");
    expect(platformSlugFromPath("/cdr/p/norte")).toBe("cdr");
    expect(platformSlugFromPath("/")).toBeNull();
    expect(platformSlugFromPath("/login")).toBeNull();
    expect(platformSlugFromPath("/guia/ventas")).toBeNull();
    expect(platformSlugFromPath("/manifest.webmanifest")).toBeNull();
    expect(isPublicSlugPage("/cdr")).toBe(true);
    expect(isPublicSlugPage("/cdr/pedido/abc")).toBe(true);
    expect(isPublicSlugPage("/cdr/doc/abc")).toBe(true);
    expect(isPublicSlugPage("/cdr/inicio")).toBe(false);
    expect(isPublicSlugPage("/login")).toBe(false);
  });
});
