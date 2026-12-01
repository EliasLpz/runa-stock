"use client";

import { AlertTriangle, Info, Loader2, Plus, Save, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  parseTheme,
  themeVars,
  themeWarnings,
  type ThemeVars,
  type WorkspaceLabels,
  type WorkspaceTheme,
} from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { normalizeHex } from "@/shared/lib/contrast";
import { formatCents } from "@/shared/lib/format";
import { urlsToGallery, type GalleryItem } from "@/shared/lib/gallery";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ImageGalleryField } from "@/shared/ui/image-gallery-field";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  deleteAppIcons,
  deleteBrandLogo,
  fetchCurrentLogo,
  saveBrand,
  uploadAppIcons,
  uploadBrandLogo,
  uploadFlatLogo,
} from "../api/branding";
import { AppIconSection, useGeneratedPreviews, type AppIconDraft } from "./AppIconSection";
import { DomainExtrasSection } from "./DomainExtrasSection";
import { SharePreviewSection } from "./SharePreviewSection";

type ColorKey = "primary" | "secondary" | "accent";

const COLOR_FIELDS: { key: ColorKey; label: string; hint: string; fallback: string }[] = [
  {
    key: "primary",
    label: "Color principal",
    hint: "Botones, enlaces y lo seleccionado.",
    fallback: "#0f766e",
  },
  {
    key: "secondary",
    label: "Color secundario",
    hint: "Botones secundarios y gráficas.",
    fallback: "#64748b",
  },
  {
    key: "accent",
    label: "Color de acento",
    hint: "Al pasar el dedo o el mouse.",
    fallback: "#f59e0b",
  },
];

function ColorField({
  id,
  label,
  hint,
  fallback,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  fallback: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const normal = value.trim() ? normalizeHex(value) : null;
  const invalid = value.trim() !== "" && normal === null;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`Elegir ${label.toLowerCase()}`}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
          value={normal ?? fallback}
          onChange={(event) => onChange(event.target.value)}
        />
        <Input
          id={id}
          className="font-mono"
          placeholder="Como Runa Stock"
          maxLength={7}
          aria-invalid={invalid}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {value && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Quitar ${label.toLowerCase()}`}
            onClick={() => onChange("")}
          >
            <X />
          </Button>
        )}
      </div>
      <p className={`text-xs ${invalid ? "text-destructive" : "text-muted-foreground"}`}>
        {invalid ? "Escribe un color como #0f766e." : hint}
      </p>
    </div>
  );
}

/** Vista previa en vivo de un esquema: el panel y la tienda con los tokens del borrador. */
function Preview({
  scheme,
  vars,
  logo,
  businessName,
  branchLabel,
}: {
  scheme: "light" | "dark";
  vars: ThemeVars;
  logo: string | null;
  businessName: string;
  branchLabel: string;
}) {
  return (
    <div
      className={`${scheme} flex flex-col gap-3 rounded-xl border border-border bg-background p-3 text-foreground`}
      style={vars as React.CSSProperties}
    >
      <p className="text-xs font-medium text-muted-foreground">
        {scheme === "light" ? "Claro" : "Oscuro"}
      </p>
      <div className="flex gap-3 rounded-lg border border-border bg-card p-3">
        <ul className="flex w-28 shrink-0 flex-col gap-1 text-sm">
          <li className="rounded-md bg-accent px-2 py-1 text-accent-foreground">Ventas</li>
          <li className="px-2 py-1 text-muted-foreground">Catálogo</li>
          <li className="px-2 py-1 text-muted-foreground">{branchLabel}</li>
        </ul>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-sm text-foreground">
            Venta <span className="font-mono">V-0042</span> ·{" "}
            <span className="text-primary-text underline underline-offset-4">ver nota</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="button" tabIndex={-1}>
              Cobrar
            </Button>
            <Button size="sm" type="button" variant="secondary" tabIndex={-1}>
              Cotizar
            </Button>
            <Badge variant="outline">Pagada</Badge>
          </div>
          <div className="flex h-10 items-end gap-1" aria-hidden>
            {["bg-chart-1 h-full", "bg-chart-2 h-2/3", "bg-chart-3 h-1/3", "bg-chart-1 h-1/2"].map(
              (bar) => (
                <span key={bar} className={`w-4 rounded-sm ${bar}`} />
              ),
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-2">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local o de Storage
            <img src={logo} alt="" className="h-8 w-auto object-contain" />
          ) : null}
          <span className="font-medium text-foreground">{businessName}</span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-md border border-border p-2">
          <div className="flex flex-col">
            <span className="text-sm text-foreground">Producto de ejemplo</span>
            <span className="font-mono text-sm text-primary-text">{formatCents(12000)}</span>
          </div>
          <Button size="sm" type="button" tabIndex={-1}>
            <Plus />
            Agregar
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Marca de la bodega (Fase 13): colores, logo y cómo se llaman los puntos, con vista previa en
 * vivo en claro y oscuro; la app del dominio (1.2.0) y lo que se ve al compartir el enlace (1.2.3). El contraste AA avisa y no bloquea (D-13.3). El esquema claro u oscuro
 * de la tienda se elige en Tienda en línea (Ajustes 10, `StorefrontSchemeCard`): aquí se guarda
 * tal como esté.
 */
export function BrandingForm({
  workspaceId,
  businessName,
  theme,
  labels,
  shareLink,
  hasDomain,
}: {
  workspaceId: string;
  businessName: string;
  theme: WorkspaceTheme;
  labels: WorkspaceLabels;
  /** Enlace que comparte la bodega, sin protocolo (dominio propio o `plataforma/{enlace}`). */
  shareLink: string;
  /** Tiene dominio propio activo: la app instalable sólo aplica ahí (1.2.5). */
  hasDomain: boolean;
}) {
  const { isOffline } = useNetworkStatus();
  const [colors, setColors] = useState<Record<ColorKey, string>>({
    primary: theme.primary ?? "",
    secondary: theme.secondary ?? "",
    accent: theme.accent ?? "",
  });
  const [logo, setLogo] = useState<GalleryItem[]>(
    urlsToGallery(theme.logoUrl ? [theme.logoUrl] : []),
  );
  const [appIcon, setAppIcon] = useState<AppIconDraft>(
    theme.appIcon ? { kind: "saved", icon: theme.appIcon } : { kind: "none" },
  );
  const [appName, setAppName] = useState(theme.appName ?? "");
  const [shareDescription, setShareDescription] = useState(theme.shareDescription ?? "");
  const generated = useGeneratedPreviews(appIcon);
  const [singular, setSingular] = useState(labels.branchSingular ?? "");
  const [plural, setPlural] = useState(labels.branchPlural ?? "");
  const [busy, setBusy] = useState(false);

  const invalid = Object.values(colors).some(
    (value) => value.trim() !== "" && normalizeHex(value) === null,
  );
  const logoItem = logo[0] ?? null;
  const logoPreview = logoItem ? (logoItem.kind === "url" ? logoItem.url : logoItem.preview) : null;
  const draft = parseTheme({
    primary: normalizeHex(colors.primary),
    secondary: normalizeHex(colors.secondary),
    accent: normalizeHex(colors.accent),
    colorScheme: theme.colorScheme,
    logoUrl: logoItem?.kind === "url" ? logoItem.url : null,
    appName: appName.trim() || null,
    appIcon: appIcon.kind === "saved" ? appIcon.icon : null,
    shareDescription: shareDescription.trim() || null,
  });
  // Lo mismo que elige el servidor (`loadBrandMeta`): el ícono de la app y, si no hay, el logo.
  const shareImage =
    appIcon.kind === "saved"
      ? appIcon.icon.maskable512
      : appIcon.kind === "new"
        ? (generated?.round ?? null)
        : logoPreview;
  const vars = themeVars(draft);
  const warnings = themeWarnings(draft);
  const branchLabel = plural.trim() || "Puntos";

  async function submit() {
    if (invalid) return;
    setBusy(true);
    try {
      const logoUrl = logoItem
        ? logoItem.kind === "url"
          ? logoItem.url
          : await uploadBrandLogo(workspaceId, logoItem.file)
        : null;
      // Versión plana para correos y vista previa (1.2.4). Un logo de antes se aplana al guardar.
      const keepFlat = logoUrl !== null && logoUrl === theme.logoUrl && theme.logoFlatUrl !== null;
      const logoFlatUrl = !logoItem
        ? null
        : keepFlat
          ? theme.logoFlatUrl
          : await uploadFlatLogo(
              workspaceId,
              logoItem.kind === "file" ? logoItem.file : await fetchCurrentLogo(workspaceId),
            );
      const icon =
        appIcon.kind === "new"
          ? await uploadAppIcons(workspaceId, appIcon.generated)
          : appIcon.kind === "saved"
            ? appIcon.icon
            : null;
      await saveBrand(
        workspaceId,
        { ...draft, logoUrl, logoFlatUrl, appIcon: icon },
        { branchSingular: singular.trim() || null, branchPlural: plural.trim() || null },
      );
      if (theme.logoUrl && theme.logoUrl !== logoUrl) void deleteBrandLogo(theme.logoUrl);
      if (theme.logoFlatUrl && theme.logoFlatUrl !== logoFlatUrl) {
        void deleteBrandLogo(theme.logoFlatUrl);
      }
      if (theme.appIcon && theme.appIcon.icon512 !== icon?.icon512) deleteAppIcons(theme.appIcon);
      if (icon) setAppIcon({ kind: "saved", icon });
      toast.success("Marca guardada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la marca");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-6 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-foreground">Tu marca</h2>
          <p className="text-sm text-muted-foreground">
            Colores, logo y cómo llamas a tus puntos, en el panel y en la tienda en línea.
          </p>
        </div>
        <section className="grid gap-4 sm:grid-cols-3">
          {COLOR_FIELDS.map((field) => (
            <ColorField
              key={field.key}
              id={`brand-${field.key}`}
              label={field.label}
              hint={field.hint}
              fallback={field.fallback}
              value={colors[field.key]}
              onChange={(value) => setColors((current) => ({ ...current, [field.key]: value }))}
            />
          ))}
        </section>

        {warnings.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-lg border border-border bg-muted p-3 text-sm">
            {warnings.map((warning) => (
              <li key={warning.text} className="flex items-start gap-2 text-foreground">
                {warning.tone === "warning" ? (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                ) : (
                  <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                {warning.text}
              </li>
            ))}
          </ul>
        )}

        <section className="grid gap-3 lg:grid-cols-2">
          <Preview
            scheme="light"
            vars={vars.light}
            logo={logoPreview}
            businessName={businessName}
            branchLabel={branchLabel}
          />
          <Preview
            scheme="dark"
            vars={vars.dark}
            logo={logoPreview}
            businessName={businessName}
            branchLabel={branchLabel}
          />
          <p className="text-xs text-muted-foreground lg:col-span-2">
            Si la tienda en línea se ve clara, oscura o como la tenga el cliente se elige en Tienda
            en línea. El panel respeta lo que elija cada quien en su teléfono.
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label>Logo</Label>
            <ImageGalleryField
              value={logo}
              onChange={setLogo}
              max={1}
              hint="sale en la tienda en línea. PNG o WEBP con fondo transparente se ve mejor; en los correos y al compartir el enlace va sobre blanco (u oscuro si el logo es claro). "
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="brand-branch-singular">Cómo llamas a un punto</Label>
            <Input
              id="brand-branch-singular"
              placeholder="Punto"
              maxLength={30}
              value={singular}
              onChange={(event) => setSingular(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="brand-branch-plural">Y a varios</Label>
            <Input
              id="brand-branch-plural"
              placeholder="Puntos"
              maxLength={30}
              value={plural}
              onChange={(event) => setPlural(event.target.value)}
            />
          </div>
        </section>
      </section>

      <DomainExtrasSection hasDomain={hasDomain}>
        <AppIconSection
          businessName={businessName}
          draft={appIcon}
          generated={generated}
          onDraftChange={setAppIcon}
          appName={appName}
          onAppNameChange={setAppName}
          hasDomain={hasDomain}
          disabled={busy}
        />

        <SharePreviewSection
          businessName={businessName}
          description={shareDescription}
          onDescriptionChange={setShareDescription}
          image={shareImage}
          link={shareLink}
          hasDomain={hasDomain}
          disabled={busy}
        />
      </DomainExtrasSection>

      <div className="flex justify-end border-t border-border pt-4">
        <Button onClick={() => void submit()} disabled={busy || isOffline || invalid}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar marca
        </Button>
      </div>
    </div>
  );
}
