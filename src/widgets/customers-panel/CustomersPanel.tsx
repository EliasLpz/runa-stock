"use client";

import { Contact, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { customerDiscountLabel, setCustomerArchived, useCustomers } from "@/entities/customer";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentWorkspaceId } from "@/entities/session";
import { canWriteModule } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import { CampaignDialog, CustomerMarketingToggle } from "@/features/campaigns";
import { CustomerFormDialog } from "@/features/customers";
import { AddressLink } from "@/shared/ui/address-link";
import { matchesSearch } from "@/shared/lib/text";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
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
import { usePagination } from "@/shared/hooks/usePagination";
import { PaginationBar } from "@/shared/ui/pagination-bar";

const ALL = "__all__";

/**
 * Clientes de la ubicación activa. El admin de la bodega principal ve, además, los de todas las
 * ubicaciones con un filtro (las reglas sólo le abren a él la consulta sin `locationId`).
 */
export function CustomersPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role, name, options } = useActiveLocation();
  const canWrite = locationId !== null && canWriteModule("customers", locationId, role);
  const isMainAdmin = locationId === MAIN_LOCATION_ID && role === "admin";
  const [filter, setFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const { workspace } = useWorkspace(workspaceId);
  // Fase 25 (D-25.4): las campañas las manda el admin de la ubicación a los clientes de ahí.
  const canCampaign = locationId !== null && role === "admin";

  const scope = !locationId
    ? null
    : isMainAdmin
      ? filter === ALL
        ? ({ all: true } as const)
        : { locationId: filter }
      : { locationId };
  const { customers, isLoading, error } = useCustomers(workspaceId, scope);
  const locationNames = useMemo(
    () => Object.fromEntries(options.map((option) => [option.locationId, option.name])),
    [options],
  );

  const visible = useMemo(
    () =>
      customers.filter(
        (customer) =>
          Boolean(customer.archivedAt) === showArchived &&
          matchesSearch(search, [customer.name, customer.phone, customer.email, customer.address]),
      ),
    [customers, search, showArchived],
  );

  const pagination = usePagination(visible, undefined, `${filter}|${search}|${showArchived}`);

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Clientes</h1>
          <p className="text-sm text-muted-foreground">
            {isMainAdmin
              ? "De todas tus ubicaciones."
              : `Los clientes de ${name ?? "esta ubicación"}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCampaign && locationId && (
            <CampaignDialog
              workspaceId={workspaceId}
              locationId={locationId}
              businessName={workspace?.name ?? name ?? "Tu negocio"}
            />
          )}
          {canWrite && locationId && (
            <CustomerFormDialog
              workspaceId={workspaceId}
              locationId={locationId}
              locationName={name}
              trigger={
                <Button>
                  <Plus />
                  Nuevo cliente
                </Button>
              }
            />
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por nombre, teléfono, correo o dirección"
          className="sm:max-w-xs"
          aria-label="Buscar cliente"
        />
        {isMainAdmin && (
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Ubicación">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las ubicaciones</SelectItem>
              {options.map((option) => (
                <SelectItem key={option.locationId} value={option.locationId}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center gap-2">
          <Switch
            id="customers-archived"
            checked={showArchived}
            onCheckedChange={setShowArchived}
          />
          <Label htmlFor="customers-archived" className="text-sm">
            Archivados
          </Label>
        </div>
      </div>

      {isLoading && <Skeleton className="h-32 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudieron cargar los clientes.</p>}
      {!isLoading && !error && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Contact className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {customers.length === 0 ? "Todavía no hay clientes aquí." : "Sin resultados."}
          </p>
        </div>
      )}

      {visible.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Descuento</TableHead>
              <TableHead>Promociones</TableHead>
              {isMainAdmin && <TableHead>Ubicación</TableHead>}
              {canWrite && <TableHead className="text-right">Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((customer) => (
              <TableRow key={customer.linkId}>
                <TableCell className="text-foreground">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{customer.name}</span>
                    {(customer.address || customer.location) && (
                      <AddressLink
                        address={customer.address}
                        location={customer.location}
                        className="truncate text-xs text-muted-foreground"
                      />
                    )}
                  </span>
                </TableCell>
                <TableCell label="Teléfono" className="font-mono text-muted-foreground">
                  {customer.phone ? <a href={`tel:${customer.phone}`}>{customer.phone}</a> : "—"}
                </TableCell>
                <TableCell label="Correo" className="text-muted-foreground">
                  {customer.email ?? "—"}
                </TableCell>
                <TableCell label="Descuento" className="text-muted-foreground">
                  {customerDiscountLabel(customer) ? (
                    <Badge variant="outline" className="font-mono">
                      {customerDiscountLabel(customer)}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell label="Promociones" className="text-muted-foreground">
                  <CustomerMarketingToggle
                    workspaceId={workspaceId}
                    customer={customer}
                    canWrite={canWrite}
                  />
                </TableCell>
                {isMainAdmin && (
                  <TableCell label="Ubicación" className="text-muted-foreground">
                    {locationNames[customer.locationId] ?? customer.locationId}
                  </TableCell>
                )}
                {canWrite && (
                  <TableActionsCell>
                    {!customer.archivedAt && (
                      <CustomerFormDialog
                        workspaceId={workspaceId}
                        locationId={customer.locationId}
                        locationName={locationNames[customer.locationId] ?? null}
                        customer={customer}
                        trigger={
                          <Button size="sm" variant="ghost">
                            <Pencil />
                            Editar
                          </Button>
                        }
                      />
                    )}
                    <ArchiveToggleButton
                      archived={Boolean(customer.archivedAt)}
                      noun="el cliente"
                      description="Deja de aparecer al vender o cotizar aquí. Sus ventas se conservan, y si compra en otro lugar ahí sigue."
                      onToggle={(archive) =>
                        setCustomerArchived(workspaceId, customer.linkId, archive)
                      }
                    />
                  </TableActionsCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <PaginationBar {...pagination} onPageChange={pagination.setPage} />
    </div>
  );
}
