"use client";

import { PackageOpen, Search, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ConditionBadge, CONDITIONS, useStock, useUnitsAt } from "@/entities/inventory";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { productDisplayName, useProducts, type Product } from "@/entities/product";
import { locationPriceFor, useLocationPrices } from "@/entities/product-pricing";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
  useSessionStore,
} from "@/entities/session";
import { lastReceivedPrices, receivedPriceFor, useTransfers } from "@/entities/transfer";
import { isPublishedIn, useStorefront } from "@/entities/storefront";
import { LocationPriceEditor } from "@/features/inventory";
import { StoreItemSwitch } from "@/features/storefront";
import { formatCents } from "@/shared/lib/format";
import { matchesSearch } from "@/shared/lib/text";
import { Paginated } from "@/shared/ui/pagination-bar";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { TransferTable } from "./TransferTable";

/**
 * Existencias del punto activo (§9.2 `locationInventory`): lo que tiene, lo que viene en camino
 * por recibir y su historial de asignaciones. Una fila por producto **y condición** (sexta tanda:
 * una pieza con detalle no se vende al precio de la buena), con lo que pagó, el público y su
 * precio de venta (Ajustes 5), que es el que usa su venta; el de la buena es el de su tienda.
 */
export function LocationInventoryPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { locationId, name, role } = useActiveLocation();
  const uid = useCurrentUserId();
  const actorName = useSessionStore(
    (state) => state.user?.displayName ?? state.user?.email ?? null,
  );
  const canPrice = role === "admin" || role === "ventas";
  const atBranch = locationId !== null && locationId !== MAIN_LOCATION_ID;
  const wid = atBranch ? workspaceId : null;
  const loc = locationId ?? MAIN_LOCATION_ID;
  const { products } = useProducts(wid);
  const { stock, isLoading, error } = useStock(wid, loc);
  const { units } = useUnitsAt(wid, loc);
  const { transfers } = useTransfers(wid, loc);
  const { prices } = useLocationPrices(wid, loc);
  const { storefront } = useStorefront(wid, loc);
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
  const firstOfProduct = new Set<string>();
  const seenProducts = new Set<string>();
  for (const entry of rows) {
    if (seenProducts.has(entry.productId)) continue;
    seenProducts.add(entry.productId);
    firstOfProduct.add(entry.id);
  }
  const paid = lastReceivedPrices(transfers);
  return (
    <div className="flex w-full flex-col gap-6">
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
            <>
              <Paginated items={rows} resetKey={search}>
                {(page) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead className="text-right">Piezas</TableHead>
                        <TableHead className="text-right">Te costó</TableHead>
                        <TableHead className="text-right">Público</TableHead>
                        <TableHead className="text-right">Tu precio</TableHead>
                        <TableHead>En línea</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {page.map((entry) => {
                        const product = productsById[entry.productId];
                        const productName = product ? productDisplayName(product) : "Producto";
                        const serials = units
                          .filter(
                            (unit) =>
                              unit.productId === entry.productId &&
                              unit.condition === entry.condition,
                          )
                          .map((unit) => unit.serial);
                        const own = locationPriceFor(prices, entry.productId, entry.condition);
                        const goodOwn = locationPriceFor(prices, entry.productId);
                        const publicCents = product?.publicPriceCents ?? null;
                        const isGood = entry.condition === "good";
                        // Sin precio propio, una condición distinta de la buena sale al de la buena.
                        const fallback = isGood ? publicCents : (goodOwn ?? publicCents);
                        const paidCents = receivedPriceFor(paid, entry.productId, entry.condition);
                        return (
                          <TableRow key={entry.id} data-condition={entry.condition}>
                            <TableCell>
                              <div className="flex min-w-0 flex-col items-start gap-1">
                                <span className="font-medium text-foreground">{productName}</span>
                                <ConditionBadge condition={entry.condition} />
                                {serials.length > 0 && (
                                  <span className="max-w-full truncate font-mono text-xs text-muted-foreground">
                                    {serials.join(", ")}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell label="Piezas" className="text-right font-mono">
                              {entry.qty}
                            </TableCell>
                            <TableCell label="Te costó" className="text-right font-mono">
                              {paidCents !== null ? formatCents(paidCents) : "—"}
                            </TableCell>
                            <TableCell label="Público" className="text-right font-mono">
                              {publicCents != null ? formatCents(publicCents) : "—"}
                            </TableCell>
                            <TableCell label="Tu precio" className="text-right">
                              <LocationPriceEditor
                                key={`${entry.id}-${own ?? "fallback"}`}
                                workspaceId={workspaceId}
                                locationId={loc}
                                productId={entry.productId}
                                productName={productName}
                                condition={entry.condition}
                                priceCents={own}
                                fallbackCents={fallback}
                                fallbackLabel={
                                  isGood || goodOwn === null
                                    ? "el precio público"
                                    : "el precio de la buena"
                                }
                                paidCents={paidCents}
                                qty={entry.qty}
                                canEdit={canPrice && entry.condition !== "in_repair"}
                                actorUid={uid}
                                actorName={actorName}
                              />
                            </TableCell>
                            <TableCell label="En línea">
                              {/* La tienda es por producto: el interruptor va en su primera fila. */}
                              {firstOfProduct.has(entry.id) ? (
                                <StoreItemSwitch
                                  workspaceId={workspaceId}
                                  locationId={loc}
                                  productId={entry.productId}
                                  productName={productName}
                                  published={isPublishedIn(
                                    storefront,
                                    entry.productId,
                                    product,
                                    loc,
                                  )}
                                  canEdit={canPrice}
                                />
                              ) : null}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Paginated>
              <p className="text-xs text-muted-foreground">
                Cada condición tiene su precio: es el que sale por defecto al vender. Sin precio,
                una pieza buena sale al público y las demás al de la buena. Tu tienda en línea usa
                el de la buena, y con «En línea» decides qué sale en ella. La ganancia se calcula
                contra lo que pagaste en tu última asignación de esa condición.
              </p>
            </>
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
