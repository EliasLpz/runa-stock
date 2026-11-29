"use client";

import { useState } from "react";

/**
 * Paginación en memoria para listas largas (puntos, directorio). La página se ajusta sola si la
 * lista se acorta (al buscar); quien busca puede volver a la primera con `setPage(0)`.
 */
export function usePagination<T>(items: T[], pageSize: number) {
  const [requested, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, pageCount - 1);
  const pageItems = items.slice(page * pageSize, page * pageSize + pageSize);
  return { page, setPage, pageCount, pageItems, pageSize, total: items.length };
}
