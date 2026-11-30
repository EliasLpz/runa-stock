import { render, waitFor } from "@testing-library/react";
import type { User } from "firebase/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionStore } from "@/entities/session";
import { LoginSessionGate } from "./LoginSessionGate";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

function signIn(workspaceIds: string[]) {
  useSessionStore.getState().setUser({ uid: "elias" } as User);
  useSessionStore.getState().setAccount("ready", {
    username: "elias",
    homeSlug: "elias",
    workspaceIds,
  });
}

const store = { workspaceId: "w-muestra", slug: "seed-presentacion" };

describe("login de la tienda con una sesión ya abierta (hotfix 1.0.1)", () => {
  beforeEach(() => {
    replace.mockClear();
    useSessionStore.getState().setUser(null);
  });

  it("quien no es de esa bodega (super admin incluido) va a la suya, no a la de la tienda", async () => {
    signIn(["elias"]);
    render(<LoginSessionGate target={store}>formulario</LoginSessionGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/elias/inicio"));
    expect(replace).not.toHaveBeenCalledWith("/seed-presentacion/inicio");
  });

  it("un miembro de la bodega de la tienda entra directo a ella", async () => {
    signIn(["elias", "w-muestra"]);
    render(<LoginSessionGate target={store}>formulario</LoginSessionGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/seed-presentacion/inicio"));
  });

  it("sin sesión muestra el formulario", () => {
    useSessionStore.getState().setUser(null);
    const { getByText } = render(<LoginSessionGate target={store}>formulario</LoginSessionGate>);
    expect(getByText("formulario")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
