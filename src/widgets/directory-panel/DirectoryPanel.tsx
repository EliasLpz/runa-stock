"use client";

import { BookUser, ExternalLink, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useBranches } from "@/entities/branch";
import { setContactArchived, useContacts } from "@/entities/contact";
import { useCustomers } from "@/entities/customer";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { ContactFormDialog } from "@/features/contacts";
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
import {
  buildDirectory,
  DIRECTORY_KIND_LABELS,
  DIRECTORY_KINDS,
  directorySearchFields,
  type DirectoryKind,
} from "./model/directory";

type KindFilter = DirectoryKind | "all";

const PAGE_OF: Record<Exclude<DirectoryKind, "contact">, string> = {
  customer: "clientes",
  supplier: "proveedores",
};

/**
 * Directorio (Ajustes 2): clientes, proveedores y contactos en una sola búsqueda. Cada quien sigue
 * en su lista y se edita ahí; aquí sólo se dan de alta los contactos (encargados, socios…), que
 * no son ni una cosa ni la otra. Lo ve el admin de la bodega principal.
 */
export function DirectoryPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const customers = useCustomers(workspaceId, { all: true });
  const suppliers = useSuppliers(workspaceId);
  const contacts = useContacts(workspaceId);
  const { branches } = useBranches(workspaceId);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [showArchived, setShowArchived] = useState(false);

  const isLoading = customers.isLoading || suppliers.isLoading || contacts.isLoading;
  const failed = [customers.error, suppliers.error, contacts.error].some(Boolean);

  const entries = useMemo(() => {
    const names = new Map(branches.map((branch) => [branch.id, branch.name]));
    const locationName = (locationId: string) =>
      locationId === MAIN_LOCATION_ID ? "Principal" : (names.get(locationId) ?? "Punto");
    return buildDirectory(
      customers.customers,
      suppliers.suppliers,
      contacts.contacts,
      locationName,
    );
  }, [customers.customers, suppliers.suppliers, contacts.contacts, branches]);

  const visible = entries.filter(
    (entry) =>
      entry.archived === showArchived &&
      (kind === "all" || entry.kind === kind) &&
      matchesSearch(search, directorySearchFields(entry)),
  );
  const contactsById = new Map(contacts.contacts.map((contact) => [contact.id, contact]));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Directorio</h1>
          <p className="text-sm text-muted-foreground">
            Clientes, proveedores y contactos en una sola búsqueda. Los contactos son la gente que
            no es ni lo uno ni lo otro, como el encargado de un punto.
          </p>
        </div>
        <ContactFormDialog
          workspaceId={workspaceId}
          trigger={
            <Button>
              <Plus />
              Nuevo contacto
            </Button>
          }
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Nombre, teléfono, correo…"
          className="sm:max-w-xs"
          aria-label="Buscar en el directorio"
        />
        <Select value={kind} onValueChange={(value) => setKind(value as KindFilter)}>
          <SelectTrigger className="sm:w-44" aria-label="Qué mostrar">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {DIRECTORY_KINDS.map((option) => (
              <SelectItem key={option} value={option}>
                {DIRECTORY_KIND_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch
            id="directory-archived"
            checked={showArchived}
            onCheckedChange={setShowArchived}
          />
          <Label htmlFor="directory-archived" className="text-sm">
            Archivados
          </Label>
        </div>
      </div>

      {isLoading && <Skeleton className="h-32 w-full" />}
      {failed && <p className="text-sm text-destructive">No se pudo cargar todo el directorio.</p>}
      {!isLoading && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <BookUser className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {entries.length === 0
              ? "Todavía no hay nadie. Los clientes y proveedores que des de alta aparecen aquí solos."
              : "Sin resultados."}
          </p>
        </div>
      )}

      {!isLoading && visible.length > 0 && (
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
            {visible.map((entry) => {
              const contact = entry.kind === "contact" ? contactsById.get(entry.id) : undefined;
              return (
                <TableRow key={entry.key}>
                  <TableCell className="font-medium text-foreground">
                    <span className="flex flex-col">
                      {entry.name}
                      {entry.notes && (
                        <span className="line-clamp-1 text-xs font-normal text-muted-foreground">
                          {entry.notes}
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell label="Es">
                    <Badge variant={entry.kind === "contact" ? "secondary" : "outline"}>
                      {entry.tag}
                    </Badge>
                  </TableCell>
                  <TableCell label="Contacto" className="text-muted-foreground">
                    <span className="flex flex-col">
                      {entry.person && <span className="text-foreground">{entry.person}</span>}
                      {entry.phone && (
                        <a href={`tel:${entry.phone}`} className="font-mono hover:underline">
                          {entry.phone}
                        </a>
                      )}
                      {entry.email && (
                        <a href={`mailto:${entry.email}`} className="hover:underline">
                          {entry.email}
                        </a>
                      )}
                      {!entry.person && !entry.phone && !entry.email && "—"}
                    </span>
                  </TableCell>
                  <TableCell label="Dirección" className="text-muted-foreground">
                    {entry.address ? (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(entry.address)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {entry.address}
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableActionsCell>
                    {contact ? (
                      <>
                        {!contact.archivedAt && (
                          <ContactFormDialog
                            workspaceId={workspaceId}
                            contact={contact}
                            trigger={
                              <Button size="sm" variant="ghost">
                                <Pencil />
                                Editar
                              </Button>
                            }
                          />
                        )}
                        <ArchiveToggleButton
                          archived={Boolean(contact.archivedAt)}
                          noun="el contacto"
                          description="Deja de aparecer al elegir el encargado de un punto. Se puede recuperar."
                          onToggle={(archive) =>
                            setContactArchived(workspaceId, contact.id, archive)
                          }
                        />
                      </>
                    ) : (
                      entry.kind !== "contact" && (
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/${slug}/${PAGE_OF[entry.kind]}`}>
                            <ExternalLink />
                            {entry.kind === "customer" ? "Clientes" : "Proveedores"}
                          </Link>
                        </Button>
                      )
                    )}
                  </TableActionsCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
