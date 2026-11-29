"use client";

import { ShoppingCart } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { Button } from "@/shared/ui/button";
import { QuickSaleDrawer } from "./QuickSaleDrawer";

/** Pantallas que ya son una venta o una cotización: ahí el botón flotante tapaba "Registrar" en
 * el teléfono y no aporta nada. */
const HIDDEN_ON = /\/(ventas|cotizaciones)\/nueva\/?$/;

/** Botón flotante de venta rápida: sólo quien vende en la ubicación activa. */
export function QuickSaleButton() {
  const access = useSaleAccess();
  const { flags } = useWorkspaceFeatureFlags(useCurrentWorkspaceId());
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (!access.canSell || !flags.enableSales || HIDDEN_ON.test(pathname)) return null;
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
