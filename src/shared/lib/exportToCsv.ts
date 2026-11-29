export type CsvColumn<T> = {
  key: keyof T;
  label: string;
};

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Serializa un array de objetos a CSV y fuerza la descarga en el navegador. */
export function exportToCsv<T extends Record<string, unknown>>(
  filename: string,
  rows: T[],
  columns: CsvColumn<T>[],
): void {
  const header = columns.map((column) => escapeCsvCell(column.label)).join(",");
  const lines = rows.map((row) =>
    columns.map((column) => escapeCsvCell(row[column.key])).join(","),
  );
  const csvContent = [header, ...lines].join("\r\n");

  const blob = new Blob([`﻿${csvContent}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
