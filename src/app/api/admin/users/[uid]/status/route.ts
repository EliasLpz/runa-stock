import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z
  .object({
    action: z.enum(["suspend", "reactivate"]),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.action !== "suspend" || (body.reason?.length ?? 0) >= 3, {
    message: "Escribe el motivo de la suspensión",
    path: ["reason"],
  });

/**
 * Suspender o reactivar una cuenta (sólo super admin). Una cuenta suspendida no lee nada en
 * `firestore.rules` salvo su propio perfil (para ver el aviso) y recibe 403 en toda ruta `/api`.
 * No se puede suspender a sí mismo ni a otro super admin: dejaría la plataforma sin quien la
 * reactive.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/users/[uid]/status">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }

  const { uid } = await context.params;
  if (uid === auth.user.uid) {
    return NextResponse.json(
      { error: "No puedes cambiar el estado de tu propia cuenta" },
      { status: 400 },
    );
  }

  try {
    const userRef = db.collection("users").doc(uid);
    const snapshot = await userRef.get();
    if (!snapshot.exists) {
      return NextResponse.json({ error: "La cuenta no existe" }, { status: 404 });
    }
    const data = snapshot.data() ?? {};
    const roles = Array.isArray(data.roles) ? (data.roles as unknown[]) : [];
    if (roles.includes("admin")) {
      return NextResponse.json(
        { error: "No se puede suspender a un super admin" },
        { status: 409 },
      );
    }

    const current = data.status === "suspended" ? "suspended" : "active";
    const { action } = parsed.data;
    if ((action === "suspend") !== (current === "active")) {
      return NextResponse.json(
        { error: `La cuenta ya está ${current === "active" ? "activa" : "suspendida"}` },
        { status: 409 },
      );
    }

    const now = Date.now();
    await userRef.update(
      action === "suspend"
        ? { status: "suspended", suspendedAt: now, suspendedReason: parsed.data.reason ?? null }
        : { status: "active", suspendedAt: null, suspendedReason: null },
    );
    return NextResponse.json({ status: action === "suspend" ? "suspended" : "active" });
  } catch (error) {
    logger.serverError("POST /api/admin/users/[uid]/status", error, { uid });
    return NextResponse.json({ error: "No se pudo cambiar el estado" }, { status: 500 });
  }
}
