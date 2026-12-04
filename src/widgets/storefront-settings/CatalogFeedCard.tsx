"use client";

import { ChevronDown, Loader2, ListChecks, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { fetchFeedSummary } from "@/features/storefront";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { CustomDomainNote } from "@/shared/ui/custom-domain-note";
import { LinkRow } from "./StoreLinks";

type Summary = Awaited<ReturnType<typeof fetchFeedSummary>>;

const PLATFORMS = [
  {
    title: "Facebook e Instagram",
    body: "En Meta Business Suite → Commerce Manager, crea un catálogo de comercio electrónico y agrega productos con «Fuente de datos» → «Feed programado». Pega la dirección y elige que se actualice cada hora o cada día. Tu tienda y las etiquetas de productos usan ese catálogo; el botón de compra lleva a tu tienda de Runa.",
  },
  {
    title: "WhatsApp Business",
    body: "En la app: Herramientas → Catálogo → «Conectar un catálogo de Meta» y elige el que creaste arriba. Meta revisa los productos antes de mostrarlos.",
  },
  {
    title: "Google",
    body: "En Google Merchant Center, agrega tu dominio, luego Productos → Agregar productos → «Archivo en una URL» y pega la dirección. Tus productos salen gratis en Google Shopping.",
  },
];

/**
 * "Tu catálogo en otras plataformas" (Fase 23, D-23.8): la dirección del archivo que leen Meta y
 * Google, cuánto sale y los pasos para conectarlo. Sólo con dominio propio (D-23.1).
 */
export function CatalogFeedCard({
  workspaceId,
  locationId,
  domainOrigins,
  branchSlug,
  atMain,
}: {
  workspaceId: string;
  locationId: string;
  domainOrigins: string[];
  branchSlug: string | null;
  atMain: boolean;
}) {
  const { isOffline } = useNetworkStatus();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const ready = atMain || branchSlug !== null;
  const path = `${branchSlug ? `/p/${branchSlug}` : ""}/catalogo.xml`;

  async function check() {
    setBusy(true);
    try {
      setSummary(await fetchFeedSummary({ workspaceId, locationId }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo revisar el catálogo");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-start gap-2.5">
        <Share2 className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-medium text-foreground">Tu catálogo en otras plataformas</h2>
          <p className="text-xs text-muted-foreground">
            Facebook, Instagram, el catálogo de WhatsApp Business y Google leen tus productos desde
            una dirección. Cambias un precio o se acaba algo aquí y en la siguiente lectura cambia
            allá, sin capturar nada dos veces.
          </p>
        </div>
      </header>

      {domainOrigins.length === 0 ? (
        <CustomDomainNote>
          Necesitas tu propio dominio: Meta y Google piden comprobar que la tienda es tuya.
        </CustomDomainNote>
      ) : !ready ? (
        <p className="text-xs text-muted-foreground">
          Guarda primero el enlace de la tienda de este punto: el catálogo vive junto a ella.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {domainOrigins.map((domain) => (
              <LinkRow key={domain} label="Dirección del catálogo" url={`${domain}${path}`} />
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              onClick={() => void check()}
              disabled={busy || isOffline}
            >
              {busy ? <Loader2 className="animate-spin" /> : <ListChecks />}
              Revisar qué sale
            </Button>
            {summary && (
              <p className="text-xs text-muted-foreground">
                {!summary.isOpen ? (
                  "La tienda está cerrada: el catálogo sale vacío y las plataformas quitan tus productos."
                ) : (
                  <>
                    Salen <span className="font-mono text-foreground">{summary.included}</span>{" "}
                    productos.
                    {summary.noPrice > 0 && (
                      <>
                        {" "}
                        <span className="font-mono text-foreground">{summary.noPrice}</span> sin
                        precio («Pregunta») no salen.
                      </>
                    )}
                    {summary.noImage > 0 && (
                      <>
                        {" "}
                        <span className="font-mono text-foreground">{summary.noImage}</span> sin
                        foto no salen.
                      </>
                    )}
                    {(summary.noPrice > 0 || summary.noImage > 0) &&
                      " Meta y Google los rechazan: ponles precio y foto para que aparezcan."}
                  </>
                )}
              </p>
            )}
          </div>
        </>
      )}

      <button
        type="button"
        className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
        onClick={() => setHelp((value) => !value)}
        aria-expanded={help}
      >
        Cómo conectarlo
        <ChevronDown className={cn("size-4 transition-transform", help && "rotate-180")} />
      </button>
      {help && (
        <ol className="flex flex-col gap-3">
          {PLATFORMS.map((step, index) => (
            <li key={step.title} className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted font-mono text-[10px] text-foreground">
                {index + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="text-xs font-medium text-foreground">{step.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
