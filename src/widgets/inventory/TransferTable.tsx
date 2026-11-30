"use client";

import Link from "next/link";
import { PAYMENT_MODE_LABELS } from "@/entities/branch";
import { TRANSFER_STATUS_LABELS, type Transfer } from "@/entities/transfer";
import { usePagination } from "@/shared/hooks/usePagination";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

function shortDate(ms: number | null) {
  return ms ? new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "—";
}

const STATUS_HINT: Partial<Record<Transfer["status"], string>> = {
  draft: "Sin enviar: no ha salido nada",
  sent: "Falta que el punto la reciba",
};

/**
 * Lista de asignaciones: folio, punto, estado, piezas y total. `hrefOf` decide a dónde lleva y
 * `renderActions` pone los botones de cada fila (Ajustes 4: sin entrar al detalle).
 */
export function TransferTable({
  transfers,
  hrefOf,
  showBranch = true,
  renderActions,
}: {
  transfers: Transfer[];
  hrefOf: (transfer: Transfer) => string;
  showBranch?: boolean;
  renderActions?: (transfer: Transfer) => React.ReactNode;
}) {
  const pagination = usePagination(transfers);
  return (
    <div className="flex flex-col gap-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Folio</TableHead>
            {showBranch && <TableHead>Punto</TableHead>}
            <TableHead>Estado</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead className="text-right">Piezas</TableHead>
            <TableHead className="text-right">Total</TableHead>
            {renderActions && <TableHead className="text-right">Acciones</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagination.pageItems.map((transfer) => (
            <TableRow key={transfer.id}>
              <TableCell>
                <Link
                  href={hrefOf(transfer)}
                  className="font-mono font-medium text-foreground hover:underline"
                >
                  {transfer.folio}
                </Link>
              </TableCell>
              {showBranch && (
                <TableCell label="Punto" className="text-muted-foreground">
                  {transfer.toLocationName}
                  <span className="ml-1 text-xs">
                    · {PAYMENT_MODE_LABELS[transfer.paymentMode]}
                  </span>
                </TableCell>
              )}
              <TableCell label="Estado">
                <div className="flex flex-col items-start gap-0.5">
                  <Badge
                    variant={
                      transfer.status === "sent"
                        ? "default"
                        : transfer.status === "draft"
                          ? "secondary"
                          : "outline"
                    }
                  >
                    {TRANSFER_STATUS_LABELS[transfer.status]}
                  </Badge>
                  {STATUS_HINT[transfer.status] && (
                    <span className="text-xs text-muted-foreground">
                      {STATUS_HINT[transfer.status]}
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell label="Fecha" className="font-mono text-muted-foreground">
                {shortDate(transfer.sentAt ?? transfer.createdAt)}
              </TableCell>
              <TableCell label="Piezas" className="text-right font-mono">
                {transfer.lines.reduce((sum, line) => sum + line.qty, 0)}
              </TableCell>
              <TableCell label="Total" className="text-right font-mono">
                {formatCents(transfer.totalCents)}
              </TableCell>
              {renderActions && (
                <TableCell label="Acciones" className="text-right">
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {renderActions(transfer)}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <PaginationBar {...pagination} onPageChange={pagination.setPage} />
    </div>
  );
}
