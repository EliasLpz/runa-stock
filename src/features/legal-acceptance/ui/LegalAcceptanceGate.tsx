"use client";

import { ScrollText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { acceptLegalTerms, useUserProfile } from "@/entities/user";
import {
  LEGAL_TERMS_VERSION,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalSection,
} from "@/shared/lib/legal-content";
import { Button } from "@/shared/ui/button";
import { logger } from "@/shared/lib/logger";

// Umbral en píxeles: cuenta como "llegó al final" un poco antes del borde exacto,
// para no penalizar el redondeo de sub-pixel del navegador en pantallas de alta densidad.
const BOTTOM_THRESHOLD_PX = 24;

function LegalSectionBlock({ section }: { section: LegalSection }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold tracking-tight text-foreground">{section.title}</h3>
      {section.body.map((paragraph, index) => (
        <p key={index} className="text-sm leading-relaxed text-muted-foreground">
          {paragraph}
        </p>
      ))}
    </section>
  );
}

/**
 * Capa de pantalla completa que exige aceptar la versión vigente (`LEGAL_TERMS_VERSION`) antes de
 * usar el panel. Compara la versión, no sólo la fecha: subir la versión vuelve a pedir aceptación.
 * Se monta una vez en el layout privado, encima de todo.
 */
export function LegalAcceptanceGate({ userId }: { userId: string }) {
  const { profile, isLoading } = useUserProfile(userId);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  const visible =
    !isLoading && Boolean(profile) && profile?.legalAcceptedVersion !== LEGAL_TERMS_VERSION;

  // Si el contenido cabe entero sin necesitar scroll (monitor muy alto), no hay barra que
  // recorrer: se habilita el botón directo en vez de dejarlo bloqueado para siempre.
  useEffect(() => {
    if (!visible) return;
    const el = contentRef.current;
    if (el && el.scrollHeight <= el.clientHeight) {
      setHasReachedEnd(true);
      setScrollProgress(100);
    }
  }, [visible]);

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const progress = maxScroll > 0 ? Math.min((el.scrollTop / maxScroll) * 100, 100) : 100;
    setScrollProgress(progress);
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - BOTTOM_THRESHOLD_PX) {
      setHasReachedEnd(true);
    }
  }

  async function handleAccept() {
    setIsAccepting(true);
    try {
      await acceptLegalTerms(userId, LEGAL_TERMS_VERSION);
    } catch (error) {
      logger.actionError("LegalAcceptanceGate.handleAccept", error);
      toast.error("No se pudo registrar tu aceptación. Intenta de nuevo.");
      setIsAccepting(false);
    }
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/95 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
      <div className="flex max-h-[85svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-border px-6 py-4">
          <ScrollText className="size-4.5 shrink-0 text-primary-text" aria-hidden />
          <div className="flex flex-col">
            <span className="font-mono text-sm font-semibold text-foreground">
              Antes de continuar
            </span>
            <span className="text-xs text-muted-foreground">
              Lee y acepta los Términos y el Aviso de Privacidad de Runa Stock.
            </span>
          </div>
        </div>

        <div className="h-1 w-full bg-secondary">
          <div
            className="h-full bg-primary transition-[width] duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        <div
          ref={contentRef}
          onScroll={handleScroll}
          className="flex flex-col gap-7 overflow-y-auto px-6 py-6"
        >
          <div className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <ScrollText className="size-4 text-primary-text" />
              Términos y condiciones
            </h2>
            <p className="text-xs text-muted-foreground">
              También disponibles en cualquier momento en{" "}
              <span className="font-mono text-muted-foreground">/legal/terminos</span>.
            </p>
          </div>
          {TERMS_SECTIONS.map((section) => (
            <LegalSectionBlock key={section.title} section={section} />
          ))}

          <div className="flex flex-col gap-2 border-t border-border pt-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <ScrollText className="size-4 text-primary-text" />
              Política de privacidad
            </h2>
            <p className="text-xs text-muted-foreground">
              También disponible en cualquier momento en{" "}
              <span className="font-mono text-muted-foreground">/legal/privacidad</span>.
            </p>
          </div>
          {PRIVACY_SECTIONS.map((section) => (
            <LegalSectionBlock key={section.title} section={section} />
          ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-border bg-background/50 px-6 py-4">
          {!hasReachedEnd && (
            <p className="text-xs text-muted-foreground">
              Desplázate hasta el final del documento para habilitar el botón.
            </p>
          )}
          <Button
            type="button"
            disabled={!hasReachedEnd || isAccepting}
            onClick={handleAccept}
            className="w-full"
          >
            Acepto los Términos y el Aviso de Privacidad
          </Button>
        </div>
      </div>
    </div>
  );
}
