/**
 * WhatsApp por enlace (`wa.me`, Fase 20). Todo lo que arma un enlace de WhatsApp pasa por aquí: un
 * solo lugar decide cómo se limpia un teléfono, para que la nota, la cotización, el cobro y el
 * ticket no lo hagan cada uno a su manera.
 */

/**
 * Teléfono para `wa.me`: sólo dígitos, con lada de país. Diez dígitos se toman como México (52).
 * El "1" viejo de los celulares mexicanos (`52 1` + 10 dígitos) se quita (D-20.8): es el mismo
 * número y así cada cliente tiene un solo formato, que es el que `wa.me` y la API de Meta esperan.
 * Devuelve `null` si no alcanza para ser un teléfono.
 */
export function whatsAppNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 13 && digits.startsWith("521")) return `52${digits.slice(3)}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

/**
 * Enlace `wa.me` con el texto puesto. Sin teléfono válido abre WhatsApp para elegir el contacto
 * (`https://wa.me/?text=…`), que es mejor que no poder mandar nada.
 */
export function whatsAppHref(phone: string | null | undefined, text: string): string {
  const number = whatsAppNumber(phone);
  const query = `?text=${encodeURIComponent(text)}`;
  return number ? `https://wa.me/${number}${query}` : `https://wa.me/${query}`;
}
