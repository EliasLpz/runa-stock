import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendLowStockDigests } from "@/entities/inventory/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import {
  emailBaseUrl,
  loadWorkspaceEmailBrand,
  mexicoDay,
  sendWorkspaceEmail,
} from "@/shared/api/email/server";
import { renderEmail } from "@/shared/api/email/layout";
import { logger } from "@/shared/lib/logger";

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Correo diario de existencia baja (Fase 24, D-24.5). Lo llama Cloud Scheduler a las 8 AM de
 * México con `Authorization: Bearer {CRON_SECRET}` (runbook §7.3). Sin la clave en el servidor, 503.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Sin CRON_SECRET" }, { status: 503 });
  if (!authorized(request, secret)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const now = Date.now();
  try {
    const result = await sendLowStockDigests(db, {
      now,
      send: async (input) => {
        const brand = await loadWorkspaceEmailBrand(db, input.workspaceId);
        const path = input.locationId === "main" ? "inventario" : "existencias";
        const count = input.rows.length;
        const email = renderEmail({
          brand,
          preheader: `${count} producto${count === 1 ? "" : "s"} en su mínimo en ${input.where}`,
          title: `Se está acabando en ${input.where}`,
          paragraphs: [
            count === 1
              ? "Este producto llegó a su mínimo y no se ha resurtido:"
              : `Estos ${count} productos llegaron a su mínimo y no se han resurtido:`,
          ],
          rows: input.rows.map((row) => ({
            label: row.productName,
            value:
              row.qty <= 0 ? `Agotado (mín. ${row.min})` : `Quedan ${row.qty} (mín. ${row.min})`,
          })),
          cta: { label: "Ver existencias", url: `${emailBaseUrl()}/${input.slug}/${path}` },
          footnote:
            "Te llegó porque eres admin de esta ubicación. El mínimo de cada producto se cambia en Existencias y este correo se apaga en Inicio → Se está acabando.",
        });
        const sent = await sendWorkspaceEmail(db, {
          workspaceId: input.workspaceId,
          template: "existencia-baja",
          logId: `existencia-baja__${input.locationId}__${mexicoDay(now)}__${input.uid}`,
          to: input.to,
          subject: `Se está acabando en ${input.where}`,
          fromName: brand.name,
          actorUid: null,
          now,
          ...email,
        });
        return sent.status === "sent";
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    logger.serverError("POST /api/cron/low-stock", error, {});
    return NextResponse.json({ error: "No se pudo mandar el resumen" }, { status: 500 });
  }
}
