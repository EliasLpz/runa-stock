/**
 * Lo que se escribió o escaneó al buscar y no existe (Fase 28, alta rápida): si parece un código de
 * barras (sólo dígitos, de 6 en adelante, como EAN/UPC), se da de alta con ese código y el nombre
 * vacío para escribirlo; si no, es el nombre.
 */
export function newProductFromQuery(query: string): { name: string; barcodes: string[] } {
  const value = query.trim();
  if (/^\d{6,}$/.test(value)) return { name: "", barcodes: [value] };
  return { name: value, barcodes: [] };
}
