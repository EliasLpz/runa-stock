"use client";

import Link from "next/link";
import { PAYMENT_MODE_LABELS } from "@/entities/branch";
import { TRANSFER_STATUS_LABELS, type Transfer } from "@/entities/transfer";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

function shortDate(ms: number | null) {
  return ms ? new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "—";
}

/** Lista de asignaciones: folio, punto, estado, piezas y total. `hrefOf` decide a dónde lleva. */
export function TransferTable({
  transfers,
  hrefOf,
  showBranch = true,
}: {
  transfers: Transfer[];
  hrefOf: (transfer: Transfer) => string;
  showBranch?: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Folio</TableHead>
          {showBranch && <TableHead>Punto</TableHead>}
          <TableHead>Estado</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead className="text-right">Piezas</TableHead>
          <TableHead className="text-right">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transfers.map((transfer) => (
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
                <span className="ml-1 text-xs">· {PAYMENT_MODE_LABELS[transfer.paymentMode]}</span>
              </TableCell>
            )}
            <TableCell label="Estado">
              <Badge variant={transfer.status === "sent" ? "default" : "outline"}>
                {TRANSFER_STATUS_LABELS[transfer.status]}
              </Badge>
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
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
