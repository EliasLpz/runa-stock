// Marcas diacriticas combinantes (acentos, tildes, dieresis) dejadas por `normalize("NFD")`.
const DIACRITICS_REGEX = /[\u0300-\u036f]/g;

/**
 * Normaliza texto libre (nombres, prefijos de correo) a un slug de URL seguro:
 * minusculas, sin acentos/diacriticos, sin espacios ni simbolos, sin guiones repetidos
 * ni en los extremos. Ej: "Elias Lopez" -> "elias-lopez".
 */
export function generateSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}
