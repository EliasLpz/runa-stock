// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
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
});

describe("dominios propios", () => {
  it("un dominio activo de una bodega activa lleva a su slug, también con www", async () => {
    const db = firestore as never;
    const target = { workspaceId: "charly", slug: "cdr", storeOpen: false, storePath: null };
    expect(await resolveDomainTarget(db, "cdr.com")).toEqual(target);
    expect(await resolveDomainTarget(db, "www.cdr.com")).toEqual(target);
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
});
