"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { readDismissal, saveDismissal, shouldOffer } from "../model/dismissal";
import { promptInstall, useInstallPrompt } from "../model/install-event";
import { installPlatform, isRunningStandalone } from "../model/platform";

/** Que el aviso no tape lo primero que se ve al entrar ni choque con la invitación a los avisos
 * push (sale a los 4 s). */
const SHOW_DELAY_MS = 7000;
const SPRING = { type: "spring", stiffness: 380, damping: 30 } as const;

interface DeviceState {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  /** Descartado en este dispositivo ("Ahora no" hace menos de dos semanas, o ya instalada). */
  hidden: boolean;
}

interface AppIdentity {
  name: string;
  icon: string | null;
}

/**
 * Nombre e ícono de la app tal como quedará instalada: se leen del manifiesto que enlaza la página.
 * En el dominio propio de una bodega `src/proxy.ts` sirve el suyo (1.2.0), así que el aviso dice
 * "Instala CDR" con su ícono sin que este componente sepa de marcas ni de dominios.
 */
async function readAppIdentity(): Promise<AppIdentity | null> {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link?.href) return null;
  try {
    const response = await fetch(link.href, { credentials: "same-origin" });
    if (!response.ok) return null;
    const manifest = (await response.json()) as {
      name?: string;
      short_name?: string;
      icons?: { src?: string; purpose?: string }[];
    };
    const name = manifest.short_name?.trim() || manifest.name?.trim();
    if (!name) return null;
    const icon =
      manifest.icons?.find((item) => (item.purpose ?? "any").includes("any"))?.src ?? null;
    return { name, icon: icon ? new URL(icon, link.href).toString() : null };
  } catch {
    return null;
  }
}

/**
 * Invita a instalar la app (antes sólo se instalaba si uno sabía buscar en el menú del navegador).
 * Montado una vez en el armazón del panel (`AppLayout`), no en la tienda: la app abre en `/login`.
 * - Chrome, Edge y Samsung Internet: botón "Instalar" con el diálogo nativo (`beforeinstallprompt`).
 * - iPhone y iPad: Safari no tiene diálogo, así que se dan los pasos (Compartir → Agregar a inicio).
 * - "Ahora no" lo esconde dos semanas en este dispositivo; instalarla o "Ya la tengo", para siempre.
 */
export function PwaInstallPrompt() {
  const { event, installed } = useInstallPrompt();
  const [busy, setBusy] = useState(false);
  const [identity, setIdentity] = useState<AppIdentity | null>(null);
  // Se lee el navegador al cumplirse la espera (no al pintar: en el servidor no hay `navigator`).
  const [device, setDevice] = useState<DeviceState | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDevice({
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints ?? 0,
        standalone: isRunningStandalone(),
        hidden: !shouldOffer(readDismissal(), Date.now()),
      });
    }, SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (installed) saveDismissal("installed");
  }, [installed]);

  const platform = device ? installPlatform({ ...device, hasPromptEvent: event !== null }) : "none";
  const visible = device !== null && !device.hidden && !installed && platform !== "none";

  useEffect(() => {
    if (!visible || identity) return;
    let cancelled = false;
    void readAppIdentity().then((result) => {
      if (!cancelled && result) setIdentity(result);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, identity]);

  function dismiss(kind: "snoozed" | "installed") {
    saveDismissal(kind);
    setDevice((current) => (current ? { ...current, hidden: true } : current));
  }

  async function install() {
    setBusy(true);
    try {
      const outcome = await promptInstall();
      // Si lo cancela en el diálogo nativo, el aviso no vuelve en dos semanas.
      dismiss(outcome === "accepted" ? "installed" : "snoozed");
    } finally {
      setBusy(false);
    }
  }

  const appName = identity?.name ?? "la app";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label={`Instalar ${appName}`}
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={SPRING}
          // En el teléfono va arriba de la barra inferior y del botón de venta rápida; en la
          // computadora, en la esquina, arriba del botón de venta rápida.
          className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom,0px)+9rem)] z-40 md:inset-x-auto md:right-6 md:bottom-24 md:w-84"
        >
          <div className="flex items-start gap-3 rounded-xl border border-border bg-card/95 p-4 text-card-foreground shadow-xl shadow-black/20 backdrop-blur-md">
            {identity?.icon ? (
              // eslint-disable-next-line @next/next/no-img-element -- ícono del manifiesto (de la bodega en su dominio), ya del tamaño justo.
              <img
                src={identity.icon}
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0 rounded-xl"
              />
            ) : (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <Download className="size-5 text-primary-text" aria-hidden />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div>
                <p className="text-sm font-medium">Instala {appName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Ábrela como una app desde tu pantalla de inicio o tu escritorio, sin buscarla en
                  el navegador.
                </p>
              </div>
              {platform === "ios" ? (
                <ol className="flex flex-col gap-1.5 text-xs text-foreground">
                  <li className="flex items-center gap-2">
                    <Share className="size-4 shrink-0 text-primary-text" aria-hidden />
                    <span>
                      Toca <strong>Compartir</strong> en la barra del navegador (en iOS 26, dentro
                      del menú <strong>···</strong>).
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <SquarePlus className="size-4 shrink-0 text-primary-text" aria-hidden />
                    <span>
                      Elige <strong>Agregar a inicio</strong> y luego <strong>Agregar</strong>.
                    </span>
                  </li>
                </ol>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {platform === "prompt" ? (
                  <Button type="button" size="sm" onClick={() => void install()} disabled={busy}>
                    Instalar
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={() => dismiss("installed")}>
                    Ya la tengo
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => dismiss("snoozed")}
                  disabled={busy}
                >
                  Ahora no
                </Button>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="-mt-1 -mr-1 shrink-0"
              aria-label="Cerrar"
              onClick={() => dismiss("snoozed")}
              disabled={busy}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
