import { describe, expect, it } from "vitest";
import { normalizeHostname } from "../model/schema";
import { isPlatformHost, rewriteForDomain } from "./rewrite";

describe("ruteo por dominio propio", () => {
  it("lo de la bodega se sirve bajo su slug", () => {
    expect(rewriteForDomain("/", "cdr")).toBe("/cdr");
    expect(rewriteForDomain("/p/papas", "cdr")).toBe("/cdr/p/papas");
    expect(rewriteForDomain("/pedido/abc", "cdr")).toBe("/cdr/pedido/abc");
    expect(rewriteForDomain("/inicio", "cdr")).toBe("/cdr/inicio");
    expect(rewriteForDomain("/login", "cdr")).toBe("/cdr/acceso");
  });

  it("lo que ya trae el slug y lo global pasa tal cual", () => {
    expect(rewriteForDomain("/cdr", "cdr")).toBeNull();
    expect(rewriteForDomain("/cdr/ventas", "cdr")).toBeNull();
    expect(rewriteForDomain("/api/sales", "cdr")).toBeNull();
    expect(rewriteForDomain("/_next/static/x.js", "cdr")).toBeNull();
    expect(rewriteForDomain("/admin", "cdr")).toBeNull();
    expect(rewriteForDomain("/legal/terminos", "cdr")).toBeNull();
    expect(rewriteForDomain("/reset-password", "cdr")).toBeNull();
    expect(rewriteForDomain("/guia/ventas", "cdr")).toBeNull();
    expect(rewriteForDomain("/favicon.ico", "cdr")).toBeNull();
    // Un slug que empieza igual que otro no se confunde.
    expect(rewriteForDomain("/cdrx", "cdr")).toBe("/cdr/cdrx");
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
});
