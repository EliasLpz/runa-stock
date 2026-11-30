"use client";

import { ShoppingCart, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { QuickSaleDialog } from "./QuickSaleDialog";

/** Pantallas que ya son una venta o una cotización: ahí el botón flotante tapaba "Registrar" en
 * el teléfono y no aporta nada. */
const HIDDEN_ON = /\/(ventas|cotizaciones)\/nueva\/?$/;

const SPRING = { type: "spring", stiffness: 420, damping: 32 } as const;

/**
 * Botón flotante de venta rápida: sólo quien vende en la ubicación activa.
 *
 * En el teléfono es un círculo con el carrito y el rayo (un óvalo con un ícono solo se leía como
 * un botón roto); en la computadora hay espacio para decir "Venta rápida". Abre un cajón inferior
 * o un diálogo centrado según la pantalla (`QuickSaleDialog`).
 */
export function QuickSaleButton() {
  const access = useSaleAccess();
  const { flags } = useWorkspaceFeatureFlags(useCurrentWorkspaceId());
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (!access.canSell || !flags.enableSales || HIDDEN_ON.test(pathname)) return null;
  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Venta rápida"
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
        transition={SPRING}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/30 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:right-6 md:bottom-6 md:h-12 md:w-auto md:gap-2 md:px-5"
      >
        <span className="relative flex" aria-hidden>
          <ShoppingCart className="size-6 md:size-5" />
          <Zap className="absolute -top-1.5 -right-2 size-3.5 fill-current md:hidden" />
        </span>
        <span className="hidden text-sm font-medium md:inline">Venta rápida</span>
      </motion.button>
      {/* Por ubicación: al cambiar de ubicación el carrito empieza de cero (traía piezas, precios y
          costos de la otra). */}
      <QuickSaleDialog key={access.locationId} open={open} onOpenChange={setOpen} />
    </>
  );
}
