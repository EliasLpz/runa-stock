import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Siembra del super admin (Fase 1). La llama `ensureAccount` en cada inicio de sesión, después de
 * crear `users/{uid}` y `workspaces/{uid}`.
 *
 * Sólo el correo de `INITIAL_ADMIN_EMAIL` **con el correo verificado** recibe `roles: ['admin']`,
 * y su bodega propia queda aprobada. El cliente jamás puede ponerse roles (`firestore.rules`), así
 * que éste es el único camino al rol. Para cualquier otra cuenta es un no-op que responde si ya es
 * super admin.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const { user } = auth;

  const initialAdminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const isBootstrapAdmin =
    Boolean(initialAdminEmail) &&
    user.emailVerified &&
    user.email?.trim().toLowerCase() === initialAdminEmail;

  if (!isBootstrapAdmin) {
    return NextResponse.json({ isPlatformAdmin: user.isPlatformAdmin });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  try {
    const userRef = db.collection("users").doc(user.uid);
    const userSnapshot = await userRef.get();
    if (!userSnapshot.exists) {
      return NextResponse.json({ error: "La cuenta todavía no tiene perfil" }, { status: 409 });
    }

    const workspaceRef = db.collection("workspaces").doc(user.uid);
    const workspaceSnapshot = await workspaceRef.get();
    const now = Date.now();

    const batch = db.batch();
    let writes = 0;
    if (!user.isPlatformAdmin) {
      batch.update(userRef, { roles: ["admin"] });
      writes += 1;
    }
    if (workspaceSnapshot.exists && workspaceSnapshot.data()?.status === "pending") {
      batch.update(workspaceRef, {
        status: "active",
        statusChangedAt: now,
        approvedAt: now,
        approvedBy: user.uid,
      });
      writes += 1;
    }
    if (writes > 0) await batch.commit();

    return NextResponse.json({ isPlatformAdmin: true });
  } catch (error) {
    logger.serverError("POST /api/account/bootstrap", error, { uid: user.uid });
    return NextResponse.json({ error: "No se pudo preparar la cuenta" }, { status: 500 });
  }
}
