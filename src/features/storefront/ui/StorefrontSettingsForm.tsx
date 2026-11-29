"use client";

import { ExternalLink, Loader2, Save, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useStock } from "@/entities/inventory";
import { productDisplayName, useProducts } from "@/entities/product";
import {
  PUBLISH_MODE_LABELS,
  PUBLISH_MODES,
  type PublishMode,
  type Storefront,
  type StorefrontItem,
} from "@/entities/storefront";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { saveStorefront } from "../api/storefront";

type ItemDraft = { published: boolean; price: string };

/**
 * Tienda de la ubicación activa (D-12.4): abrir o cerrar, nombre en el enlace (puntos), WhatsApp, mensaje,
 * qué se publica y su precio de vitrina (vacío = el público del catálogo). Nunca se publica costo
 * ni precio a punto.
 */
export function StorefrontSettingsForm({
  workspaceId,
  workspaceSlug,
  locationId,
  locationName,
  atMain,
  storefront,
}: {
  workspaceId: string;
  workspaceSlug: string;
  locationId: string;
  locationName: string;
  atMain: boolean;
  storefront: Storefront | null;
}) {
  const { isOffline } = useNetworkStatus();
  const { products } = useProducts(workspaceId);
  const { stock } = useStock(workspaceId, locationId);
  const [title, setTitle] = useState(storefront?.title ?? locationName);
  const [isOpen, setIsOpen] = useState(storefront?.isOpen ?? false);
  const [branchSlug, setBranchSlug] = useState(storefront?.branchSlug ?? "");
  const [whatsapp, setWhatsapp] = useState(storefront?.whatsapp ?? "");
  const [message, setMessage] = useState(storefront?.message ?? "");
  const [mode, setMode] = useState<PublishMode>(storefront?.publishMode ?? "all");
  const [items, setItems] = useState<Record<string, ItemDraft>>(() =>
    Object.fromEntries(
      Object.entries(storefront?.items ?? {}).map(([id, item]) => [
        id,
        { published: item.published, price: centsToInput(item.priceCents) },
      ]),
    ),
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const here = new Map<string, number>();
  for (const row of stock) {
    if (row.condition === "good" || row.condition === "detail") {
      here.set(row.productId, (here.get(row.productId) ?? 0) + row.qty);
    }
  }
  // Lo que el catálogo ocultó (Ajustes 2) no se puede publicar aquí: va al final, apagado.
  const active = products.filter((product) => !product.archivedAt);
  const hiddenInCatalog = active.filter((product) => !product.onlineVisible).length;
  const matched = active
    .filter((product) =>
      search.trim()
        ? matchesSearch(search, [productDisplayName(product), ...product.barcodes])
        : true,
    )
    .sort(
      (a, b) =>
        Number(b.onlineVisible) - Number(a.onlineVisible) ||
        (here.get(b.id) ?? 0) - (here.get(a.id) ?? 0),
    );
  const rows = matched.slice(0, 60);
  const markable = matched.filter((product) => product.onlineVisible);

  const publishedOf = (productId: string) =>
    items[productId]?.published ?? (mode === "all" ? true : false);
  const priceError = Object.values(items).some(
    (item) => item.price.trim() !== "" && Number.isNaN(parsePesosInput(item.price) ?? NaN),
  );
  const slugValid = atMain || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branchSlug.trim());
  const ready = title.trim().length > 0 && slugValid && !priceError;
  const address = atMain ? `/${workspaceSlug}` : `/${workspaceSlug}/p/${branchSlug.trim() || "…"}`;

  function patch(productId: string, fields: Partial<ItemDraft>) {
    setItems((current) => ({
      ...current,
      [productId]: {
        published: current[productId]?.published ?? publishedOf(productId),
        price: current[productId]?.price ?? "",
        ...fields,
      },
    }));
  }

  /** Marca o desmarca de un jalón todo lo que coincide con la búsqueda (no sólo los 60 visibles). */
  function markAll(published: boolean) {
    setItems((current) => {
      const next = { ...current };
      for (const product of markable) {
        next[product.id] = { published, price: current[product.id]?.price ?? "" };
      }
      return next;
    });
  }

  async function submit() {
    if (!ready) return;
    const payload: Record<string, StorefrontItem> = {};
    for (const [productId, item] of Object.entries(items)) {
      const cents = item.price.trim() ? parsePesosInput(item.price) : null;
      payload[productId] = { published: item.published, priceCents: cents };
    }
    setBusy(true);
    try {
      await saveStorefront(workspaceId, {
        locationId,
        title: title.trim(),
        branchSlug: atMain ? null : branchSlug.trim(),
        isOpen,
        whatsapp: whatsapp.trim() || null,
        message: message.trim() || null,
        publishMode: mode,
        items: payload,
      });
      toast.success(isOpen ? "Tienda guardada y abierta" : "Tienda guardada (cerrada)");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la tienda");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col">
          <span className="font-medium text-foreground">
            {isOpen ? "Tienda abierta" : "Tienda cerrada"}
          </span>
          <span className="text-sm text-muted-foreground">
            {isOpen ? "Cualquiera con el enlace puede pedir." : "Nadie puede levantar tickets."}
          </span>
        </div>
        <Switch checked={isOpen} onCheckedChange={setIsOpen} aria-label="Abrir la tienda" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="store-title">Nombre de la tienda</Label>
          <Input
            id="store-title"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        {!atMain && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="store-slug">Nombre en el enlace</Label>
            <div className="flex items-center rounded-md border border-input bg-transparent focus-within:ring-[3px] focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive">
              <span className="shrink-0 pl-3 font-mono text-sm text-muted-foreground">/p/</span>
              <Input
                id="store-slug"
                value={branchSlug}
                maxLength={40}
                placeholder="punto-centro"
                className="border-0 pl-0.5 font-mono shadow-none focus-visible:ring-0"
                aria-invalid={!slugValid}
                aria-describedby="store-slug-help"
                onChange={(event) =>
                  setBranchSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"))
                }
              />
            </div>
            <p id="store-slug-help" className="text-xs text-muted-foreground">
              Es parte del enlace web de la tienda, no la dirección física del punto. Minúsculas,
              números y guiones.
            </p>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="store-whatsapp">WhatsApp de la tienda</Label>
          <Input
            id="store-whatsapp"
            type="tel"
            inputMode="tel"
            value={whatsapp}
            maxLength={20}
            onChange={(event) => setWhatsapp(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="store-mode">Qué se publica</Label>
          <Select value={mode} onValueChange={(next) => setMode(next as PublishMode)}>
            <SelectTrigger id="store-mode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PUBLISH_MODES.map((option) => (
                <SelectItem key={option} value={option}>
                  {PUBLISH_MODE_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="store-message">Mensaje (horario, entregas…)</Label>
        <Textarea
          id="store-message"
          value={message}
          maxLength={500}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        Enlace de la tienda: <span className="font-mono text-foreground">{address}</span>
        {storefront?.isOpen && (
          <a
            href={address}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary-text underline-offset-4 hover:underline"
          >
            Ver tienda
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Productos</h2>
        <p className="text-xs text-muted-foreground">
          Sólo se muestra lo que hay aquí en buen estado o con detalle. Precio vacío = el público
          del catálogo. Lo que se vende en línea o no se decide en el catálogo para todas las
          tiendas; aquí eliges cuáles de esos muestra ésta.
          {hiddenInCatalog > 0 && (
            <>
              {" "}
              <span className="font-mono">{hiddenInCatalog}</span>{" "}
              {hiddenInCatalog === 1 ? "producto está oculto" : "productos están ocultos"} en el
              catálogo.
            </>
          )}
        </p>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar producto"
            className="pl-9"
            aria-label="Buscar producto"
          />
        </div>
        {markable.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => markAll(true)}>
              {`Marcar ${search.trim() ? "los que coinciden" : "todos"} (${markable.length})`}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => markAll(false)}>
              Desmarcar {search.trim() ? "los que coinciden" : "todos"}
            </Button>
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {rows.map((product) => {
            const qty = here.get(product.id) ?? 0;
            const draft = items[product.id];
            return (
              <li
                key={product.id}
                className="grid grid-cols-[auto_1fr_7rem] items-center gap-3 rounded-lg border border-border bg-card p-2"
              >
                <Checkbox
                  disabled={!product.onlineVisible}
                  checked={product.onlineVisible && publishedOf(product.id)}
                  onCheckedChange={(checked) => patch(product.id, { published: checked === true })}
                  aria-label={`Publicar ${productDisplayName(product)}`}
                />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm text-foreground">
                    {productDisplayName(product)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {!product.onlineVisible && <>Oculto en el catálogo · </>}
                    Hay <span className="font-mono">{qty}</span>
                    {product.publicPriceCents !== null && (
                      <>
                        {" "}
                        · público{" "}
                        <span className="font-mono">{formatCents(product.publicPriceCents)}</span>
                      </>
                    )}
                  </span>
                </div>
                <Input
                  inputMode="decimal"
                  className="font-mono"
                  placeholder={centsToInput(product.publicPriceCents) || "0.00"}
                  aria-label={`Precio de vitrina de ${productDisplayName(product)}`}
                  value={draft?.price ?? ""}
                  onChange={(event) => patch(product.id, { price: event.target.value })}
                />
              </li>
            );
          })}
        </ul>
        {matched.length > rows.length && (
          <p className="text-xs text-muted-foreground">
            Se muestran {rows.length} de {matched.length}; busca para ver el resto.
          </p>
        )}
      </section>

      <div className="flex justify-end border-t border-border pt-4">
        <Button onClick={() => void submit()} disabled={busy || isOffline || !ready}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar tienda
        </Button>
      </div>
    </div>
  );
}
