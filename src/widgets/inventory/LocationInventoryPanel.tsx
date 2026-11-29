"use client";

import { PackageOpen, Search, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CONDITION_LABELS, CONDITIONS, useStock, useUnitsAt } from "@/entities/inventory";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { productDisplayName, useProducts, type Product } from "@/entities/product";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useTransfers } from "@/entities/transfer";
import { matchesSearch } from "@/shared/lib/text";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { TransferTable } from "./TransferTable";

/**
 * Existencias del punto activo (§9.2 `locationInventory`): lo que tiene, lo que viene en camino
 * por recibir y su historial de asignaciones.
 */
export function LocationInventoryPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { locationId, name } = useActiveLocation();
  const atBranch = locationId !== null && locationId !== MAIN_LOCATION_ID;
  const wid = atBranch ? workspaceId : null;
  const loc = locationId ?? MAIN_LOCATION_ID;
  const { products } = useProducts(wid);
  const { stock, isLoading, error } = useStock(wid, loc);
  const { units } = useUnitsAt(wid, loc);
  const { transfers } = useTransfers(wid, loc);
  const [search, setSearch] = useState("");

  const productsById = useMemo(
    () =>
      Object.fromEntries(products.map((product) => [product.id, product])) as Record<
        string,
        Product | undefined
      >,
    [products],
  );

  if (!atBranch) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 text-center">
        <p className="text-sm text-muted-foreground">
          En la bodega principal las existencias están en Inventario.
        </p>
        <Button asChild variant="outline">
          <Link href={`/${slug}/inventario`}>Ir al inventario</Link>
        </Button>
      </div>
    );
  }

  const incoming = transfers.filter((transfer) => transfer.status === "sent");
  const history = transfers.filter((transfer) => transfer.status !== "draft");
  const rows = stock
    .filter((entry) => entry.qty > 0)
    .filter((entry) => {
      if (!search.trim()) return true;
      const product = productsById[entry.productId];
      const serials = units
        .filter((unit) => unit.productId === entry.productId)
        .map((u) => u.serial);
      return matchesSearch(search, [
        product?.name,
        product?.model,
        ...(product?.barcodes ?? []),
        ...serials,
      ]);
    })
    .sort(
      (a, b) =>
        (productsById[a.productId]?.name ?? "").localeCompare(
          productsById[b.productId]?.name ?? "",
          "es",
        ) || CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition),
    );
  const totalPieces = rows.reduce((sum, entry) => sum + entry.qty, 0);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Existencias</h1>
        <p className="text-sm text-muted-foreground">
          Lo que hay en <span className="text-foreground">{name ?? "este punto"}</span>.
        </p>
      </div>

      {incoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Truck className="size-4" aria-hidden />
            Por recibir
          </h2>
          {incoming.map((transfer) => (
            <div
              key={transfer.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
            >
              <div className="flex flex-col">
                <span className="font-mono font-medium text-foreground">{transfer.folio}</span>
                <span className="text-xs text-muted-foreground">
                  <span className="font-mono">
                    {transfer.lines.reduce((sum, line) => sum + line.qty, 0)}
                  </span>{" "}
                  pieza(s) en camino
                </span>
              </div>
              <Button asChild size="sm">
                <Link href={`/${slug}/existencias/asignaciones/${transfer.id}`}>
                  Revisar y recibir
                </Link>
              </Button>
            </div>
          ))}
        </section>
      )}

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">
            Piezas <span className="ml-1 font-mono text-muted-foreground">{totalPieces}</span>
          </TabsTrigger>
          <TabsTrigger value="transfers">Asignaciones</TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="flex flex-col gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar producto, código o serie"
              className="pl-9"
              aria-label="Buscar"
            />
          </div>
          {error && (
            <p className="text-sm text-destructive">No se pudieron cargar las existencias.</p>
          )}
          {isLoading && <Skeleton className="h-40 w-full" />}
          {!isLoading && rows.length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
              <PackageOpen className="size-6 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">
                {stock.some((entry) => entry.qty > 0)
                  ? "Nada coincide con la búsqueda."
                  : "Todavía no hay piezas: llegan al recibir una asignación."}
              </p>
            </div>
          )}
          {rows.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead>Condición</TableHead>
                  <TableHead className="text-right">Piezas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((entry) => {
                  const product = productsById[entry.productId];
                  const serials = units
                    .filter(
                      (unit) =>
                        unit.productId === entry.productId && unit.condition === entry.condition,
                    )
                    .map((unit) => unit.serial);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <div className="flex min-w-0 flex-col">
                          <span className="font-medium text-foreground">
                            {product ? productDisplayName(product) : "Producto"}
                          </span>
                          {serials.length > 0 && (
                            <span className="truncate font-mono text-xs text-muted-foreground">
                              {serials.join(", ")}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell label="Condición">
                        <Badge variant={entry.condition === "good" ? "secondary" : "outline"}>
                          {CONDITION_LABELS[entry.condition]}
                        </Badge>
                      </TableCell>
                      <TableCell label="Piezas" className="text-right font-mono">
                        {entry.qty}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="transfers">
          {history.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Todavía no te asignan nada.
            </p>
          ) : (
            <TransferTable
              transfers={history}
              showBranch={false}
              hrefOf={(transfer) => `/${slug}/existencias/asignaciones/${transfer.id}`}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
