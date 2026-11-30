import { describe, expect, it } from "vitest";
import { addPushToken, MAX_PUSH_TOKENS, pickRecipients } from "./recipients";

const member = (uid: string, access: Record<string, string>, extra = {}) => ({
  uid,
  status: "active",
  access,
  workspaceStatus: "active",
  suspendedLocations: [],
  ...extra,
});

describe("pickRecipients", () => {
  const members = [
    member("ventas-main", { main: "ventas" }),
    member("ops-main", { main: "operaciones" }),
    member("ops-norte", { norte: "operaciones" }),
    member("admin-norte", { norte: "admin", main: "ventas" }),
    member("suspendido", { norte: "admin" }, { suspendedLocations: ["norte"] }),
    member("bodega-suspendida", { norte: "admin" }, { workspaceStatus: "suspended" }),
  ];

  it("avisa a los roles de la ubicación y al dueño, sin el que hizo la acción", () => {
    expect(
      pickRecipients({
        ownerUid: "dueno",
        members,
        targets: [{ locationId: "norte", roles: ["admin", "operaciones"] }],
        actorUid: "admin-norte",
      }).sort(),
    ).toEqual(["dueno", "ops-norte"]);
  });

  it("sin rol admin en los destinos, el dueño no entra; los extras sí", () => {
    expect(
      pickRecipients({
        ownerUid: "dueno",
        members,
        targets: [{ locationId: "main", roles: ["ventas"] }],
        extraUids: ["quien-pidio"],
      }).sort(),
    ).toEqual(["admin-norte", "quien-pidio", "ventas-main"]);
  });
});

describe("addPushToken", () => {
  it("no repite, pone el nuevo al final y recorta los viejos", () => {
    expect(addPushToken(["a", "b"], "a")).toEqual(["b", "a"]);
    expect(addPushToken(undefined, "a")).toEqual(["a"]);
    const many = Array.from({ length: MAX_PUSH_TOKENS }, (_, index) => `t${index}`);
    const next = addPushToken(many, "nuevo");
    expect(next).toHaveLength(MAX_PUSH_TOKENS);
    expect(next.at(-1)).toBe("nuevo");
    expect(next[0]).toBe("t1");
  });
});
