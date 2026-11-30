import { NextResponse } from "next/server";
import { z } from "zod";
import { planWorkspaceRemoval, removeWorkspace } from "@/features/admin/server";
import {
  getAdminAuth,
  getAdminFirestore,
  getAdminStorageBucket,
} from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const deleteSchema = z.object({ confirm: z.string().trim().min(1, "Escribe la confirmación") });

/** El enlace de la bodega, o el correo de su dueño cuando se borra desde Cuentas. */
function confirms(typed: string, plan: { username: string; ownerEmail: string | null }): boolean {
  if (typed === plan.username) return true;
  return plan.ownerEmail !== null && typed.toLowerCase() === plan.ownerEmail.toLowerCase();
}

/**
 * Vista previa del borrado de una bodega (sólo super admin): qué cuentas se van con ella y cuáles
 * sólo la pierden. Es lo que enseña el modal antes de pedir la confirmación.
 */
export async function GET(request: Request, context: RouteContext<"/api/admin/workspaces/[wid]">) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const { wid } = await context.params;
  try {
    const plan = await planWorkspaceRemoval(db, wid);
    if (!plan) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    const people = (list: typeof plan.deleteAccounts) =>
      list.map((account) => ({ name: account.name, email: account.email }));
    return NextResponse.json(
      {
        name: plan.name,
        username: plan.username,
        blocked: plan.blocked,
        deleteAccounts: people(plan.deleteAccounts),
        keepAccounts: people(plan.keepAccounts),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logger.serverError("GET /api/admin/workspaces/[wid]", error, { wid });
    return NextResponse.json({ error: "No se pudo revisar la bodega" }, { status: 500 });
  }
}

/**
 * Elimina una bodega por completo (sólo super admin, 30-nov-2026): sus datos, sus archivos en
 * Storage, su tienda, dominios e invitaciones, y las cuentas que sólo existían por ella (en
 * Authentication también). A quien trabaja en otra bodega sólo se le quita esta.
 *
 * Gemela del modal: exige el enlace (o el correo del dueño) escrito tal cual. El plan se vuelve a
 * calcular aquí; no se borra nada que mande el cliente. No se puede borrar la bodega de un super
 * admin (se llevaría su cuenta).
 */
export async function DELETE(
  request: Request,
  context: RouteContext<"/api/admin/workspaces/[wid]">,
) {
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

  const { wid } = await context.params;
  if (wid === auth.user.uid) {
    return NextResponse.json({ error: "No puedes eliminar tu propia bodega" }, { status: 400 });
  }
  try {
    const plan = await planWorkspaceRemoval(db, wid);
    if (!plan) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    if (plan.blocked) return NextResponse.json({ error: plan.blocked }, { status: 409 });
    if (!confirms(parsed.data.confirm, plan)) {
      return NextResponse.json(
        { error: "La confirmación no coincide con la bodega" },
        { status: 400 },
      );
    }
    const report = await removeWorkspace(db, adminAuth, getAdminStorageBucket(), plan);
    return NextResponse.json({ ok: true, ...report });
  } catch (error) {
    logger.serverError("DELETE /api/admin/workspaces/[wid]", error, { wid });
    return NextResponse.json(
      { error: "No se pudo eliminar por completo. Vuelve a intentarlo: retoma donde se quedó." },
      { status: 500 },
    );
  }
}
