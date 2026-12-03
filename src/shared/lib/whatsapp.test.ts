import { describe, expect, it } from "vitest";
import { whatsAppHref, whatsAppNumber } from "./whatsapp";

describe("whatsAppNumber", () => {
  it("diez dígitos son de México", () => {
    expect(whatsAppNumber("55 1234 5678")).toBe("525512345678");
    expect(whatsAppNumber("(55) 1234-5678")).toBe("525512345678");
  });

  it("quita el 1 viejo de los celulares mexicanos", () => {
    expect(whatsAppNumber("+52 1 55 1234 5678")).toBe("525512345678");
    expect(whatsAppNumber("+525512345678")).toBe("525512345678");
  });

  it("respeta otros países y descarta lo que no es teléfono", () => {
    expect(whatsAppNumber("+1 415 555 0100")).toBe("14155550100");
    expect(whatsAppNumber("123")).toBeNull();
    expect(whatsAppNumber(null)).toBeNull();
    expect(whatsAppNumber(undefined)).toBeNull();
  });
});

describe("whatsAppHref", () => {
  it("con teléfono va al chat y el texto va codificado", () => {
    expect(whatsAppHref("5512345678", "Hola & adiós")).toBe(
      "https://wa.me/525512345678?text=Hola%20%26%20adi%C3%B3s",
    );
  });

  it("sin teléfono deja elegir el contacto", () => {
    expect(whatsAppHref(null, "Hola")).toBe("https://wa.me/?text=Hola");
    expect(whatsAppHref("12", "Hola")).toBe("https://wa.me/?text=Hola");
  });
});
