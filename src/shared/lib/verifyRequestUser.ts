import "server-only";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "./logger";

/**
 * Usuario autenticado de una ruta `/api/*`, ya validado contra `users/{uid}`.
 *
 * Runa Stock no tiene cookies de sesión: el cliente reenvía su ID token vigente como
 * `Authorization: Bearer <token>` en cada llamada (ARCHITECTURE.md). El Admin SDK ignora
 * `firestore.rules`, así que **esta función es la única barrera** de una ruta de servidor: por eso
 * también revisa el estado de la cuenta (Fase 1, D-1.3). En Runa Forge la suspensión sólo la leía
 * la UI; aquí una cuenta `suspended` recibe 403 en toda ruta, no sólo un aviso en pantalla.
 */
export type RequestUser = {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  /** Fase 19: módulos apagados a esta cuenta (`users/{uid}.blockedModules`), crudos. Salen de la
   * misma lectura del perfil; las rutas de módulo los revisan con `assertModuleOpen`. */
  blockedModules: string[];
};

export type AuthorizeOptions = {
  /** Exige `users/{uid}.roles` con `admin` (super admin). */
  requirePlatformAdmin?: boolean;
};

export type AuthorizeResult =
  { ok: true; user: RequestUser } | { ok: false; response: NextResponse };

function deny(status: 401 | 403 | 503, error: string): AuthorizeResult {
  return { ok: false, response: NextResponse.json({ error }, { status }) };
}

/** Sólo verifica el token y devuelve el uid. Para rutas que deben responder aunque el perfil
 * todavía no exista (alta). Toda ruta de negocio usa `authorizeRequest`. */
export async function verifyRequestUser(request: Request): Promise<string | null> {
  const token = await verifyToken(request);
  return token?.uid ?? null;
}

async function verifyToken(
  request: Request,
): Promise<{ uid: string; email?: string; email_verified?: boolean } | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  try {
    return await adminAuth.verifyIdToken(authHeader.slice("Bearer ".length));
  } catch (error) {
    logger.ignored("verifyRequestUser", error, "ID token inválido o vencido: la ruta responde 401");
    return null;
  }
}

/**
 * Autoriza una petición: token válido (401 si no), cuenta no suspendida (403) y, si se pide,
 * super admin (403). Uso:
 *
 * ```ts
 * const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
 * if (!auth.ok) return auth.response;
 * ```
 */
export async function authorizeRequest(
  request: Request,
  options: AuthorizeOptions = {},
): Promise<AuthorizeResult> {
  const adminFirestore = getAdminFirestore();
  if (!adminFirestore || !getAdminAuth()) return deny(503, "Servidor sin credenciales");

  const token = await verifyToken(request);
  if (!token) return deny(401, "No autenticado");

  const snapshot = await adminFirestore.collection("users").doc(token.uid).get();
  const profile = snapshot.data() ?? {};
  if (profile.status === "suspended") return deny(403, "Cuenta suspendida");

  const roles = Array.isArray(profile.roles) ? (profile.roles as unknown[]) : [];
  const isPlatformAdmin = roles.includes("admin");
  if (options.requirePlatformAdmin && !isPlatformAdmin) return deny(403, "Sólo super admin");

  return {
    ok: true,
    user: {
      uid: token.uid,
      email: token.email ?? null,
      emailVerified: token.email_verified === true,
      isPlatformAdmin,
      blockedModules: Array.isArray(profile.blockedModules)
        ? (profile.blockedModules as unknown[]).filter(
            (value): value is string => typeof value === "string",
          )
        : [],
    },
  };
}
