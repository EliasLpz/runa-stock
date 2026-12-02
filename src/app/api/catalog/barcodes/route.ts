import { NextResponse } from "next/server";
import { z } from "zod";
import { loadWorkspaceActor, roleAtLocation } from "@/entities/member/server";
import { assertModuleOpen } from "@/entities/module-access/server";
import { changeBarcode } from "@/entities/product/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  productId: z.string().min(1).max(128),
  code: z.string().min(1).max(200),
  action: z.enum(["assign", "release"]),
});

/**
 * Asigna o libera un código de barras de un producto (D-3.3), con unicidad por bodega en una
 * transacción. Lo pueden hacer quienes editan el catálogo: admin u operaciones de la principal.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, productId, code, action } = body.data;

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const blocked = assertModuleOpen(actor, "catalog");
  if (blocked) return blocked;
  const role = roleAtLocation(actor, "main");
  if (role !== "admin" && role !== "operaciones") {
    return NextResponse.json(
      { error: "Sólo admin u operaciones de la bodega editan el catálogo" },
      { status: 403 },
    );
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }

  try {
    const result = await changeBarcode(db, {
      workspaceId,
      productId,
      code,
      action,
      actorUid: auth.user.uid,
    });
    if (result.ok) return NextResponse.json({ barcodes: result.barcodes, changed: result.changed });
    switch (result.reason) {
      case "invalid-code":
        return NextResponse.json(
          { error: "Código inválido: sin espacios ni “/”, máximo 64 caracteres" },
          { status: 400 },
        );
      case "product-not-found":
        return NextResponse.json({ error: "El producto no existe" }, { status: 404 });
      case "archived":
        return NextResponse.json({ error: "El producto está archivado" }, { status: 409 });
      case "too-many":
        return NextResponse.json({ error: "Máximo 20 códigos por producto" }, { status: 409 });
      case "taken":
        return NextResponse.json(
          {
            error: `El código ya es de “${result.productName}”`,
            productId: result.productId,
            productName: result.productName,
          },
          { status: 409 },
        );
    }
  } catch (error) {
    logger.serverError("POST /api/catalog/barcodes", error, { workspaceId, productId });
    return NextResponse.json({ error: "No se pudo guardar el código" }, { status: 500 });
  }
}
