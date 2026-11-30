"use client";

import { Bell, BellRing } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  enablePush,
  hasPushToken,
  readPushPermission,
  subscribeForegroundPush,
} from "@/entities/push";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

const DISMISS_KEY = "runa-stock:push-prompt-dismissed";
/** Que la invitación no tape lo primero que se ve al entrar. */
const PROMPT_DELAY_MS = 4000;

function promptDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) !== null;
  } catch {
    return true;
  }
}

/**
 * Avisos push del panel (Ajustes 3, patrón de Runa Forge), montado una vez en el armazón:
 * - Con el permiso ya dado y el dispositivo activado, refresca el token en silencio.
 * - Si nunca se preguntó, invita una sola vez (recordado en este dispositivo).
 * - Con la app al frente, enseña el aviso como toast con "Ver".
 */
export function PushNotificationsSync({ userId }: { userId: string }) {
  const router = useRouter();
  const [promptOpen, setPromptOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const permission = readPushPermission();
    if (permission === "granted" && hasPushToken()) {
      void enablePush();
      return;
    }
    if (permission !== "default" || promptDismissed()) return;
    const timer = setTimeout(() => setPromptOpen(true), PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [userId]);

  useEffect(() => {
    if (readPushPermission() !== "granted") return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void subscribeForegroundPush((push) => {
      toast(push.title, {
        description: push.body,
        icon: <BellRing className="size-4 text-primary-text" />,
        action: { label: "Ver", onClick: () => router.push(push.url) },
      });
    }).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [userId, router]);

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Sin almacenamiento: la invitación vuelve en la próxima sesión, nada más.
    }
    setPromptOpen(false);
  }

  async function activate() {
    setBusy(true);
    try {
      const result = await enablePush();
      if (result === "granted") toast.success("Avisos activados en este dispositivo");
      else if (result === "denied") toast.error("El navegador bloqueó los avisos");
      else toast.error("Este navegador no recibe avisos");
    } finally {
      setBusy(false);
      dismiss();
    }
  }

  return (
    <Dialog open={promptOpen} onOpenChange={(open) => !open && dismiss()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10">
            <Bell className="size-5 text-primary-text" />
          </div>
          <DialogTitle>Entérate al momento</DialogTitle>
          <DialogDescription>
            Activa los avisos en este dispositivo para saber cuando entra un pedido de la tienda, un
            punto pide mercancía, te llega una asignación o se aprueba una cotización, según tu rol.
            Puedes cambiarlo en la campana de arriba.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={dismiss} disabled={busy}>
            Ahora no
          </Button>
          <Button type="button" onClick={() => void activate()} disabled={busy}>
            Activar avisos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
