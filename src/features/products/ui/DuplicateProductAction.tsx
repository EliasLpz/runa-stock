"use client";

import { Copy, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { copyName, duplicateProductInput, type Product } from "@/entities/product";
import { useCurrentUserId } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { EMPTY_PRICE_TIERS, type PriceTiers } from "@/entities/product-pricing";
import { centsToInput } from "@/shared/lib/money";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { saveProduct } from "../api/save-product";

/**
 * Duplicar desde la fila, con confirmación (patrón de Runa Forge): en el teléfono las acciones
 * son íconos chicos y un toque de más creaba un producto fantasma. El diálogo dice qué nombre
 * llevará la copia, que es lo que se busca en la tabla justo después. Copia datos y precios; los
 * códigos (D-3.3) y las fotos no.
 */
export function DuplicateProductAction({
  workspaceId,
  product,
  tiers,
  canSetDirectPrice,
  existingNames,
  onDuplicated,
}: {
  workspaceId: string;
  product: Product;
  tiers: PriceTiers;
  canSetDirectPrice: boolean;
  existingNames: string[];
  onDuplicated?: (productId: string) => void;
}) {
  const uid = useCurrentUserId();
  const [busy, setBusy] = useState(false);
  const name = copyName(product.name, existingNames);

  async function duplicate() {
    setBusy(true);
    try {
      const {
        publicPriceCents,
        directPriceCents: direct,
        ...copy
      } = duplicateProductInput(product, tiers.preferredCents, name);
      const result = await saveProduct({
        workspaceId,
        actorUid: uid,
        product: null,
        values: {
          ...copy,
          publicPrice: centsToInput(publicPriceCents),
          directPrice: centsToInput(direct),
          wholesalePrice: centsToInput(tiers.wholesaleCents),
          wholesaleMinQty: tiers.wholesaleMinQty === null ? "" : String(tiers.wholesaleMinQty),
        },
        gallery: [],
        canSetDirectPrice,
        previousTiers: EMPTY_PRICE_TIERS,
      });
      toast.success(`"${name}" creado`, {
        description:
          "Ponle sus códigos y fotos cuando lo edites. Está oculto de la tienda en línea.",
      });
      onDuplicated?.(result.productId);
    } catch (error) {
      logger.firestoreError("DuplicateProductAction", error, {
        path: `workspaces/${workspaceId}/products`,
      });
      toast.error("No se pudo duplicar el producto");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={`Duplicar ${product.name}`}
          title="Duplicar"
        >
          {busy ? <Loader2 className="animate-spin" /> : <Copy />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Duplicar &quot;{product.name}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>
            Se creará &quot;{name}&quot; con la misma marca, modelo, categoría, proveedor, rastreo y
            precios. Los códigos de barras y las fotos no se copian.
            <span className="mt-2 block">
              Nace oculto de la tienda en línea: actívalo desde el catálogo cuando esté listo.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => void duplicate()}>Duplicar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
