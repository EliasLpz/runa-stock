// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDomainCache, resolveDomainTarget } from "@/entities/domain/server";
import { FakeAdminFirestore } from "./fake-admin";

/** Fase 14 · el mapa de dominios que usa `src/proxy.ts`. */
let firestore: FakeAdminFirestore;

beforeEach(() => {
  clearDomainCache();
  firestore = new FakeAdminFirestore();
  firestore.seed("workspaces/charly", { status: "active", username: "cdr", name: "CDR" });
  firestore.seed("workspaces/hector", { status: "suspended", username: "hec", name: "Héctor" });
  firestore.seed("domains/cdr.com", { workspaceId: "charly", status: "active" });
  firestore.seed("domains/nuevo.com", { workspaceId: "charly", status: "pending" });
  firestore.seed("domains/hector.com", { workspaceId: "hector", status: "active" });
  firestore.seed("usernames/cdr", { ownerId: "charly" });
  firestore.seed("usernames/hec", { ownerId: "hector" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("dominios propios", () => {
  it("un dominio activo de una bodega activa lleva a su slug, también con www", async () => {
    const db = firestore as never;
    const target = {
      workspaceId: "charly",
      slug: "cdr",
      storeOpen: false,
      storePath: null,
      brandApp: null,
    };
    expect(await resolveDomainTarget(db, "cdr.com")).toEqual(target);
    expect(await resolveDomainTarget(db, "www.cdr.com")).toEqual(target);
  });

  it("trae la app instalable de la bodega sólo si la personalizó (1.2.0)", async () => {
    const db = firestore as never;
    const url = (file: string) =>
      `https://firebasestorage.googleapis.com/v0/b/x/o/workspaces%2Fcharly%2Fbranding%2F${file}.png?alt=media`;
    firestore.seed("workspaces/charly", {
      status: "active",
      username: "cdr",
      name: "CDR",
      themeUpdatedAt: 1234,
      theme: {
        appIcon: {
          icon192: url("a"),
          icon512: url("b"),
          maskable512: url("c"),
          apple180: url("d"),
          favicon48: url("e"),
          background: "#ffffff",
        },
      },
    });
    expect(await resolveDomainTarget(db, "cdr.com")).toMatchObject({
      brandApp: { workspaceId: "charly", icons: true, manifest: true, version: 1234 },
    });
    clearDomainCache();
    firestore.seed("workspaces/charly", {
      status: "active",
      username: "cdr",
      name: "CDR",
      theme: { appName: "CDR" },
    });
    expect(await resolveDomainTarget(db, "cdr.com")).toMatchObject({
      brandApp: { icons: false, manifest: true },
    });
  });

  it("trae si la tienda principal está abierta y su ruta en el dominio", async () => {
    const db = firestore as never;
    firestore.seed("storefronts/charly__main", { isOpen: true, domainPath: "tienda" });
    expect(await resolveDomainTarget(db, "cdr.com")).toMatchObject({
      storeOpen: true,
      storePath: "tienda",
    });
  });

  it("con las tiendas apagadas en la bodega la raíz no es tienda (D-15.4)", async () => {
    const db = firestore as never;
    firestore.seed("storefronts/charly__main", { isOpen: true, domainPath: null });
    firestore.seed("workspaces/charly", {
      status: "active",
      username: "cdr",
      name: "CDR",
      featureOverrides: { enableStorefronts: false },
    });
    expect(await resolveDomainTarget(db, "cdr.com")).toMatchObject({ storeOpen: false });
  });

  it("configurando, de bodega suspendida o desconocido: nada", async () => {
    const db = firestore as never;
    expect(await resolveDomainTarget(db, "nuevo.com")).toBeNull();
    expect(await resolveDomainTarget(db, "hector.com")).toBeNull();
    expect(await resolveDomainTarget(db, "otro.com")).toBeNull();
  });

  it("guarda el resultado un minuto", async () => {
    const db = firestore as never;
    await resolveDomainTarget(db, "cdr.com", 1_000);
    firestore.seed("domains/cdr.com", { workspaceId: "charly", status: "disabled" });
    expect(await resolveDomainTarget(db, "cdr.com", 30_000)).not.toBeNull();
    expect(await resolveDomainTarget(db, "cdr.com", 62_000)).toBeNull();
  });

  it("en desarrollo, NEXT_PUBLIC_DEV_DOMAINS simula el dominio sin alta en domains", async () => {
    const db = firestore as never;
    vi.stubEnv("NEXT_PUBLIC_DEV_DOMAINS", "demo.localhost=cdr,hec.localhost=hec");
    vi.stubEnv("NODE_ENV", "development");
    expect(await resolveDomainTarget(db, "demo.localhost")).toMatchObject({
      workspaceId: "charly",
      slug: "cdr",
    });
    // La bodega suspendida tampoco entra por aquí.
    expect(await resolveDomainTarget(db, "hec.localhost")).toBeNull();
  });

  it("en producción la variable no hace nada", async () => {
    const db = firestore as never;
    vi.stubEnv("NEXT_PUBLIC_DEV_DOMAINS", "demo.localhost=cdr");
    vi.stubEnv("NODE_ENV", "production");
    expect(await resolveDomainTarget(db, "demo.localhost")).toBeNull();
  });
});
