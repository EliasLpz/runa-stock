import { NextResponse } from "next/server";
import { z } from "zod";
import { checkAccountRemoval, removeAccountData } from "@/features/admin/server";
import { getAdminAuth, getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const deleteSchema = z.object({ confirm: z.string().trim().min(1, "Escribe la confirmación") });

/**
 * Elimina una cuenta por completo (sólo super admin, 30-nov-2026): su lugar en cada bodega, sus
 * invitaciones pendientes, su enlace, su perfil y su acceso en Authentication. Sus ventas y
 * movimientos se quedan en cada bodega con su nombre.
 *
 * No se puede: uno mismo, otro super admin, ni el dueño de una bodega (se borra con su bodega,
 * `DELETE /api/admin/workspaces/{wid}`). Gemela del modal: exige el correo escrito tal cual.
 */
export async function DELETE(request: Request, context: RouteContext<"/api/admin/users/[uid]">) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) {
    return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  }

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }

  const { uid } = await context.params;
  try {
    const check = await checkAccountRemoval(db, adminAuth, uid, auth.user.uid);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });
    const expected = check.email ?? String(check.profile?.username ?? "");
    if (!expected || parsed.data.confirm.toLowerCase() !== expected.toLowerCase()) {
      return NextResponse.json(
        { error: "La confirmación no coincide con la cuenta" },
        { status: 400 },
      );
    }
    await removeAccountData(db, adminAuth, uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError("DELETE /api/admin/users/[uid]", error, { uid });
    return NextResponse.json({ error: "No se pudo eliminar la cuenta" }, { status: 500 });
  }
}
