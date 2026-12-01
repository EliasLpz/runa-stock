import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Cifrado de los tokens de cobro (D-18.3): AES-256-GCM con `node:crypto`, sin dependencias. La
 * llave es `PAYMENTS_TOKEN_KEY` (32 bytes en base64, secreto de App Hosting). Cada valor guarda su
 * `keyVersion` para poder rotar la llave: hoy la 1 es la de la variable.
 *
 * Sin la variable, fuera de producción se usa una llave fija de desarrollo (versión 0) para que
 * los emuladores, el proveedor simulado y `seed:presentacion` funcionen sin configurar nada. En
 * producción, sin llave no se conecta ninguna cuenta (la ruta responde 503 con el motivo).
 */
export const TOKEN_KEY_VERSION = 1;
const DEV_KEY_VERSION = 0;

type TokenKey = { version: number; key: Buffer };

function envKey(): Buffer | null {
  const raw = process.env.PAYMENTS_TOKEN_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

function devKey(): Buffer {
  return createHash("sha256").update("runa-stock · solo desarrollo · no es secreto").digest();
}

function allowDevKey(): boolean {
  return process.env.NODE_ENV !== "production" || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
}

/** La llave con la que se cifra hoy, o `null` si no hay (producción sin la variable). */
export function currentTokenKey(): TokenKey | null {
  const key = envKey();
  if (key) return { version: TOKEN_KEY_VERSION, key };
  return allowDevKey() ? { version: DEV_KEY_VERSION, key: devKey() } : null;
}

function keyFor(version: number): Buffer | null {
  if (version === TOKEN_KEY_VERSION) return envKey();
  if (version === DEV_KEY_VERSION) return allowDevKey() ? devKey() : null;
  return null;
}

/** `iv.tag.cifrado`, cada parte en base64url. */
export function encryptToken(plain: string, key: TokenKey): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key.key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

/** `null` si falta la llave de esa versión o el valor fue alterado (GCM lo detecta). */
export function decryptToken(value: string, version: number): string | null {
  const key = keyFor(version);
  if (!key) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key, iv!);
    decipher.setAuthTag(tag!);
    return Buffer.concat([decipher.update(encrypted!), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
