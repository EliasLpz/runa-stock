"use client";

import { ShoppingCart, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useModuleAccess } from "@/entities/module-access";
import { useSaleAccess } from "@/entities/team";
import { useFloatingLift } from "@/shared/lib/floating-lift";
import { formatCents } from "@/shared/lib/format";
import { cartDraftTotalCents, cartPieces } from "../model/cart";
import { useQuickCart, useQuickCartStore } from "../model/quick-cart-store";
import { QuickSaleDialog } from "./QuickSaleDialog";

/** Pantallas que ya son una venta o una cotización: ahí el botón flotante tapaba "Registrar" en
 * el teléfono y no aporta nada. */
const HIDDEN_ON = /\/(ventas|cotizaciones)\/nueva\/?$/;

const SPRING = { type: "spring", stiffness: 420, damping: 32 } as const;

/**
 * Se puede armar el carrito de la venta rápida aquí (el botón flotante está): quien vende en la
 * ubicación activa y con Ventas abierto (Fase 19).
 */
export function useCanQuickSell(): boolean {
  const access = useSaleAccess();
  const modules = useModuleAccess();
  return access.canSell && modules.isOpen("sales");
}

/**
 * Botón flotante de venta rápida: sólo quien vende en la ubicación activa.
 *
 * En el teléfono es un círculo con el carrito y el rayo (un óvalo con un ícono solo se leía como
 * un botón roto); en la computadora hay espacio para decir "Venta rápida". Abre un cajón inferior
 * o un diálogo centrado según la pantalla (`QuickSaleDialog`).
 */
export function QuickSaleButton() {
  const access = useSaleAccess();
  // Fase 19: Ventas apagado por bandera o para esta cuenta también quita el botón.
  const modules = useModuleAccess();
  const pathname = usePathname();
  // El carrito también se llena desde Existencias (4-dic-2026): el botón dice cuánto lleva.
  const { lines, open, setOpen } = useQuickCart(access.locationId);
  const pieces = cartPieces(lines);
  // Con una barra de abajo (lo marcado) el botón sube encima de ella, con resorte.
  const lift = useFloatingLift((state) => state.lift);
  // El carrito guardado se recupera ya montado (sin choque con lo que pintó el servidor).
  useEffect(() => {
    void useQuickCartStore.persist.rehydrate();
  }, []);
  if (!access.canSell || !modules.isOpen("sales") || HIDDEN_ON.test(pathname)) return null;
  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          pieces > 0
            ? `Venta rápida: ${pieces} pieza(s), ${formatCents(cartDraftTotalCents(lines))}`
            : "Venta rápida"
        }
        initial={false}
        animate={{ y: -lift }}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
        transition={SPRING}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/30 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:right-6 md:bottom-6 md:h-12 md:w-auto md:gap-2 md:px-5"
      >
        <span className="relative flex" aria-hidden>
          <ShoppingCart className="size-6 md:size-5" />
          {pieces > 0 ? (
            <motion.span
              key={pieces}
              initial={{ scale: 0.4 }}
              animate={{ scale: 1 }}
              transition={SPRING}
              className="absolute -top-3 -right-3.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-primary bg-background px-1 font-mono text-[11px] leading-none text-foreground md:hidden"
            >
              {pieces}
            </motion.span>
          ) : (
            <Zap className="absolute -top-1.5 -right-2 size-3.5 fill-current md:hidden" />
          )}
        </span>
        <span className="hidden text-sm font-medium md:inline" aria-hidden>
          Venta rápida
          {pieces > 0 && (
            <>
              {" "}
              · <span className="font-mono">{pieces}</span> ·{" "}
              <span className="font-mono">{formatCents(cartDraftTotalCents(lines))}</span>
            </>
          )}
        </span>
      </motion.button>
      {/* Por ubicación: al cambiar de ubicación el carrito empieza de cero (traía piezas, precios y
          costos de la otra). */}
      <QuickSaleDialog key={access.locationId} open={open} onOpenChange={setOpen} />
    </>
  );
}
