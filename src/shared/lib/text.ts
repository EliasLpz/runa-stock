/** Texto de formulario → `null` si quedó vacío (los documentos guardan `null`, no `""`). */
export function toNullableText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Normaliza para buscar: minúsculas y sin acentos ("Cámara" encuentra "camara"). */
export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** ¿Todas las palabras de `query` aparecen en alguno de `fields`? */
export function matchesSearch(query: string, fields: Array<string | null | undefined>): boolean {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeSearch(fields.filter(Boolean).join(" "));
  return words.every((word) => haystack.includes(word));
}
