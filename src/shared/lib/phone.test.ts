import { describe, expect, it } from "vitest";
import { COUNTRY_DIAL_CODES } from "./country-dial-codes";
import { composePhoneNumber, splitPhoneNumber } from "./phone";

/** Copia deliberada de `ticketPhoneRegex` (`entities/ticket`): `shared` no importa hacia arriba,
 * y esa misma regla ya vive duplicada en `firestore.rules` por el mismo motivo. */
const E164_REGEX = /^\+?[0-9]{10,15}$/;

/**
 * FIX-1923. Separar la LADA es un cambio de captura, no de modelo: lo que se guarda tiene que
 * seguir siendo la misma cadena E.164 que valida `firestore.rules`. Estas pruebas fijan las dos
 * mitades de esa promesa (partir y volver a juntar) y las dos trampas que tiene debajo — el
 * prefijo compartido y el número heredado sin `+`.
 */
describe("splitPhoneNumber", () => {
  it("separa la LADA de un número guardado", () => {
    expect(splitPhoneNumber("+525512345678")).toEqual({ iso: "MX", nationalNumber: "5512345678" });
  });

  it("elige la LADA más larga que encaja", () => {
    // +1 (EE. UU.) y +1876 (Jamaica) son los dos prefijos válidos de este número; gana el largo.
    expect(splitPhoneNumber("+18761234567")).toEqual({ iso: "JM", nationalNumber: "1234567" });
  });

  it("resuelve los prefijos compartidos con el país declarado, no con el orden de la lista", () => {
    // Alfabéticamente Canadá va antes que Estados Unidos, y Kazajistán antes que Rusia.
    expect(splitPhoneNumber("+15551234567").iso).toBe("US");
    expect(splitPhoneNumber("+79161234567").iso).toBe("RU");
  });

  it("ignora espacios, guiones y paréntesis del pegado", () => {
    expect(splitPhoneNumber("+52 (55) 1234-5678")).toEqual({
      iso: "MX",
      nationalNumber: "5512345678",
    });
  });

  it("NO adivina el país de un número heredado sin `+`", () => {
    // "5512345678" empieza por 55, que es Brasil. Adivinar aquí le cambiaría el país —y al primer
    // cambio, el número— a una bodega que sólo abrió su formulario de ajustes.
    expect(splitPhoneNumber("5512345678")).toEqual({ iso: "MX", nationalNumber: "5512345678" });
  });

  it("un valor vacío deja el país por defecto y el número vacío", () => {
    expect(splitPhoneNumber("")).toEqual({ iso: "MX", nationalNumber: "" });
  });

  it("una LADA suelta no se traga el número", () => {
    expect(splitPhoneNumber("+52")).toEqual({ iso: "MX", nationalNumber: "52" });
  });
});

describe("composePhoneNumber", () => {
  it("devuelve la misma cadena E.164 que se guardaba antes", () => {
    expect(composePhoneNumber("MX", "5512345678")).toBe("+525512345678");
    expect(composePhoneNumber("US", "5551234567")).toBe("+15551234567");
  });

  it("limpia lo que el usuario teclee de más", () => {
    expect(composePhoneNumber("MX", " 55 1234 5678 ")).toBe("+525512345678");
  });

  it("un número vacío deja el campo vacío, nunca una LADA huérfana", () => {
    expect(composePhoneNumber("MX", "")).toBe("");
    expect(composePhoneNumber("MX", "   ")).toBe("");
  });

  it("ida y vuelta sobre lo que valida `firestore.rules`", () => {
    const stored = "+525512345678";
    const { iso, nationalNumber } = splitPhoneNumber(stored);
    const recomposed = composePhoneNumber(iso, nationalNumber);
    expect(recomposed).toBe(stored);
    expect(E164_REGEX.test(recomposed)).toBe(true);
  });
});

describe("catálogo de LADAs", () => {
  it("no repite países ni deja prefijos vacíos", () => {
    const isos = COUNTRY_DIAL_CODES.map((country) => country.iso);
    expect(new Set(isos).size).toBe(isos.length);
    expect(COUNTRY_DIAL_CODES.every((country) => /^[0-9]{1,4}$/.test(country.dial))).toBe(true);
  });

  it("los prefijos compartidos que resuelve `PRIMARY_ISO_BY_DIAL` siguen existiendo", () => {
    // Si algún día se quita "US" o "RU" de la lista, el override apuntaría a un país inexistente
    // y el selector se quedaría sin valor seleccionado sin decir nada.
    for (const iso of ["US", "RU"]) {
      expect(COUNTRY_DIAL_CODES.some((country) => country.iso === iso)).toBe(true);
    }
  });
});
