import { describe, expect, it } from "vitest";
import { buildUsernameCandidates } from "./build-username-candidates";

const SLUG_RULE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/; // espejo de `isValidSlug` en firestore.rules

describe("buildUsernameCandidates", () => {
  it("usa el correo y desempata con el uid en minúsculas", () => {
    const candidates = buildUsernameCandidates({
      email: "Ana.Lopez@gmail.com",
      displayName: null,
      uid: "AbCdEfGh123",
    });
    expect(candidates).toEqual([
      "ana-lopez",
      "ana-lopez-abcd",
      "ana-lopez-abcdefgh",
      "usuario-abcdefgh",
    ]);
  });

  it("todo candidato cumple la regla de slugs, aun con un correo muy largo", () => {
    const candidates = buildUsernameCandidates({
      email: `${"x".repeat(60)}@test.mx`,
      displayName: null,
      uid: "ZZzz9999yyyy",
    });
    for (const candidate of candidates) expect(candidate).toMatch(SLUG_RULE);
  });

  it("descarta slugs reservados", () => {
    const candidates = buildUsernameCandidates({
      email: "admin@x.mx",
      displayName: null,
      uid: "Q1w2e3r4",
    });
    expect(candidates).not.toContain("admin");
  });
});
