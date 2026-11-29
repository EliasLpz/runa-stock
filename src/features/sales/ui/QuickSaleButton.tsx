"use client";

import { ShoppingCart } from "lucide-react";
import { useState } from "react";
import { useFeatureFlags } from "@/entities/feature-flags";
import { useSaleAccess } from "@/entities/team";
import { Button } from "@/shared/ui/button";
import { QuickSaleDrawer } from "./QuickSaleDrawer";

/** Botón flotante de venta rápida: sólo quien vende en la ubicación activa. */
export function QuickSaleButton() {
  const access = useSaleAccess();
  const { flags } = useFeatureFlags();
  const [open, setOpen] = useState(false);
  if (!access.canSell || !flags.enableSales) return null;
  return (
    <>
      <Button
        size="lg"
        className="fixed right-4 bottom-20 z-40 h-14 rounded-full shadow-lg md:right-6 md:bottom-6"
        onClick={() => setOpen(true)}
        aria-label="Venta rápida"
      >
        <ShoppingCart />
        <span className="max-sm:sr-only">Vender</span>
      </Button>
      <QuickSaleDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}
