"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { ProductSheet } from "@/widgets/catalog-panel";

export function ProductScreen({ productId }: { productId: string }) {
  return (
    <ModuleGuard module="catalog">
      <ProductSheet productId={productId} />
    </ModuleGuard>
  );
}
