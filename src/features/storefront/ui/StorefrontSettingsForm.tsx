"use client";

import { ExternalLink, Globe, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS } from "@/entities/inventory";
import {
  BRANCH_SLUG_PATTERN,
  DEFAULT_STOREFRONT_CONDITIONS,
  normalizeDomainPath,
  PUBLISH_MODE_LABELS,
  PUBLISH_MODES,
  RESERVED_DOMAIN_PATHS,
  STOREFRONT_CONDITIONS,
  type PublishMode,
  type Storefront,
  type StorefrontCondition,
} from "@/entities/storefront";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { CustomDomainNote } from "@/shared/ui/custom-domain-note";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { saveStorefront } from "../api/storefront";

/**
 * Tienda de la ubicación activa (D-12.4): abrir o cerrar, nombre en el enlace (puntos), WhatsApp,
 * mensaje, qué calidades ofrece por defecto y el modo de publicar. Qué producto sale ya no se
 * elige aquí: cada lugar lo marca en su Existencias, por calidad y junto al precio (Ajustes 9).
 * Nunca se publica costo ni precio a punto. En la principal con dominio propio, también la ruta de
 * la tienda en ese dominio (`src/proxy.ts`).
 */
export function StorefrontSettingsForm({
  workspaceId,
  workspaceSlug,
  locationId,
  locationName,
  atMain,
  hasDomain,
  storefront,
}: {
  workspaceId: string;
  workspaceSlug: string;
  locationId: string;
  locationName: string;
  atMain: boolean;
  /** La bodega tiene dominio propio activo: en la principal se explica qué ve y se elige la ruta. */
  hasDomain: boolean;
  storefront: Storefront | null;
}) {
  const { isOffline } = useNetworkStatus();
  const productsHref = `/${workspaceSlug}/existencias`;
  const [title, setTitle] = useState(storefront?.title ?? locationName);
  const [isOpen, setIsOpen] = useState(storefront?.isOpen ?? false);
  const [branchSlug, setBranchSlug] = useState(storefront?.branchSlug ?? "");
  const [domainPathText, setDomainPathText] = useState(storefront?.domainPath ?? "");
  const [whatsapp, setWhatsapp] = useState(storefront?.whatsapp ?? "");
  const [message, setMessage] = useState(storefront?.message ?? "");
  const [mode, setMode] = useState<PublishMode>(storefront?.publishMode ?? "all");
  const [conditions, setConditions] = useState<StorefrontCondition[]>(
    storefront?.conditions ?? DEFAULT_STOREFRONT_CONDITIONS,
  );
  const [busy, setBusy] = useState(false);
  const [confirmPath, setConfirmPath] = useState(false);
  const slugValid = atMain || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branchSlug.trim());
  const domainPath = atMain ? normalizeDomainPath(domainPathText) : null;
  const domainPathError =
    domainPath === null
      ? null
      : !BRANCH_SLUG_PATTERN.test(domainPath)
        ? "Sólo minúsculas, números y guiones."
        : RESERVED_DOMAIN_PATHS.includes(domainPath)
          ? "Esa ruta ya la usa el sistema. Prueba con otra, por ejemplo «tienda»."
          : null;
  const ready =
    title.trim().length > 0 && slugValid && conditions.length > 0 && domainPathError === null;
  const showDomain = atMain && hasDomain;
  // Cambiar o quitar la ruta guardada deja sin tienda los enlaces que ya se compartieron con ella
  // (`dominio/{ruta}` vuelve a ser la pantalla del panel): se avisa antes de guardar.
  const savedPath = atMain ? (storefront?.domainPath ?? null) : null;
  const pathChanged = savedPath !== null && domainPath !== savedPath;
  const address = atMain ? `/${workspaceSlug}` : `/${workspaceSlug}/p/${branchSlug.trim() || "…"}`;

  function toggleCondition(condition: StorefrontCondition, on: boolean) {
    setConditions((current) =>
      STOREFRONT_CONDITIONS.filter((option) =>
        option === condition ? on : current.includes(option),
      ),
    );
  }

  function requestSubmit() {
    if (!ready) return;
    if (pathChanged) setConfirmPath(true);
    else void submit();
  }

  async function submit() {
    if (!ready) return;
    setConfirmPath(false);
    setBusy(true);
    try {
      await saveStorefront(workspaceId, {
        locationId,
        title: title.trim(),
        branchSlug: atMain ? null : branchSlug.trim(),
        isOpen,
        domainPath,
        whatsapp: whatsapp.trim() || null,
        message: message.trim() || null,
        publishMode: mode,
        conditions,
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
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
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
        {atMain && (
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            {!hasDomain && (
              <CustomDomainNote className="text-xs">
                Con dominio propio, tu tienda vive en tu dirección (por ejemplo tunegocio.mx) con tu
                marca y, si quieres, en una ruta propia.
              </CustomDomainNote>
            )}
            <div className="flex max-w-sm flex-col gap-1.5">
              <Label htmlFor="store-domain-path">Ruta en tu dominio (opcional)</Label>
              <div className="flex items-center rounded-md border border-input bg-transparent focus-within:ring-[3px] focus-within:ring-ring/50 has-[:disabled]:opacity-50 has-[[aria-invalid=true]]:border-destructive">
                <span className="shrink-0 pl-3 font-mono text-sm text-muted-foreground">/</span>
                <Input
                  id="store-domain-path"
                  value={domainPathText}
                  maxLength={40}
                  placeholder="tienda"
                  disabled={!hasDomain}
                  className="border-0 pl-0.5 font-mono shadow-none focus-visible:ring-0"
                  aria-invalid={domainPathError !== null}
                  aria-describedby="store-domain-path-help"
                  onChange={(event) =>
                    setDomainPathText(event.target.value.toLowerCase().replace(/\s+/g, "-"))
                  }
                />
              </div>
              <p id="store-domain-path-help" className="text-xs text-muted-foreground">
                {domainPathError ??
                  "Vacío, la tienda es la página de inicio de tu dominio. Con una ruta (por ejemplo «tienda»), la tienda vive ahí y tu dominio sin ruta abre siempre el inicio de sesión."}
              </p>
            </div>
            {showDomain && (
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <Globe className="mt-0.5 size-3.5 shrink-0 text-primary-text" aria-hidden />
                <span>
                  {domainPath
                    ? `Tu dominio abre en el inicio de sesión de tu equipo y la tienda vive en /${domainPath}${isOpen ? "." : " (con el aviso de cerrada mientras esté apagada)."}`
                    : isOpen
                      ? "Encendida, tu dominio abre en la tienda y es pública: tu equipo entra con «Iniciar sesión», arriba a la derecha, o en /login."
                      : "Apagada, tu dominio abre directo en el inicio de sesión de tu equipo. Al encenderla, el dominio muestra la tienda y tu equipo entra con «Iniciar sesión»."}
                </span>
              </p>
            )}
          </div>
        )}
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
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-foreground">Qué calidades ofrece</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {STOREFRONT_CONDITIONS.map((condition) => (
            <label key={condition} className="flex items-center gap-2 text-sm text-foreground">
              <Checkbox
                checked={conditions.includes(condition)}
                onCheckedChange={(checked) => toggleCondition(condition, checked === true)}
              />
              {CONDITION_LABELS[condition]}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {conditions.length === 0
            ? "Elige al menos una."
            : "Cada calidad sale como un artículo aparte, con su precio. Es lo de por defecto: lo que prendas o apagues en Existencias manda. Lo que está en reparación nunca sale."}
        </p>
      </fieldset>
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

      <section className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-muted/40 p-3">
        <h2 className="text-sm font-medium text-foreground">Productos</h2>
        <p className="text-xs text-muted-foreground">
          Qué sale y a qué precio se decide en{" "}
          <Link
            href={productsHref}
            className="text-primary-text underline-offset-4 hover:underline"
          >
            Existencias
          </Link>
          , por producto y calidad, con el interruptor «En línea»:{" "}
          {mode === "all"
            ? "con «Todo lo que hay en existencia», sale todo lo que no hayas apagado."
            : "con «Sólo lo que yo elija», sale sólo lo que prendas."}{" "}
          El precio es el de esa calidad en Existencias (sin él,{" "}
          {atMain ? "el directo o el público del catálogo" : "el público del catálogo"}), así la
          tienda y la venta dicen lo mismo.
        </p>
      </section>

      <div className="flex justify-end border-t border-border pt-4">
        <Button onClick={requestSubmit} disabled={busy || isOffline || !ready}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar tienda
        </Button>
      </div>

      <AlertDialog open={confirmPath} onOpenChange={setConfirmPath}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {domainPath ? `¿Cambiar la ruta a /${domainPath}?` : "¿Quitar la ruta de la tienda?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Los enlaces que ya compartiste con /{savedPath} dejarán de llevar a la tienda.{" "}
              {domainPath
                ? `Desde ahora la tienda estará en /${domainPath}.`
                : "La tienda volverá a la página de inicio de tu dominio mientras esté abierta."}{" "}
              Los pedidos que ya se hicieron y su seguimiento no cambian.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void submit()}>
              {domainPath ? "Cambiar ruta" : "Quitar ruta"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
