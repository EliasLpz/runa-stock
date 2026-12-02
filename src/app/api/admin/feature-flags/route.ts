import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { PUBLIC_FLAGS_TAG } from "@/entities/feature-flags/server";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * El super admin acaba de guardar las banderas en `/admin` (lo escribe con el SDK de cliente y la
 * regla de super admin): marca vieja la caché de lo público (guía y landing, Fase 18 §9.5) para
 * que la siguiente visita la rehaga. Sin esto se pone al día sola en un minuto.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  revalidateTag(PUBLIC_FLAGS_TAG, "max");
  return NextResponse.json({ revalidated: true });
}
