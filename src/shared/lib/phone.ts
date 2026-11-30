import { COUNTRY_DIAL_CODES, DEFAULT_COUNTRY_ISO, findCountryByIso } from "./country-dial-codes";

/**
 * Cuando dos países comparten prefijo, cuál se enseña al abrir un número ya guardado (FIX-1923).
 *
 * `+1` es de Estados Unidos y Canadá, y `+7` de Rusia y Kazajistán: el prefijo no alcanza para
 * saber cuál es. Se elige el de mayor población de clientes y se documenta, en vez de dejar que
 * decida el orden alfabético de la lista — que hoy diría «Canadá» para cualquier número de EE. UU.
 * y nadie sabría por qué. Es sólo la etiqueta visible: el valor guardado es idéntico.
 */
const PRIMARY_ISO_BY_DIAL: Record<string, string> = { "1": "US", "7": "RU" };

/** Todo lo que no sea dígito o el `+` inicial sobra: se pega desde WhatsApp con espacios,
 * paréntesis y guiones más veces de las que se teclea a mano. */
function keepDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export type SplitPhone = { iso: string; nationalNumber: string };

/**
 * Parte un teléfono guardado en país + número nacional, para poder editarlo en dos controles.
 *
 * **Sólo detecta el país cuando el valor trae `+`.** Sin el prefijo internacional explícito, un
 * número mexicano de diez dígitos («5512345678») empieza por 55, que es Brasil: adivinar ahí
 * significaría abrir el formulario de una bodega con el país equivocado y, al primer cambio,
 * guardarle un número que no es el suyo. Un valor sin `+` se enseña entero en el campo del
 * número, con el país por defecto, y no se toca hasta que alguien lo edita a propósito.
 */
export function splitPhoneNumber(value: string): SplitPhone {
  const clean = value.trim().replace(/[^\d+]/g, "");
  if (!clean.startsWith("+")) {
    return { iso: DEFAULT_COUNTRY_ISO, nationalNumber: keepDigits(clean) };
  }

  const digits = keepDigits(clean);
  let best: { dial: string; iso: string } | null = null;
  for (const country of COUNTRY_DIAL_CODES) {
    // El resto tiene que existir: un valor que es EXACTAMENTE la LADA no es un teléfono con país,
    // es una LADA suelta, y dejarla en el selector con el número vacío es más honesto.
    if (!digits.startsWith(country.dial) || digits.length <= country.dial.length) continue;
    if (best && best.dial.length >= country.dial.length) continue;
    best = { dial: country.dial, iso: PRIMARY_ISO_BY_DIAL[country.dial] ?? country.iso };
  }

  if (!best) return { iso: DEFAULT_COUNTRY_ISO, nationalNumber: digits };
  return { iso: best.iso, nationalNumber: digits.slice(best.dial.length) };
}

/**
 * Vuelve a juntar los dos controles en la cadena E.164 de siempre (`+525512345678`).
 *
 * Un número nacional vacío devuelve cadena vacía, nunca `"+52"`: los tres campos donde vive esto
 * son opcionales en dos de los tres casos, y borrar el número tiene que dejarlos vacíos de verdad
 * y no con una LADA huérfana que luego se pinta como enlace de WhatsApp roto.
 */
export function composePhoneNumber(iso: string, nationalNumber: string): string {
  const digits = keepDigits(nationalNumber);
  if (digits.length === 0) return "";
  const country = findCountryByIso(iso) ?? findCountryByIso(DEFAULT_COUNTRY_ISO);
  return `+${country?.dial ?? ""}${digits}`;
}

/**
 * Llave del teléfono para encontrar a la misma persona aunque se haya escrito distinto
 * ("55 1234-5678" y "5512345678"): sólo dígitos, los últimos 10. Con menos de 7 dígitos no hay
 * llave: un número tan corto no identifica a nadie.
 */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.slice(-10);
}
