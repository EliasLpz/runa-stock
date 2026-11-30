import { generateSlug } from "@/shared/lib/slugify";
import { isReservedUsername } from "../model/reserved";

/** Cuántas veces el dueño puede cambiar el nombre y el enlace de su bodega (Ajustes 5). */
export const MAX_IDENTITY_CHANGES = 1;

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; reason: "short" | "long" | "reserved"; message: string };

/**
 * Normaliza y valida el enlace de una bodega (el primer segmento de su URL), igual en el cliente
 * (aviso en vivo) y en el servidor (la frontera real). Espejo de `isValidSlug` de las reglas.
 */
export function validateUsername(raw: string): UsernameValidation {
  const username = generateSlug(raw);
  if (username.length < 3) {
    return { ok: false, reason: "short", message: "Mínimo 3 letras o números" };
  }
  if (username.length > 40) {
    return { ok: false, reason: "long", message: "Máximo 40 caracteres" };
  }
  if (isReservedUsername(username)) {
    return { ok: false, reason: "reserved", message: "Ese enlace está reservado" };
  }
  return { ok: true, username };
}
