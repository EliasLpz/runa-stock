"use client";

import { useSyncExternalStore } from "react";

/** `beforeinstallprompt` no está en los tipos de TypeScript (sólo existe en Chromium). */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
let listening = false;
const subscribers = new Set<() => void>();

function notify() {
  for (const callback of subscribers) callback();
}

/**
 * Guarda `beforeinstallprompt` desde la carga de la página. Chrome lo dispara una sola vez por
 * carga, casi siempre antes de que alguien entre al panel (en `/login`, por ejemplo); si sólo lo
 * escuchara el aviso del panel se perdería al navegar. Se llama una vez desde el `PwaRegister` del
 * layout raíz; llamarlo de nuevo no hace nada.
 */
export function listenForInstallPrompt() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    // Sin el `preventDefault` Chrome en Android enseña su propia barrita y ya no deja abrir el
    // diálogo desde el botón de la app.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
}

function subscribe(callback: () => void) {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

export interface InstallPromptState {
  event: BeforeInstallPromptEvent | null;
  installed: boolean;
}

let snapshot: InstallPromptState = { event: null, installed: false };
function getSnapshot(): InstallPromptState {
  if (snapshot.event !== deferred || snapshot.installed !== installed) {
    snapshot = { event: deferred, installed };
  }
  return snapshot;
}
const SERVER_SNAPSHOT: InstallPromptState = { event: null, installed: false };

export function useInstallPrompt(): InstallPromptState {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/** Abre el diálogo nativo. El evento sirve una sola vez: después se descarta. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null;
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome;
}
