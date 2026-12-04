"use client";

import {
  ImageOff,
  LogIn,
  Maximize2,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { CONDITION_TONES } from "@/entities/inventory";
import {
  parseProductParam,
  PRODUCT_QUERY_PARAM,
  publicConditionLabel,
  STOREFRONT_CONDITIONS,
  struckPrice,
  type Listing,
  type StorefrontCondition,
} from "@/entities/storefront";
import { whatsAppNumber } from "@/entities/sale";
import { BrandFrame, type WorkspaceTheme } from "@/entities/workspace";
import {
  addToCart,
  cartKey,
  cartCount,
  cartTotal,
  setQty,
  StoreCheckout,
  type StoreFulfillment,
  useStoreCart,
} from "@/features/storefront";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { TABLE_PAGE_SIZE, usePagination } from "@/shared/hooks/usePagination";
import { formatCents } from "@/shared/lib/format";
import { matchesSearch } from "@/shared/lib/text";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { FILTER_ALL, FilterSelect } from "@/shared/ui/filter-select";
import { Input } from "@/shared/ui/input";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { PoweredBy } from "@/shared/ui/powered-by";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/shared/ui/drawer";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";

export type PublicStoreProps = {
  workspaceId: string;
  locationId: string;
  storefrontId: string;
  slug: string;
  title: string;
  businessName: string;
  locationName: string;
  isOpen: boolean;
  whatsapp: string | null;
  message: string | null;
  theme: WorkspaceTheme;
  /** "Iniciar sesión" arriba: no sale si la tienda tiene ruta propia en el dominio. */
  showLogin: boolean;
  /**
   * Entrega de la tienda (Fase 18.4) cuando ofrece envío; `null` = recoger como siempre (o la
   * bodega sin la bandera de cobro en línea).
   */
  fulfillment: StoreFulfillment | null;
  /** Cobro al pedir (Fase 18.5): se paga en línea al mandar el pedido. */
  payOnOrder: { acceptDelayed: boolean; minCents: number } | null;
};

/** Cómo se llama cada calidad en la tienda; lo bueno también, para poder filtrarlo. */
function qualityName(condition: StorefrontCondition): string {
  return publicConditionLabel(condition) ?? "Buen estado";
}

const SORTS = {
  name: "Nombre (A-Z)",
  priceAsc: "Precio: menor a mayor",
  priceDesc: "Precio: mayor a menor",
  stock: "Más disponibles",
} as const;
type Sort = keyof typeof SORTS;

/** Orden de la vitrina. Sin precio ("Pregunta") va al final en los dos órdenes por precio. */
function sortListings(listings: Listing[], sort: Sort): Listing[] {
  const byName = (a: Listing, b: Listing) =>
    a.name.localeCompare(b.name, "es", { sensitivity: "base" }) ||
    STOREFRONT_CONDITIONS.indexOf(a.condition) - STOREFRONT_CONDITIONS.indexOf(b.condition);
  const price = (listing: Listing, missing: number) => listing.priceCents ?? missing;
  return [...listings].sort((a, b) => {
    if (sort === "priceAsc") return price(a, Infinity) - price(b, Infinity) || byName(a, b);
    if (sort === "priceDesc") return price(b, -Infinity) - price(a, -Infinity) || byName(a, b);
    if (sort === "stock") return b.qty - a.qty || byName(a, b);
    return byName(a, b);
  });
}

/**
 * Tienda pública de una ubicación (§7): vitrina con existencias y precio de vitrina (tachado el
 * público si es mayor), carrito y ticket. Sin cuenta. Con la Fase 18, envío y, si la ubicación
 * cobra al pedir, el pago en línea antes de levantar el ticket.
 */
export function StorefrontView({
  store,
  listings,
}: {
  store: PublicStoreProps;
  listings: Listing[];
}) {
  const router = useRouter();
  const { lines, update, clear } = useStoreCart(store.storefrontId, listings);
  const [search, setSearch] = useState("");
  const [quality, setQuality] = useState<string>(FILTER_ALL);
  const [sort, setSort] = useState<Sort>("name");
  // `?producto={id}__{calidad}` abre la ficha (Fase 23, D-23.6): es el enlace del catálogo de Meta
  // y Google, que piden ver el producto con su precio al llegar.
  const searchParams = useSearchParams();
  const [zoom, setZoom] = useState<Listing | null>(() => {
    const wanted = parseProductParam(searchParams.get(PRODUCT_QUERY_PARAM));
    if (!wanted) return null;
    return (
      listings.find(
        (listing) =>
          listing.productId === wanted.productId &&
          (wanted.condition === null || listing.condition === wanted.condition),
      ) ?? null
    );
  });
  const [cartOpen, setCartOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const listTop = useRef<HTMLDivElement>(null);
  const number = whatsAppNumber(store.whatsapp);
  // Sólo las calidades que hay en la vitrina: un filtro con opciones vacías estorba.
  const qualities = STOREFRONT_CONDITIONS.filter((condition) =>
    listings.some((listing) => listing.condition === condition),
  );
  const visible = sortListings(
    listings.filter(
      (listing) =>
        (quality === FILTER_ALL || listing.condition === quality) &&
        (!search.trim() || matchesSearch(search, [listing.name, listing.category])),
    ),
    sort,
  );
  // 10 por página, como las tablas del panel; buscar, filtrar u ordenar regresa a la primera.
  const pagination = usePagination(visible, TABLE_PAGE_SIZE, `${search}|${quality}|${sort}`);
  const count = cartCount(lines);
  const zoomInCart = zoom ? (lines.find((line) => line.key === cartKey(zoom))?.qty ?? 0) : 0;

  function closeZoom() {
    setZoom(null);
    // Que recargar o compartir la tienda no vuelva a abrir la ficha.
    const url = new URL(window.location.href);
    if (url.searchParams.has(PRODUCT_QUERY_PARAM)) {
      url.searchParams.delete(PRODUCT_QUERY_PARAM);
      window.history.replaceState(window.history.state, "", url.toString());
    }
  }

  // Las líneas van dentro del formulario para que el total y el botón queden fijos abajo.
  const cartLines = (
    <ul className="flex flex-col gap-2">
      {lines.map((line) => (
        <li
          key={line.key}
          className="flex items-center justify-between gap-2 rounded-lg border border-border p-2"
        >
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm text-foreground">
              {line.name}
              {publicConditionLabel(line.condition) && (
                <span className="text-muted-foreground">
                  {" "}
                  · {publicConditionLabel(line.condition)}
                </span>
              )}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {line.priceCents !== null ? formatCents(line.priceCents) : "Precio por confirmar"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="outline"
              type="button"
              aria-label="Una menos"
              onClick={() => update(setQty(lines, line.key, line.qty - 1))}
            >
              <Minus />
            </Button>
            <span className="w-8 text-center font-mono">{line.qty}</span>
            <Button
              size="icon"
              variant="outline"
              type="button"
              aria-label="Una más"
              disabled={line.qty >= line.max}
              onClick={() => update(setQty(lines, line.key, line.qty + 1))}
            >
              <Plus />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
  const cartBody =
    lines.length > 0 ? (
      <StoreCheckout
        workspaceId={store.workspaceId}
        locationId={store.locationId}
        storeTitle={store.title}
        lines={lines}
        fulfillment={store.fulfillment}
        payOnOrder={store.payOnOrder}
        onCheckout={(url) => {
          clear();
          window.location.assign(url);
        }}
        onPlaced={(ticketId) => {
          clear();
          router.push(`/${store.slug}/pedido/${ticketId}?nuevo=1`);
        }}
      >
        {cartLines}
      </StoreCheckout>
    ) : (
      cartLines
    );

  return (
    <BrandFrame theme={store.theme}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 pb-28">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            {store.theme.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- logo de Storage con su token
              <img
                src={store.theme.logoUrl}
                alt={store.businessName}
                className="h-12 w-auto self-start object-contain"
              />
            )}
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{store.title}</h1>
            <p className="text-sm text-muted-foreground">
              {store.businessName} · {store.locationName}
            </p>
            {store.message && (
              <p className="max-w-xl text-sm whitespace-pre-line text-foreground">
                {store.message}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {number && (
              <Button asChild variant="outline">
                <a href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle />
                  WhatsApp
                </a>
              </Button>
            )}
            {/* La gente de la bodega entra desde su propia tienda: en un dominio propio con la tienda
                en la raíz, éste es el camino a su login con marca (`/{slug}/acceso`). Con ruta
                propia, la raíz del dominio ya es ese login y el botón no sale. */}
            {store.showLogin && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/${store.slug}/acceso`}>
                  <LogIn />
                  Iniciar sesión
                </Link>
              </Button>
            )}
          </div>
        </header>

        {!store.isOpen ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
            <Store className="size-6 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">
              La tienda está cerrada por ahora. Escríbenos por WhatsApp.
            </p>
          </div>
        ) : (
          <>
            <div ref={listTop} className="flex scroll-mt-4 flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar"
                  className="pl-9"
                  aria-label="Buscar en la tienda"
                />
              </div>
              {qualities.length > 1 && (
                <FilterSelect
                  label="Calidad"
                  allLabel="Todas las calidades"
                  value={quality}
                  onChange={setQuality}
                  options={qualities.map((condition) => ({
                    value: condition,
                    label: qualityName(condition),
                  }))}
                />
              )}
              <Select value={sort} onValueChange={(next) => setSort(next as Sort)}>
                <SelectTrigger className="w-full sm:w-52" aria-label="Ordenar">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SORTS) as Sort[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {SORTS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {visible.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                {listings.length === 0 ? "Todavía no hay productos publicados." : "Sin resultados."}
              </p>
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {pagination.pageItems.map((listing) => {
                    const inCart = lines.find((line) => line.key === cartKey(listing))?.qty ?? 0;
                    const struck = struckPrice(listing);
                    return (
                      <li
                        key={listing.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
                      >
                        {listing.image ? (
                          <button
                            type="button"
                            onClick={() => setZoom(listing)}
                            aria-label={`Ver en grande: ${listing.name}`}
                            className="group relative flex aspect-square items-center justify-center bg-muted"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- URL de Storage con token */}
                            <img src={listing.image} alt="" className="size-full object-cover" />
                            <Maximize2
                              className="absolute right-2 bottom-2 size-6 rounded-md bg-background/80 p-1 text-foreground opacity-80 transition-opacity group-hover:opacity-100"
                              aria-hidden
                            />
                          </button>
                        ) : (
                          <div className="flex aspect-square items-center justify-center bg-muted">
                            <ImageOff className="size-6 text-muted-foreground" aria-hidden />
                          </div>
                        )}
                        <div className="flex flex-1 flex-col gap-1 p-3">
                          <span className="line-clamp-2 text-sm font-medium text-foreground">
                            {listing.name}
                          </span>
                          {/* Los mismos colores de calidad que en el panel (sexta tanda de ajustes). */}
                          <span
                            className={cn(
                              "inline-flex h-5 w-fit items-center rounded-4xl border px-2 text-xs font-medium whitespace-nowrap",
                              CONDITION_TONES[listing.condition],
                            )}
                          >
                            {qualityName(listing.condition)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Hay <span className="font-mono">{listing.qty}</span>
                          </span>
                          <span className="mt-auto flex items-baseline gap-2">
                            <span className="font-mono text-foreground">
                              {listing.priceCents !== null
                                ? formatCents(listing.priceCents)
                                : "Pregunta"}
                            </span>
                            {struck !== null && (
                              <span className="font-mono text-xs text-muted-foreground line-through">
                                {formatCents(struck)}
                              </span>
                            )}
                          </span>
                          <Button
                            size="sm"
                            variant={inCart > 0 ? "secondary" : "default"}
                            disabled={inCart >= listing.qty}
                            onClick={() => update(addToCart(lines, listing))}
                          >
                            <Plus />
                            {inCart > 0 ? `En el pedido (${inCart})` : "Agregar"}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <PaginationBar
                  {...pagination}
                  onPageChange={(page) => {
                    pagination.setPage(page);
                    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              </>
            )}
          </>
        )}

        {store.isOpen && count > 0 && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                <span className="font-mono text-foreground">{count}</span> pieza
                {count === 1 ? "" : "s"} ·{" "}
                <span className="font-mono text-foreground">{formatCents(cartTotal(lines))}</span>
              </span>
              <Button onClick={() => setCartOpen(true)}>
                <ShoppingBag />
                Ver pedido
              </Button>
            </div>
          </div>
        )}

        <Dialog open={zoom !== null} onOpenChange={(open) => !open && closeZoom()}>
          <DialogContent className="sm:max-w-3xl">
            <DialogTitle>{zoom?.name}</DialogTitle>
            <DialogDescription className="sr-only">Foto y precio del producto</DialogDescription>
            {zoom?.image && (
              // eslint-disable-next-line @next/next/no-img-element -- URL de Storage con token
              <img
                src={zoom.image}
                alt={zoom.name}
                className="max-h-[65svh] w-full rounded-lg bg-muted object-contain"
              />
            )}
            {zoom && <ProductFacts listing={zoom} />}
            {zoom && store.isOpen && (
              <Button
                variant={zoomInCart > 0 ? "secondary" : "default"}
                disabled={zoomInCart >= zoom.qty}
                onClick={() => update(addToCart(lines, zoom))}
              >
                <Plus />
                {zoomInCart > 0 ? `En el pedido (${zoomInCart})` : "Agregar al pedido"}
              </Button>
            )}
          </DialogContent>
        </Dialog>

        <footer className="flex justify-center border-t border-border pt-6">
          <PoweredBy />
        </footer>

        {isDesktop ? (
          <Sheet open={cartOpen} onOpenChange={setCartOpen}>
            <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto p-4 pb-0 sm:max-w-md">
              <SheetHeader className="p-0">
                <SheetTitle>Tu pedido</SheetTitle>
                <SheetDescription>{store.title}</SheetDescription>
              </SheetHeader>
              {cartBody}
            </SheetContent>
          </Sheet>
        ) : (
          // En el teléfono, cajón desde abajo como el resto de la app (Elias, 2-dic-2026). Sin
          // `repositionInputs`: el cajón crece con la dirección de entrega (FIX-1110 de Forge).
          <Drawer open={cartOpen} onOpenChange={setCartOpen} repositionInputs={false}>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Tu pedido</DrawerTitle>
                <DrawerDescription>{store.title}</DrawerDescription>
              </DrawerHeader>
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-4">{cartBody}</div>
            </DrawerContent>
          </Drawer>
        )}
      </div>
    </BrandFrame>
  );
}

/** Calidad, existencia y precio de un artículo, igual que en su tarjeta. */
function ProductFacts({ listing }: { listing: Listing }) {
  const struck = struckPrice(listing);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "inline-flex h-5 w-fit items-center rounded-4xl border px-2 text-xs font-medium whitespace-nowrap",
            CONDITION_TONES[listing.condition],
          )}
        >
          {qualityName(listing.condition)}
        </span>
        <span className="text-xs text-muted-foreground">
          Hay <span className="font-mono">{listing.qty}</span>
        </span>
      </div>
      <span className="flex items-baseline gap-2">
        <span className="font-mono text-lg text-foreground">
          {listing.priceCents !== null ? formatCents(listing.priceCents) : "Pregunta"}
        </span>
        {struck !== null && (
          <span className="font-mono text-sm text-muted-foreground line-through">
            {formatCents(struck)}
          </span>
        )}
      </span>
    </div>
  );
}
