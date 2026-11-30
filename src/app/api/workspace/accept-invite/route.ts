import { NextResponse } from "next/server";
import type { LocationAccess } from "@/entities/location";
import { loadWorkspaceLocations, syncMembershipCache } from "@/entities/member/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

export type AcceptedInvite = {
  workspaceId: string;
  workspaceName: string;
  workspaceUsername: string;
};

/**
 * Acepta las invitaciones pendientes del correo de la sesión (D-2.5). La llama `ensureAccount` en
 * cada inicio de sesión; sin invitaciones es un no-op.
 *
 * **Exige correo verificado.** Sin esto, cualquiera podría registrarse con correo y contraseña
 * usando el correo de otra persona y quedarse con su lugar en el equipo. Google ya llega
 * verificado; con correo y contraseña hay que abrir el enlace de verificación primero.
 *
 * Si la persona ya era miembro, el acceso de la invitación se suma al que tenía.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const { user } = auth;
  const email = user.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ joined: [], needsVerification: false });

  try {
    const invites = await db.collection("invites").where("email", "==", email).get();
    if (invites.empty) return NextResponse.json({ joined: [], needsVerification: false });
    if (!user.emailVerified) return NextResponse.json({ joined: [], needsVerification: true });

    const now = Date.now();
    const joined: AcceptedInvite[] = [];
    for (const inviteDoc of invites.docs) {
      const invite = inviteDoc.data() ?? {};
      const workspaceId = String(invite.workspaceId ?? "");
      const workspaceRef = db.collection("workspaces").doc(workspaceId);
      const workspace = workspaceId ? (await workspaceRef.get()).data() : undefined;
      const expired = typeof invite.expiresAt !== "number" || now > invite.expiresAt;
      if (expired || !workspace || workspaceId === user.uid) {
        await inviteDoc.ref.delete();
        continue;
      }

      const memberRef = workspaceRef.collection("members").doc(user.uid);
      const existing = (await memberRef.get()).data();
      const access: LocationAccess = {
        ...((existing?.access as LocationAccess) ?? {}),
        ...((invite.access as LocationAccess) ?? {}),
      };
      const locationIds = Object.keys(access);
      const { cut } = await loadWorkspaceLocations(db, workspaceId);

      const batch = db.batch();
      batch.set(
        memberRef,
        {
          uid: user.uid,
          email,
          displayName: existing?.displayName ?? null,
          status: "active",
          access,
          locationIds,
          workspaceStatus: workspace.status ?? "pending",
          suspendedLocations: locationIds.filter((location) => cut.includes(location)),
          invitedBy: invite.invitedBy ?? null,
          joinedAt: existing?.joinedAt ?? now,
          updatedAt: now,
        },
        { merge: true },
      );
      batch.delete(inviteDoc.ref);
      await batch.commit();

      const entry = {
        workspaceName: String(workspace.name ?? ""),
        workspaceUsername: String(workspace.username ?? ""),
      };
      await syncMembershipCache(db, user.uid, workspaceId, entry);
      joined.push({ workspaceId, ...entry });
    }

    return NextResponse.json({ joined, needsVerification: false });
  } catch (error) {
    logger.serverError("POST /api/workspace/accept-invite", error, { uid: user.uid });
    return NextResponse.json({ error: "No se pudo aceptar la invitación" }, { status: 500 });
  }
}
