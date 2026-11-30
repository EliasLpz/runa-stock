"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { TABLE_PAGE_SIZE, usePagination } from "@/shared/hooks/usePagination";
import { Button } from "@/shared/ui/button";

/** "1–24 de 130" con anterior y siguiente. No se pinta si todo cabe en una página. */
export function PaginationBar({
  page,
  pageCount,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, from + pageSize - 1);
  return (
    <nav
      aria-label="Paginación"
      className="flex items-center justify-between gap-3 text-sm text-muted-foreground"
    >
      <span>
        <span className="font-mono">
          {from}–{to}
        </span>{" "}
        de <span className="font-mono">{total}</span>
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft />
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(page + 1)}
        >
          Siguiente
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}

/**
 * Pagina una lista sin que el componente que la pinta llame al hook: sirve en paneles que
 * regresan antes (sin permiso, cargando) y no pueden llamar `usePagination` después.
 */
export function Paginated<T>({
  items,
  resetKey = "",
  pageSize = TABLE_PAGE_SIZE,
  children,
}: {
  items: T[];
  resetKey?: string;
  pageSize?: number;
  children: (pageItems: T[]) => React.ReactNode;
}) {
  const pagination = usePagination(items, pageSize, resetKey);
  return (
    <>
      {children(pagination.pageItems)}
      <PaginationBar {...pagination} onPageChange={pagination.setPage} />
    </>
  );
}
