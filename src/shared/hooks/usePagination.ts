"use client";

import { useState } from "react";

/**
 * Cuántas filas (o tarjetas, en el teléfono) se pintan por página en las tablas del panel
 * (séptima tanda: todas paginan igual). Con más, buscar es más rápido que hacer scroll.
 */
export const TABLE_PAGE_SIZE = 10;

/**
 * Paginación en memoria para listas largas. La página se ajusta sola si la lista se acorta, y
 * vuelve a la primera cuando cambia `resetKey` (la búsqueda o los filtros): quien filtra quiere ver
 * el principio de lo filtrado, no la página 4 de otra lista.
 */
export function usePagination<T>(items: T[], pageSize: number = TABLE_PAGE_SIZE, resetKey = "") {
  const [state, setState] = useState({ page: 0, key: resetKey });
  if (state.key !== resetKey) setState({ page: 0, key: resetKey });
  const requested = state.key === resetKey ? state.page : 0;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, pageCount - 1);
  const pageItems = items.slice(page * pageSize, page * pageSize + pageSize);
  const setPage = (next: number) => setState({ page: next, key: resetKey });
  return { page, setPage, pageCount, pageItems, pageSize, total: items.length };
}
