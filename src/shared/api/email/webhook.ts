import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Firma de los webhooks de Resend (Fase 25, D-25.8). Resend firma con Svix: HMAC-SHA256 de
 * `{svix-id}.{svix-timestamp}.{cuerpo}` con el secreto `whsec_…` (base64 tras el prefijo); la
 * cabecera `svix-signature` trae una o varias `v1,{firma}` separadas por espacios. Sin dependencia.
 * https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
const TOLERANCE_SECONDS = 5 * 60;

export function verifyResendSignature(
  secret: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowMs = Date.now(),
): boolean {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  const timestamp = Number(headers.timestamp);
  if (!Number.isFinite(timestamp) || Math.abs(nowMs / 1000 - timestamp) > TOLERANCE_SECONDS) {
    return false;
  }
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key)
    .update(`${headers.id}.${headers.timestamp}.${body}`)
    .digest();
  return headers.signature.split(" ").some((part) => {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
