import { afterEach, describe, expect, it, vi } from "vitest";
import { devDomains, devHostsFor, parseDevDomains } from "./dev-domains";

describe("dominios de prueba en desarrollo", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lee host=enlace separados por coma", () => {
    const map = parseDevDomains(" demo.localhost=seed-presentacion, CDR.localhost=cdr ,roto,=x");
    expect([...map]).toEqual([
      ["demo.localhost", "seed-presentacion"],
      ["cdr.localhost", "cdr"],
    ]);
    expect(parseDevDomains(undefined).size).toBe(0);
  });

  it("en producción se ignora aunque exista", () => {
    vi.stubEnv("NEXT_PUBLIC_DEV_DOMAINS", "demo.localhost=cdr");
    vi.stubEnv("NODE_ENV", "development");
    expect(devDomains().get("demo.localhost")).toBe("cdr");
    expect(devHostsFor("cdr")).toEqual(["demo.localhost"]);
    vi.stubEnv("NODE_ENV", "production");
    expect(devDomains().size).toBe(0);
    expect(devHostsFor("cdr")).toEqual([]);
  });
});
