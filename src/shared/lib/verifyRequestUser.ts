import "server-only";
import { getAdminAuth } from "@/shared/api/firebase-admin";
import { logger } from "./logger";

/**
 * Verifica el ID token de Firebase Auth enviado como `Authorization: Bearer <token>` desde
 * rutas privadas de Connect (crear/onboardear cuenta, refrescar estado). No usamos cookies
 * de sesión (este proyecto no las tiene, ver ARCHITECTURE.md: auth vive sólo en el SDK de
 * cliente), así que el cliente reenvía su ID token vigente en cada llamada.
 */
export async function verifyRequestUser(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(authHeader.slice("Bearer ".length));
    return decoded.uid;
  } catch (error) {
    logger.ignored("verifyRequestUser", error, "ID token inválido o vencido: la ruta responde 401");
    return null;
  }
}
