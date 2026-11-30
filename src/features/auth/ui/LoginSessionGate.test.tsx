import { render, waitFor } from "@testing-library/react";
import type { User } from "firebase/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionStore } from "@/entities/session";
import { LoginSessionGate } from "./LoginSessionGate";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

function signIn(workspaceIds: string[]) {
  useSessionStore.getState().setUser({ uid: "elias", email: "elias@example.com" } as User);
  useSessionStore.getState().setAccount("ready", {
    username: "elias",
    homeSlug: "elias",
    workspaceIds,
  });
}

const store = { workspaceId: "w-muestra", slug: "seed-presentacion", name: "Bodega Muestra" };

describe("login de la tienda con una sesión ya abierta", () => {
  beforeEach(() => {
    replace.mockClear();
    useSessionStore.getState().setUser(null);
  });

  it("quien no es de esa bodega (super admin incluido) se queda en su login, sin redirigir (1.0.2)", () => {
    signIn(["elias"]);
    const { getAllByText, getByRole, getByText, queryByText } = render(
      <LoginSessionGate target={store}>formulario</LoginSessionGate>,
    );
    expect(replace).not.toHaveBeenCalled();
    expect(queryByText("formulario")).toBeNull();
    expect(getAllByText("elias@example.com").length).toBeGreaterThan(0);
    expect(getByText("Cerrar sesión y entrar con otra cuenta")).toBeInTheDocument();
    // El aviso de que se cierra la sesión actual siempre está a la vista.
    expect(getByRole("alert")).toHaveTextContent("se cierra la sesión de elias@example.com");
    expect(getByText("Ir a mi bodega").closest("a")).toHaveAttribute("href", "/elias/inicio");
  });

  it("en el login general con sesión abierta va a su bodega", async () => {
    signIn(["elias"]);
    render(<LoginSessionGate>formulario</LoginSessionGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/elias/inicio"));
  });

  it("un miembro de la bodega de la tienda entra directo a ella", async () => {
    signIn(["elias", "w-muestra"]);
    render(<LoginSessionGate target={store}>formulario</LoginSessionGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/seed-presentacion/inicio"));
  });

  it("dueño de otra bodega que es miembro de un punto de ésta: entra a ésta, no a la suya", async () => {
    // Héctor tiene su bodega y ayuda a Charly en un punto: desde la tienda de CDR entra a CDR.
    useSessionStore.getState().setUser({ uid: "hector", email: "hector@example.com" } as User);
    useSessionStore.getState().setAccount("ready", {
      username: "hector",
      homeSlug: "hector",
      workspaceIds: ["hector", "w-cdr"],
    });
    render(
      <LoginSessionGate target={{ workspaceId: "w-cdr", slug: "cdr", name: "CDR" }}>
        formulario
      </LoginSessionGate>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/cdr/inicio"));
    expect(replace).not.toHaveBeenCalledWith("/hector/inicio");
  });

  it("sin sesión muestra el formulario", () => {
    useSessionStore.getState().setUser(null);
    const { getByText } = render(<LoginSessionGate target={store}>formulario</LoginSessionGate>);
    expect(getByText("formulario")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
