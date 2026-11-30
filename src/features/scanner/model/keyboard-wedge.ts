"use client";

import { useEffect, useRef } from "react";

/**
 * Captura de la pistola sin tener que darle clic al campo (D-3).
 *
 * Una pistola USB o Bluetooth se comporta como teclado ("keyboard wedge"): teclea el código muy
 * rápido y termina con Enter, **en donde esté el foco**. Si el foco no está en el campo de escaneo
 * (porque se tocó una casilla, un botón o la tabla) la lectura se perdía. Aquí cada campo de escaneo
 * se registra en una pila y el último montado (el de un diálogo abierto encima, p. ej.) recibe lo que
 * se teclee mientras el foco esté en algo que no se escribe: la primera tecla lo enfoca y el resto de
 * la lectura ya cae en él.
 *
 * No roba nada que se esté escribiendo en otro campo, en un selector o en un menú, ni actúa si su
 * campo está tapado por un diálogo modal (Radix marca el resto de la página `aria-hidden`).
 */

type Capturer = {
  input: () => HTMLInputElement | null;
  enabled: () => boolean;
  onChar: (char: string) => void;
};

const stack: Capturer[] = [];
let listening = false;

const TYPING_ROLES = new Set([
  "combobox",
  "listbox",
  "menu",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "searchbox",
  "slider",
  "spinbutton",
  "textbox",
]);

function isTypingTarget(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (element as HTMLInputElement).type;
    return !["button", "checkbox", "radio", "reset", "submit", "file", "image", "range"].includes(
      type,
    );
  }
  const role = element.getAttribute("role");
  return role !== null && TYPING_ROLES.has(role);
}

function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  // Sólo caracteres imprimibles; un código de barras nunca empieza con espacio.
  if (event.key.length !== 1 || event.key === " ") return;
  if (isTypingTarget(document.activeElement)) return;
  const top = stack[stack.length - 1];
  const input = top?.input();
  if (!top || !input || !top.enabled() || input.disabled) return;
  if (input.closest('[aria-hidden="true"], [inert]')) return;
  event.preventDefault();
  input.focus({ preventScroll: true });
  top.onChar(event.key);
}

/**
 * Registra un campo de escaneo para recibir la pistola aunque no tenga el foco. `onChar` agrega la
 * primera tecla al valor del campo (después de ella el campo ya tiene el foco).
 */
export function useKeyboardWedge(
  input: () => HTMLInputElement | null,
  { enabled, onChar }: { enabled: boolean; onChar: (char: string) => void },
) {
  const latest = useRef({ input, enabled, onChar });
  useEffect(() => {
    latest.current = { input, enabled, onChar };
  });

  useEffect(() => {
    const capturer: Capturer = {
      input: () => latest.current.input(),
      enabled: () => latest.current.enabled,
      onChar: (char) => latest.current.onChar(char),
    };
    stack.push(capturer);
    if (!listening) {
      window.addEventListener("keydown", onKeyDown);
      listening = true;
    }
    return () => {
      const index = stack.indexOf(capturer);
      if (index >= 0) stack.splice(index, 1);
      if (stack.length === 0 && listening) {
        window.removeEventListener("keydown", onKeyDown);
        listening = false;
      }
    };
  }, []);
}

/**
 * ¿Este equipo escribe con teclado físico (computadora)? Sólo ahí se enfoca el campo solo: en un
 * teléfono enfocarlo abre el teclado en pantalla y tapa media vista (y con la cámara no hace falta).
 */
export function prefersPhysicalKeyboard(): boolean {
  try {
    return window.matchMedia("(pointer: fine)").matches;
  } catch {
    return false;
  }
}
