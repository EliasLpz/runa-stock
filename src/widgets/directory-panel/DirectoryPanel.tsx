"use client";

import { BookUser, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useBranches } from "@/entities/branch";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { setPersonArchived, usePeople } from "@/entities/person";
import { useCurrentWorkspaceId } from "@/entities/session";
import { PersonFormDialog } from "@/features/people";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { PaginationBar } from "@/shared/ui/pagination-bar";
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
import {
  DIRECTORY_FILTER_LABELS,
  directorySearchFields,
  directoryTags,
  matchesDirectoryFilter,
  type DirectoryFilter,
} from "./model/directory";

const PAGE_SIZE = 25;

/**
 * Directorio (Ajustes 3): una sola ficha por persona o negocio, con todos sus papeles (cliente,
 * proveedor o técnico, encargado, socio). Clientes y Proveedores son vistas de estas mismas fichas.
 * Lo ve y edita el admin de la bodega principal.
 */
export function DirectoryPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { people, isLoading, error } = usePeople(workspaceId);
  const { branches } = useBranches(workspaceId);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DirectoryFilter>("all");
  const [showArchived, setShowArchived] = useState(false);

  const locations = useMemo(
    () => [
      { id: MAIN_LOCATION_ID, name: "Bodega principal" },
      ...branches
        .filter((branch) => branch.status === "active")
        .map((branch) => ({ id: branch.id, name: branch.name })),
    ],
    [branches],
  );

  const rows = useMemo(() => {
    const names = new Map(branches.map((branch) => [branch.id, branch.name]));
    const locationName = (id: string) =>
      id === MAIN_LOCATION_ID ? "Principal" : (names.get(id) ?? "Punto");
    return people.map((person) => ({ person, tags: directoryTags(person, locationName) }));
  }, [people, branches]);

  const visible = rows.filter(
    ({ person, tags }) =>
      Boolean(person.archivedAt) === showArchived &&
      matchesDirectoryFilter(person, filter) &&
      matchesSearch(search, directorySearchFields(person, tags)),
  );
  const pagination = usePagination(visible, PAGE_SIZE);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Directorio</h1>
          <p className="text-sm text-muted-foreground">
            Toda la gente y los negocios con quien tratas, en una sola ficha cada uno. Una misma
            persona puede ser cliente, proveedor y encargado de un punto a la vez.
          </p>
        </div>
        <PersonFormDialog
          workspaceId={workspaceId}
          locations={locations}
          trigger={
            <Button>
              <Plus />
              Nueva ficha
            </Button>
          }
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            pagination.setPage(0);
          }}
          placeholder="Nombre, teléfono, correo…"
          className="sm:max-w-xs"
          aria-label="Buscar en el directorio"
        />
        <Select
          value={filter}
          onValueChange={(value) => {
            setFilter(value as DirectoryFilter);
            pagination.setPage(0);
          }}
        >
          <SelectTrigger className="sm:w-52" aria-label="Qué mostrar">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(DIRECTORY_FILTER_LABELS) as DirectoryFilter[]).map((option) => (
              <SelectItem key={option} value={option}>
                {DIRECTORY_FILTER_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch
            id="directory-archived"
            checked={showArchived}
            onCheckedChange={(checked) => {
              setShowArchived(checked);
              pagination.setPage(0);
            }}
          />
          <Label htmlFor="directory-archived" className="text-sm">
            Archivados
          </Label>
        </div>
      </div>

      {isLoading && <Skeleton className="h-32 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudo cargar el directorio.</p>}
      {!isLoading && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <BookUser className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {people.length === 0
              ? "Todavía no hay nadie. Los clientes y proveedores que des de alta en cualquier pantalla aparecen aquí solos."
              : "Sin resultados."}
          </p>
        </div>
      )}

      {!isLoading && visible.length > 0 && (
        <div className="flex flex-col gap-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Es</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.pageItems.map(({ person, tags }) => (
                <TableRow key={person.id}>
                  <TableCell className="font-medium text-foreground">
                    <span className="flex flex-col">
                      {person.name}
                      {person.notes && (
                        <span className="line-clamp-1 text-xs font-normal text-muted-foreground">
                          {person.notes}
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell label="Es">
                    <span className="flex flex-wrap gap-1">
                      {tags.map((tag) => (
                        <Badge key={tag} variant={tag === "Contacto" ? "secondary" : "outline"}>
                          {tag}
                        </Badge>
                      ))}
                    </span>
                  </TableCell>
                  <TableCell label="Contacto" className="text-muted-foreground">
                    <span className="flex flex-col">
                      {person.contactPerson && (
                        <span className="text-foreground">{person.contactPerson}</span>
                      )}
                      {person.phone && (
                        <a href={`tel:${person.phone}`} className="font-mono hover:underline">
                          {person.phone}
                        </a>
                      )}
                      {person.email && (
                        <a href={`mailto:${person.email}`} className="hover:underline">
                          {person.email}
                        </a>
                      )}
                      {!person.contactPerson && !person.phone && !person.email && "—"}
                    </span>
                  </TableCell>
                  <TableCell label="Dirección" className="text-muted-foreground">
                    {person.address ? (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(person.address)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {person.address}
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableActionsCell>
                    {!person.archivedAt && (
                      <PersonFormDialog
                        workspaceId={workspaceId}
                        person={person}
                        locations={locations}
                        trigger={
                          <Button size="sm" variant="ghost">
                            <Pencil />
                            Editar
                          </Button>
                        }
                      />
                    )}
                    <ArchiveToggleButton
                      archived={Boolean(person.archivedAt)}
                      noun="la ficha"
                      description="Deja de aparecer en todas las listas: al vender, al comprar y al elegir encargado. Su historial se conserva y se puede recuperar."
                      onToggle={(archive) => setPersonArchived(workspaceId, person.id, archive)}
                    />
                  </TableActionsCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationBar
            page={pagination.page}
            pageCount={pagination.pageCount}
            pageSize={pagination.pageSize}
            total={pagination.total}
            onPageChange={pagination.setPage}
          />
        </div>
      )}
    </div>
  );
}
