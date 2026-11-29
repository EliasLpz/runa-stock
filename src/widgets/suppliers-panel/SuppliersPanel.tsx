"use client";

import { Pencil, Plus, Truck } from "lucide-react";
import { useMemo, useState } from "react";
import { useCurrentWorkspaceId } from "@/entities/session";
import { setSupplierArchived, SUPPLIER_TYPE_LABELS, useSuppliers } from "@/entities/supplier";
import { useActiveLocation } from "@/entities/location";
import { canWriteModule } from "@/entities/team";
import { SupplierFormDialog } from "@/features/suppliers";
import { matchesSearch } from "@/shared/lib/text";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";

/** Proveedores y técnicos de la bodega (sólo bodega principal, §9.2). */
export function SuppliersPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const canWrite = locationId !== null && canWriteModule("suppliers", locationId, role);
  const { suppliers, isLoading, error } = useSuppliers(workspaceId);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const visible = useMemo(
    () =>
      suppliers.filter(
        (supplier) =>
          Boolean(supplier.archivedAt) === showArchived &&
          matchesSearch(search, [
            supplier.name,
            supplier.contact,
            supplier.phone,
            supplier.email,
            supplier.address,
            supplier.notes,
          ]),
      ),
    [suppliers, search, showArchived],
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Proveedores</h1>
          <p className="text-sm text-muted-foreground">
            A quién le compras y a quién mandas a reparar.
          </p>
        </div>
        {canWrite && (
          <SupplierFormDialog
            workspaceId={workspaceId}
            trigger={
              <Button>
                <Plus />
                Nuevo proveedor
              </Button>
            }
          />
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar proveedor"
          className="sm:max-w-xs"
          aria-label="Buscar proveedor"
        />
        <div className="flex items-center gap-2">
          <Switch
            id="suppliers-archived"
            checked={showArchived}
            onCheckedChange={setShowArchived}
          />
          <Label htmlFor="suppliers-archived" className="text-sm">
            Archivados
          </Label>
        </div>
      </div>

      {isLoading && <Skeleton className="h-32 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudieron cargar los proveedores.</p>}
      {!isLoading && !error && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Truck className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {suppliers.length === 0 ? "Todavía no hay proveedores." : "Sin resultados."}
          </p>
        </div>
      )}

      {visible.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Contacto</TableHead>
              <TableHead>Dirección</TableHead>
              {canWrite && <TableHead className="text-right">Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((supplier) => (
              <TableRow key={supplier.id}>
                <TableCell className="font-medium text-foreground">{supplier.name}</TableCell>
                <TableCell label="Tipo">
                  <Badge variant="outline">{SUPPLIER_TYPE_LABELS[supplier.type]}</Badge>
                </TableCell>
                <TableCell label="Contacto" className="text-muted-foreground">
                  <span className="flex flex-col">
                    {supplier.contact && (
                      <span className="text-foreground">{supplier.contact}</span>
                    )}
                    {supplier.phone && (
                      <a href={`tel:${supplier.phone}`} className="font-mono hover:underline">
                        {supplier.phone}
                      </a>
                    )}
                    {supplier.email && (
                      <a href={`mailto:${supplier.email}`} className="hover:underline">
                        {supplier.email}
                      </a>
                    )}
                    {!supplier.contact && !supplier.phone && !supplier.email && "—"}
                  </span>
                </TableCell>
                <TableCell label="Dirección" className="text-muted-foreground">
                  {supplier.address ? (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(supplier.address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {supplier.address}
                    </a>
                  ) : (
                    "—"
                  )}
                </TableCell>
                {canWrite && (
                  <TableActionsCell>
                    {!supplier.archivedAt && (
                      <SupplierFormDialog
                        workspaceId={workspaceId}
                        supplier={supplier}
                        trigger={
                          <Button size="sm" variant="ghost">
                            <Pencil />
                            Editar
                          </Button>
                        }
                      />
                    )}
                    <ArchiveToggleButton
                      archived={Boolean(supplier.archivedAt)}
                      noun="el proveedor"
                      description={
                        supplier.hasOtherRoles
                          ? "Se archiva su ficha del directorio: deja de aparecer también como cliente o encargado. Su historial se conserva."
                          : "Deja de aparecer al dar de alta productos y compras. Su historial se conserva."
                      }
                      onToggle={(archive) => setSupplierArchived(workspaceId, supplier.id, archive)}
                    />
                  </TableActionsCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
