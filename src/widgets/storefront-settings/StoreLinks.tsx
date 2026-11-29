"use client";

import { Check, Copy, ExternalLink, Link2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useWorkspaceDomains } from "@/entities/domain";
import { Button } from "@/shared/ui/button";

/** Origen de la plataforma: el de la configuración o, sin él, el del navegador. */
function platformOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  return typeof window === "undefined" ? "" : window.location.origin;
}

const subscribeNothing = () => () => {};

/**
 * Enlaces de la tienda listos para copiar y mandar por WhatsApp: el de la plataforma y, si la
 * bodega tiene dominio propio activo, el de su dominio (Fase 14). Los dos llevan a la misma tienda.
 * Se enseñan desde antes de guardar la tienda por primera vez, para que se sepa cuál será.
 */
export function StoreLinks({
  workspaceId,
  workspaceSlug,
  atMain,
  branchSlug,
  isOpen,
}: {
  workspaceId: string;
  workspaceSlug: string;
  atMain: boolean;
  /** Dirección del punto dentro de la bodega (`/p/{branchSlug}`); `null` en la principal. */
  branchSlug: string | null;
  /** `null`: la tienda todavía no se guarda. */
  isOpen: boolean | null;
}) {
  const hosts = useWorkspaceDomains(workspaceId);
  const origin = useSyncExternalStore(subscribeNothing, platformOrigin, () => "");

  if (!atMain && !branchSlug) {
    return (
      <section className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-4">
        <Link2 className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <p className="text-sm text-muted-foreground">
          Elige abajo el nombre en el enlace de la tienda de este punto y guarda: aquí aparece el
          enlace completo para copiarlo.
        </p>
      </section>
    );
  }

  const branchPath = branchSlug ? `/p/${branchSlug}` : "";
  const links = [
    { label: "Enlace de la plataforma", url: `${origin}/${workspaceSlug}${branchPath}` },
    ...hosts.map((host) => ({
      label: "Tu dominio",
      url: `https://${host}${branchPath || "/"}`,
    })),
  ];

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-start gap-2.5">
        <Link2 className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-medium text-foreground">Enlaces de tu tienda</h2>
          <p className="text-xs text-muted-foreground">
            {isOpen === null
              ? "Así quedará tu tienda. Guarda la configuración de abajo para que el enlace funcione."
              : isOpen
                ? "Cópialos y compártelos: WhatsApp, redes, tarjetas."
                : "La tienda está cerrada: quien abra el enlace verá que no está disponible."}
          </p>
        </div>
      </header>
      <ul className="flex flex-col gap-2">
        {links.map((link) => (
          <LinkRow key={link.url} label={link.label} url={link.url} />
        ))}
      </ul>
      {hosts.length === 0 && (
        <p className="text-xs text-muted-foreground">
          ¿Quieres tu propio dominio (por ejemplo, tunegocio.com)? Pídelo a soporte y aparecerá aquí
          cuando esté activo.
        </p>
      )}
    </section>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Enlace copiado");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("No se pudo copiar. Selecciónalo y cópialo a mano.");
    }
  }

  return (
    <li className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate rounded-md border border-border bg-muted/50 px-3 py-2 font-mono text-sm text-foreground select-all">
          {url}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void copy()}
          aria-label={`Copiar ${label.toLowerCase()}`}
          title="Copiar"
        >
          {copied ? <Check /> : <Copy />}
        </Button>
        <Button asChild variant="ghost" size="icon" title="Abrir">
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir la tienda">
            <ExternalLink />
          </a>
        </Button>
      </div>
    </li>
  );
}
