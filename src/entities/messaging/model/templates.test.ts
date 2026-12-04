import { describe, expect, it } from "vitest";
import { canEditMessages } from "./access";
import { messageSettingsToDoc, parseMessageSettings } from "./schema";
import {
  DEFAULT_MESSAGES,
  MESSAGE_KINDS,
  MESSAGE_VARIABLES,
  renderMessage,
  sampleValues,
} from "./templates";

describe("renderMessage", () => {
  it("pone los valores y deja las variables que no existen", () => {
    expect(renderMessage("Hola {nombre}, {precio}", { nombre: "Lupita" })).toBe(
      "Hola Lupita, {precio}",
    );
    expect(renderMessage("Hola {NOMBRE}", { nombre: "Lupita" })).toBe("Hola Lupita");
  });

  it("quita el renglón que quedó vacío y limpia espacios", () => {
    const text = renderMessage("Nota {folio}\n{pagos}\nTotal {total}", {
      folio: "V-1",
      pagos: "",
      total: "$10.00",
    });
    expect(text).toBe("Nota V-1\nTotal $10.00");
    expect(
      renderMessage("Hola {nombre}, sobre tu pedido {folio}", { nombre: null, folio: "T-1" }),
    ).toBe("Hola, sobre tu pedido T-1");
    // Todas sus variables vacías: el renglón no se manda.
    expect(renderMessage("A\nDescárgala: {enlace}\nB", { enlace: "" })).toBe("A\nB");
  });

  it("junta renglones en blanco y quita los de las orillas", () => {
    expect(renderMessage("\n\nA\n\n\n{x}\n\nB\n\n", { x: "" })).toBe("A\n\nB");
  });

  it("cada texto de siempre usa sólo sus variables", () => {
    for (const kind of MESSAGE_KINDS) {
      const text = renderMessage(DEFAULT_MESSAGES[kind], sampleValues(kind));
      expect(text, kind).not.toMatch(/\{[a-z]+\}/);
      expect(MESSAGE_VARIABLES[kind].length).toBeGreaterThan(0);
    }
  });
});

describe("messageSettings", () => {
  it("normaliza al guardar y lee sólo textos", () => {
    expect(messageSettingsToDoc({ sale: " hola ", quotation: "" })).toMatchObject({
      sale: "hola",
      quotation: null,
      ticket: null,
    });
    expect(
      parseMessageSettings("main", { sale: "hola", ticket: 3, quotation: "  " })?.messages,
    ).toEqual({
      sale: "hola",
    });
    expect(parseMessageSettings("main", undefined)).toBeNull();
  });

  it("los edita el admin de la ubicación; el dueño no en un punto", () => {
    expect(canEditMessages({ locationId: "main", isOwner: true, role: "admin" })).toBe(true);
    expect(canEditMessages({ locationId: "tia", isOwner: true, role: "admin" })).toBe(false);
    expect(canEditMessages({ locationId: "tia", isOwner: false, role: "admin" })).toBe(true);
    expect(canEditMessages({ locationId: "main", isOwner: false, role: "ventas" })).toBe(false);
  });
});
