import { NextResponse } from "next/server";
import {
  ANNOUNCEMENT_AUDIENCES,
  announcementInputSchema,
  announcementRecipients,
} from "@/entities/campaign/model/announcement";
import { loadAnnouncementCandidates, sendAnnouncement } from "@/entities/campaign/server";
import { InventoryError } from "@/entities/inventory/model/errors";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/** A cuántos llegaría una novedad, por audiencia (sólo super admin). */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  try {
    const candidates = await loadAnnouncementCandidates(db);
    return NextResponse.json(
      Object.fromEntries(
        ANNOUNCEMENT_AUDIENCES.map((audience) => [
          audience,
          announcementRecipients(candidates, audience).length,
        ]),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logger.serverError("GET /api/admin/announcements", error);
    return NextResponse.json({ error: "No se pudo contar" }, { status: 500 });
  }
}

/**
 * Manda una novedad de Runa Stock por correo (Fase 25, D-25.1 y D-25.2): sólo super admin, a los
 * dueños (o dueños y admins) de bodegas activas, en tandas de 100.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const parsed = announcementInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  try {
    const profile = (await db.collection("users").doc(auth.user.uid).get()).data();
    const name =
      typeof profile?.displayName === "string" ? profile.displayName : (auth.user.email ?? null);
    return NextResponse.json(await sendAnnouncement(db, parsed.data, { name }), { status: 201 });
  } catch (error) {
    if (error instanceof InventoryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.serverError("POST /api/admin/announcements", error);
    return NextResponse.json({ error: "No se pudo mandar la novedad" }, { status: 500 });
  }
}
