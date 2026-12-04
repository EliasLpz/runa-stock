"use client";

import { Loader2, MessageCircle } from "lucide-react";
import { useState, type ComponentProps } from "react";
import type { MessageKind } from "@/entities/messaging";
import { logShare, type ShareLogTarget } from "@/entities/shared-doc";
import { whatsAppHref } from "@/shared/lib/whatsapp";
import { Button } from "@/shared/ui/button";

export type ShareLogInput = {
  workspaceId: string;
  kind: ShareLogTarget;
  docId: string;
  messageKind: MessageKind;
};

/**
 * Botón único para mandar algo por WhatsApp (Fase 20, D-20.5). Abre el chat del cliente con el
 * mensaje armado (sin teléfono, WhatsApp pide elegir el contacto) y anota el envío (D-20.6). Es el
 * lugar donde en 2027 se decidirá el canal: el enlace gratis o la API de Meta.
 *
 * `text` puede ser una función cuando el mensaje depende de algo que se pide al tocar (el enlace
 * del documento en una fila de tabla): la ventana se abre en el mismo toque, para que el navegador
 * no la bloquee, y se llena al tener el texto.
 */
export function WhatsAppShareButton({
  phone,
  text,
  log = null,
  label = "WhatsApp",
  variant = "outline",
  size = "default",
  className,
  disabled = false,
}: {
  phone: string | null | undefined;
  text: string | (() => Promise<string>);
  log?: ShareLogInput | null;
  label?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);

  function record() {
    if (log) void logShare(log);
  }

  if (typeof text === "string") {
    if (disabled) {
      return (
        <Button variant={variant} size={size} className={className} disabled>
          <MessageCircle />
          {label}
        </Button>
      );
    }
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <a
          href={whatsAppHref(phone, text)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={record}
        >
          <MessageCircle />
          {label}
        </a>
      </Button>
    );
  }

  async function openLazy(build: () => Promise<string>) {
    // Se abre ya (dentro del toque); `noopener` se pone después para poder llenarla.
    const opened = window.open("", "_blank");
    setBusy(true);
    try {
      const href = whatsAppHref(phone, await build());
      if (opened) {
        opened.opener = null;
        opened.location.href = href;
      } else {
        window.location.href = href;
      }
      record();
    } catch {
      opened?.close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      disabled={disabled || busy}
      onClick={() => void openLazy(text)}
    >
      {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}
      {label}
    </Button>
  );
}
