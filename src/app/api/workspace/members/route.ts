import { NextResponse } from "next/server";
import { accountsToCutFor, writeDisconnect } from "@/entities/payment/server";
import { z } from "zod";
import { LOCATION_ROLES, type LocationAccess } from "@/entities/location";
import {
  adminLocationsOf,
  INVITE_EXPIRY_MS,
  inviteDocId,
  inviteEmail,
  isMainAdmin,
  loadActorName,
  loadWorkspaceActor,
  loadWorkspaceLocations,
  syncMembershipCache,
  type WorkspaceActor,
} from "@/entities/member/server";
import { assertModuleOpen } from "@/entities/module-access/server";
import {
  emailBaseUrl,
  sendWorkspaceEmail,
  loadWorkspaceEmailBrand,
} from "@/shared/api/email/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest, type RequestUser } from "@/shared/lib/verifyRequestUser";

/**
 * Equipo de una bodega (D-2.4). Las reglas no alcanzan para decidir "un admin de punto sólo da
 * acceso a su punto", así que `members` e `invites` son `allow write: if false` y todo pasa por
 * aquí con Admin SDK:
 *
 * - Dueño, super admin y admin de la bodega principal: cualquier ubicación, cualquier rol.
 * - Admin de un punto: sólo su(s) punto(s). Al editar o quitar a alguien, sólo toca esas
 *   ubicaciones y respeta el resto del acceso de esa persona.
 * - Nadie cambia su propio acceso (evita quedarse fuera por accidente). El dueño no tiene
 *   documento en `members`: la bodega nunca se queda sin admin de la bodega principal.
 */

const accessSchema = z
  .record(z.enum(LOCATION_ROLES))
  .refine((access) => Object.keys(access).length > 0, "Elige al menos una ubicación");

const inviteBody = z.object({
  workspaceId: z.string().min(1),
  email: z.string().trim().toLowerCase().email("Correo inválido"),
  access: accessSchema,
});

const patchBody = z.object({
  workspaceId: z.string().min(1),
  memberId: z.string().min(1),
  access: accessSchema,
});

type Context =
  | { ok: false; response: NextResponse }
  | {
      ok: true;
      db: NonNullable<ReturnType<typeof getAdminFirestore>>;
      user: RequestUser;
      actor: WorkspaceActor;
      assignable: string[];
      cut: string[];
      adminLocations: string[];
    };

function fail(status: number, error: string): { ok: false; response: NextResponse } {
  return { ok: false, response: NextResponse.json({ error }, { status }) };
}

async function loadContext(request: Request, workspaceId: string | null): Promise<Context> {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return { ok: false, response: auth.response };
  const db = getAdminFirestore();
  if (!db) return fail(503, "Servidor sin credenciales");
  if (!workspaceId) return fail(400, "Falta la bodega");

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return fail(404, "La bodega no existe");
  const blocked = assertModuleOpen(actor, "team");
  if (blocked) return { ok: false, response: blocked };
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return fail(409, "La bodega no está activa");
  }

  const { assignable, cut } = await loadWorkspaceLocations(db, workspaceId);
  const adminLocations = adminLocationsOf(actor, assignable);
  if (adminLocations.length === 0) return fail(403, "No administras el equipo de esta bodega");

  return { ok: true, db, user: auth.user, actor, assignable, cut, adminLocations };
}

function pick(access: LocationAccess, locations: string[]): LocationAccess {
  return Object.fromEntries(
    Object.entries(access).filter(([location]) => locations.includes(location)),
  );
}

/** Miembros e invitaciones que el actor puede ver; un admin de punto sólo ve lo de su punto. */
export async function GET(request: Request) {
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  const context = await loadContext(request, workspaceId);
  if (!context.ok) return context.response;
  const { db, actor, adminLocations } = context;
  const full = isMainAdmin(actor);

  const workspaceRef = db.collection("workspaces").doc(workspaceId!);
  const [membersSnapshot, invitesSnapshot] = await Promise.all([
    workspaceRef.collection("members").get(),
    db.collection("invites").where("workspaceId", "==", workspaceId).get(),
  ]);

  const visible = (access: LocationAccess) => (full ? access : pick(access, adminLocations));
  const members = membersSnapshot.docs
    .map((doc) => {
      const data = doc.data() ?? {};
      return {
        uid: doc.id,
        email: (data.email as string | null) ?? null,
        displayName: (data.displayName as string | null) ?? null,
        access: visible((data.access as LocationAccess) ?? {}),
        suspendedLocations: (data.suspendedLocations as string[]) ?? [],
        joinedAt: (data.joinedAt as number) ?? 0,
      };
    })
    .filter((member) => Object.keys(member.access).length > 0);
  const invites = invitesSnapshot.docs
    .map((doc) => {
      const data = doc.data() ?? {};
      return {
        id: doc.id,
        email: String(data.email ?? ""),
        access: visible((data.access as LocationAccess) ?? {}),
        invitedAt: (data.invitedAt as number) ?? 0,
        expiresAt: (data.expiresAt as number) ?? 0,
        expired: Date.now() > ((data.expiresAt as number) ?? 0),
      };
    })
    .filter((invite) => Object.keys(invite.access).length > 0);

  return NextResponse.json({ members, invites, adminLocations, canManageAll: full });
}

/** Invitar (o reenviar con otro acceso): crea `invites/{wid}__{email}` por 7 días. */
export async function POST(request: Request) {
  const body = inviteBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const { workspaceId, email, access } = body.data;
  const context = await loadContext(request, workspaceId);
  if (!context.ok) return context.response;
  const { db, user, actor, assignable, adminLocations } = context;

  const locations = Object.keys(access);
  if (locations.some((location) => !assignable.includes(location))) {
    return NextResponse.json(
      { error: "Alguna ubicación no existe o está archivada" },
      { status: 400 },
    );
  }
  if (locations.some((location) => !adminLocations.includes(location))) {
    return NextResponse.json(
      { error: "Sólo puedes invitar a las ubicaciones que administras" },
      { status: 403 },
    );
  }

  try {
    const owner = (await db.collection("users").doc(actor.workspace.ownerId).get()).data();
    if (typeof owner?.email === "string" && owner.email.toLowerCase() === email) {
      return NextResponse.json({ error: "Ese correo es del dueño de la bodega" }, { status: 400 });
    }
    const existing = await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("members")
      .where("email", "==", email)
      .get();
    if (!existing.empty) {
      return NextResponse.json(
        { error: "Esa persona ya está en el equipo: edita su acceso" },
        { status: 409 },
      );
    }

    const now = Date.now();
    const id = inviteDocId(workspaceId, email);
    await db
      .collection("invites")
      .doc(id)
      .set({
        workspaceId,
        workspaceName: actor.workspace.name,
        workspaceUsername: actor.workspace.username,
        email,
        access,
        locationIds: locations,
        invitedBy: actor.uid,
        invitedAt: now,
        expiresAt: now + INVITE_EXPIRY_MS,
      });

    // F2-5: avisarle por correo. La invitación ya existe pase lo que pase con el correo; la UI
    // dice si salió para que, si no, se le avise por fuera.
    const message = inviteEmail({
      workspaceName: actor.workspace.name,
      inviterName: await loadActorName(db, actor.uid),
      email,
      expiresAt: now + INVITE_EXPIRY_MS,
      loginUrl: `${emailBaseUrl()}/login`,
      brand: await loadWorkspaceEmailBrand(db, workspaceId, actor.workspace.name),
    });
    const sent = await sendWorkspaceEmail(db, {
      workspaceId,
      template: "invitacion",
      actorUid: actor.uid,
      to: email,
      fromName: `${actor.workspace.name} vía Runa Stock`,
      replyTo: user.email,
      idempotencyKey: `invite-${id}-${now}`,
      tags: { template: "invitacion" },
      ...message,
      now,
    });
    return NextResponse.json({
      inviteId: id,
      expiresAt: now + INVITE_EXPIRY_MS,
      emailStatus: sent.status,
    });
  } catch (error) {
    logger.serverError("POST /api/workspace/members", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo crear la invitación" }, { status: 500 });
  }
}

/** Cambiar el acceso de un miembro. Un admin de punto sólo reescribe sus ubicaciones. */
export async function PATCH(request: Request) {
  const body = patchBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const { workspaceId, memberId, access } = body.data;
  const context = await loadContext(request, workspaceId);
  if (!context.ok) return context.response;
  const { db, actor, assignable, cut, adminLocations } = context;

  if (memberId === actor.uid) {
    return NextResponse.json({ error: "No puedes cambiar tu propio acceso" }, { status: 400 });
  }
  const locations = Object.keys(access);
  if (locations.some((location) => !assignable.includes(location))) {
    return NextResponse.json(
      { error: "Alguna ubicación no existe o está archivada" },
      { status: 400 },
    );
  }
  if (locations.some((location) => !adminLocations.includes(location))) {
    return NextResponse.json(
      { error: "Sólo puedes dar acceso a las ubicaciones que administras" },
      { status: 403 },
    );
  }

  const memberRef = db
    .collection("workspaces")
    .doc(workspaceId)
    .collection("members")
    .doc(memberId);
  const member = (await memberRef.get()).data();
  if (!member) return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 });

  const current = (member.access as LocationAccess) ?? {};
  const untouched = Object.fromEntries(
    Object.entries(current).filter(([location]) => !adminLocations.includes(location)),
  );
  if (
    !isMainAdmin(actor) &&
    Object.keys(current).every((location) => !adminLocations.includes(location))
  ) {
    return NextResponse.json({ error: "Esa persona no está en tus ubicaciones" }, { status: 403 });
  }
  const next: LocationAccess = isMainAdmin(actor) ? access : { ...untouched, ...access };
  const nextLocations = Object.keys(next);

  // D-P14: si conectó la cuenta de cobro de una ubicación donde ya no queda como admin, se corta
  // en el mismo lote (la cuenta es de la persona, no del punto).
  const toCut = await accountsToCutFor(
    db,
    workspaceId,
    memberId,
    (location) => next[location] === "admin" && !cut.includes(location),
  );
  const now = Date.now();
  const batch = db.batch();
  batch.update(memberRef, {
    access: next,
    locationIds: nextLocations,
    suspendedLocations: nextLocations.filter((location) => cut.includes(location)),
    updatedAt: now,
  });
  for (const locationId of toCut) {
    writeDisconnect(batch, db, { workspaceId, locationId, reason: "admin_left", now });
  }
  await batch.commit();
  return NextResponse.json({ ok: true, paymentAccountsCut: toCut.length });
}

/** Quitar a alguien (`memberId`) o cancelar una invitación (`inviteId`). Un admin de punto sólo
 * quita sus ubicaciones; si a la persona no le queda ninguna, sale de la bodega. */
export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const workspaceId = url.searchParams.get("workspaceId");
  const memberId = url.searchParams.get("memberId");
  const inviteId = url.searchParams.get("inviteId");
  const context = await loadContext(request, workspaceId);
  if (!context.ok) return context.response;
  const { db, actor, adminLocations } = context;

  try {
    if (inviteId) {
      const inviteRef = db.collection("invites").doc(inviteId);
      const invite = (await inviteRef.get()).data();
      if (!invite || invite.workspaceId !== workspaceId) {
        return NextResponse.json({ error: "Invitación no encontrada" }, { status: 404 });
      }
      const inviteLocations = Object.keys((invite.access as LocationAccess) ?? {});
      const allowed =
        isMainAdmin(actor) ||
        invite.invitedBy === actor.uid ||
        inviteLocations.every((location) => adminLocations.includes(location));
      if (!allowed)
        return NextResponse.json({ error: "No puedes cancelar esa invitación" }, { status: 403 });
      await inviteRef.delete();
      return NextResponse.json({ ok: true });
    }

    if (!memberId) return NextResponse.json({ error: "Falta el miembro" }, { status: 400 });
    if (memberId === actor.uid) {
      return NextResponse.json({ error: "No puedes quitarte a ti mismo" }, { status: 400 });
    }

    const memberRef = db
      .collection("workspaces")
      .doc(workspaceId!)
      .collection("members")
      .doc(memberId);
    const member = (await memberRef.get()).data();
    if (!member) return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 });

    const current = (member.access as LocationAccess) ?? {};
    const remaining = isMainAdmin(actor)
      ? {}
      : Object.fromEntries(
          Object.entries(current).filter(([location]) => !adminLocations.includes(location)),
        );
    if (Object.keys(remaining).length === Object.keys(current).length && !isMainAdmin(actor)) {
      return NextResponse.json(
        { error: "Esa persona no está en tus ubicaciones" },
        { status: 403 },
      );
    }

    // D-P14: las cuentas de cobro que conectó donde deja de ser admin se cortan en el mismo lote.
    const suspended = (member.suspendedLocations as string[]) ?? [];
    const toCut = await accountsToCutFor(
      db,
      workspaceId!,
      memberId,
      (location) => remaining[location] === "admin" && !suspended.includes(location),
    );
    const now = Date.now();
    const batch = db.batch();
    for (const locationId of toCut) {
      writeDisconnect(batch, db, {
        workspaceId: workspaceId!,
        locationId,
        reason: "admin_left",
        now,
      });
    }
    if (Object.keys(remaining).length === 0) {
      batch.delete(memberRef);
      await batch.commit();
      await syncMembershipCache(db, memberId, workspaceId!, null);
    } else {
      batch.update(memberRef, {
        access: remaining,
        locationIds: Object.keys(remaining),
        suspendedLocations: suspended.filter((location) => location in remaining),
        updatedAt: now,
      });
      await batch.commit();
    }
    return NextResponse.json({
      ok: true,
      removed: Object.keys(remaining).length === 0,
      paymentAccountsCut: toCut.length,
    });
  } catch (error) {
    logger.serverError("DELETE /api/workspace/members", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo quitar" }, { status: 500 });
  }
}
