import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SlideToConfirm } from "./slide-to-confirm";

describe("SlideToConfirm", () => {
  it("un toque no confirma; Enter sobre la perilla sí", () => {
    const onConfirm = vi.fn();
    render(<SlideToConfirm label="Desliza para cobrar $350.00" onConfirm={onConfirm} />);
    const handle = screen.getByRole("slider", { name: "Desliza para cobrar $350.00" });
    fireEvent.click(handle);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.keyDown(handle, { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("apagado o cobrando no confirma", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<SlideToConfirm label="x" onConfirm={onConfirm} disabled />);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Enter" });
    rerender(<SlideToConfirm label="x" onConfirm={onConfirm} busy />);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Enter" });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
