/** "runa-stock-cdr-2026-11-30.json": se reconoce en Descargas de quién y de cuándo es. */
export function exportFileName(...parts: string[]): string {
  const today = new Date().toLocaleDateString("sv-SE");
  return `runa-stock-${[...parts, today].join("-")}.json`;
}

/** Baja un objeto como archivo JSON legible (con sangría) en el navegador. */
export function downloadJson(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
