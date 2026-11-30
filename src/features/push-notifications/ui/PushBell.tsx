"use client";

import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  disablePush,
  enablePush,
  hasPushToken,
  PUSH_EVENT_LABELS,
  PUSH_EVENTS,
  readPushPermission,
  type PushPermission,
} from "@/entities/push";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";

/** Estado de este dispositivo: activado sólo si hay permiso Y un token guardado por la app. */
function readState(): PushPermission | "off" {
  const permission = readPushPermission();
  if (permission === "granted" && !hasPushToken()) return "off";
  return permission;
}

/**
 * Campana del encabezado (Ajustes 3): activar o desactivar los avisos push en este dispositivo y
 * saber de qué avisa. Sin llave VAPID configurada no se pinta.
 */
export function PushBell() {
  const [state, setState] = useState(readState);
  const [busy, setBusy] = useState(false);
  if (!process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return null;
  const active = state === "granted";

  async function toggle() {
    setBusy(true);
    try {
      if (active) {
        await disablePush();
        toast.success("Ya no se avisa a este dispositivo");
      } else {
        const result = await enablePush();
        if (result === "granted") toast.success("Avisos activados en este dispositivo");
        else if (result === "denied") toast.error("El navegador bloqueó los avisos");
        else toast.error("Este navegador no recibe avisos");
      }
    } catch {
      toast.error("No se pudo cambiar los avisos");
    } finally {
      setState(readState());
      setBusy(false);
    }
  }

  const Icon = active ? BellRing : state === "denied" ? BellOff : Bell;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Notificaciones"
          title="Notificaciones"
          className="relative text-muted-foreground hover:text-primary-text"
        >
          <Icon className={cn(active && "text-primary-text")} />
          {(state === "default" || state === "off") && (
            <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" aria-hidden />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-3 p-4 text-sm"
      >
        <div className="flex flex-col gap-1">
          <p className="font-medium text-foreground">Avisos en este dispositivo</p>
          <p className="text-xs text-muted-foreground">
            {active
              ? "Activados. Te llegan aunque tengas la app cerrada."
              : state === "denied"
                ? "El navegador los tiene bloqueados. Permítelos en los ajustes del sitio (el candado junto a la dirección) y vuelve aquí."
                : state === "unsupported"
                  ? "Este navegador no los recibe. En iPhone, primero agrega la app a tu pantalla de inicio y ábrela desde ahí."
                  : "Actívalos para enterarte al momento, sin tener la app abierta."}
          </p>
        </div>
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {PUSH_EVENTS.map((event) => (
            <li key={event} className="flex gap-1.5">
              <span aria-hidden>·</span>
              {PUSH_EVENT_LABELS[event]}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Sólo te llega lo que tu rol puede ver, y nunca lo que hiciste tú.
        </p>
        {state !== "denied" && state !== "unsupported" && (
          <Button
            type="button"
            size="sm"
            variant={active ? "outline" : "default"}
            disabled={busy}
            onClick={() => void toggle()}
          >
            {busy && <Loader2 className="animate-spin" />}
            {active ? "Desactivar en este dispositivo" : "Activar en este dispositivo"}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
