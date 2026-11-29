import { NextResponse } from "next/server";
import { loadWorkspaceActor, roleAtLocation } from "@/entities/member/server";
import { lookupBarcode } from "@/entities/product/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Producto por código (lo usa el escáner, Fases 4 y 7): `?workspaceId=&code=`. Lo puede usar
 * cualquiera que trabaje en la bodega activa, igual que la lectura del catálogo. El precio de venta
 * directa sólo viaja a admin y ventas de la principal (D-3.1); el costo nunca.
 */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const params = new URL(request.url).searchParams;
  const workspaceId = params.get("workspaceId") ?? "";
  const code = params.get("code") ?? "";
  if (!workspaceId || !code || code.length > 200) {
    return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  }

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const hasAnyLocation =
    actor.isOwner ||
    actor.isPlatformAdmin ||
    Object.keys(actor.access).some((location) => roleAtLocation(actor, location) !== null);
  if (!hasAnyLocation) {
    return NextResponse.json({ error: "Sin acceso a esta bodega" }, { status: 403 });
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }

  try {
    const found = await lookupBarcode(db, workspaceId, code);
    if (!found) return NextResponse.json({ error: "Código no registrado" }, { status: 404 });
    const mainRole = roleAtLocation(actor, "main");
    let directPriceCents: number | null | undefined;
    if (mainRole === "admin" || mainRole === "ventas") {
      const pricing = await db
        .collection("workspaces")
        .doc(workspaceId)
        .collection("productPricing")
        .doc(found.productId)
        .get();
      const value = pricing.data()?.directPriceCents;
      directPriceCents = typeof value === "number" ? value : null;
    }
    return NextResponse.json({
      product: { id: found.productId, ...found.product },
      ...(directPriceCents !== undefined ? { directPriceCents } : {}),
    });
  } catch (error) {
    logger.serverError("GET /api/catalog/lookup", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo buscar el código" }, { status: 500 });
  }
}
