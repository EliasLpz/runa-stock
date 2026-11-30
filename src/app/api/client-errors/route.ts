import { NextResponse } from "next/server";
import { clientErrorReportSchema } from "@/shared/lib/client-error-report";
import { buildErrorEvent } from "@/shared/lib/error-event";

/**
 * Errores del navegador hacia Error Reporting (fase 2, F2-2). Los manda `client-error-sink.ts`
 * (logger en producción, `error.tsx`, `window.onerror`).
 *
 * Es pública a propósito: la tienda y el login también fallan, y ahí no hay sesión. Por eso no
 * confía en nada del cuerpo:
 *
 * - Tope de tamaño (16 KB) antes de parsear y esquema estricto con topes por campo.
 * - Límite por IP y por instancia en memoria. Cloud Run puede tener varias instancias y cada una
 *   cuenta por su lado; no es un candado, es un freno para que un bucle o un abuso no infle los
 *   logs. Sin Firestore: escribir un contador por error costaría más que el log.
 * - El uid lo declara el navegador: sirve para cruzar con la cuenta, no prueba nada.
 *
 * Responde 204 siempre que acepta (el navegador no hace nada con la respuesta) y no escribe en
 * Firestore ni en Storage.
 */

const MAX_BODY_BYTES = 16_000;
const WINDOW_MS = 60_000;
const MAX_PER_IP = 20;
const MAX_PER_INSTANCE = 300;

type Bucket = { count: number; startedAt: number };
const perIp = new Map<string, Bucket>();
let instanceBucket: Bucket = { count: 0, startedAt: 0 };

function take(bucket: Bucket | undefined, now: number, limit: number, cost: number): Bucket | null {
  const current =
    !bucket || now - bucket.startedAt >= WINDOW_MS ? { count: 0, startedAt: now } : bucket;
  if (current.count + cost > limit) return null;
  return { count: current.count + cost, startedAt: current.startedAt };
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "desconocida";
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = clientErrorReportSchema.safeParse(json);
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const report = parsed.data;
  const now = Date.now();
  const ip = clientIp(request);
  const cost = report.errors.length;

  // Si la instancia ya está saturada no se cobra a la IP: el envío se rechaza entero.
  const nextInstance = take(instanceBucket, now, MAX_PER_INSTANCE, cost);
  const nextIp = take(perIp.get(ip), now, MAX_PER_IP, cost);
  if (!nextInstance || !nextIp) return new NextResponse(null, { status: 429 });
  instanceBucket = nextInstance;
  perIp.set(ip, nextIp);
  if (perIp.size > 5_000) perIp.clear();

  const userAgent = request.headers.get("user-agent") ?? undefined;
  for (const item of report.errors) {
    console.error(
      JSON.stringify(
        buildErrorEvent({
          service: "web",
          scope: item.scope,
          context: item.context,
          error: { name: item.name, message: item.message, stack: item.stack },
          httpRequest: { method: "GET", url: item.page, userAgent },
          user: report.uid ?? null,
          version: report.version,
          extra: item.extra,
        }),
      ),
    );
  }

  return new NextResponse(null, { status: 204 });
}
