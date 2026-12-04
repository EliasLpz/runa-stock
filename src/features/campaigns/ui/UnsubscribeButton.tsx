"use client";

import { Check, Loader2, MailX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";

/** Botón de la página de baja (Fase 25, D-25.7): un clic y ya no le llegan promociones. */
export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function unsubscribe() {
    setState("busy");
    try {
      const response = await fetch(`/api/unsubscribe/${encodeURIComponent(token)}`, {
        method: "POST",
      });
      setState(response.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <p className="flex items-center gap-2 text-sm text-foreground" role="status">
        <Check className="size-4 text-primary-text" aria-hidden />
        Listo. Ya no te llegarán promociones por correo.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Button onClick={() => void unsubscribe()} disabled={state === "busy"} className="w-fit">
        {state === "busy" ? <Loader2 className="animate-spin" /> : <MailX />}
        Darme de baja
      </Button>
      {state === "error" && (
        <p className="text-sm text-destructive">No se pudo. Inténtalo otra vez en un momento.</p>
      )}
    </div>
  );
}
