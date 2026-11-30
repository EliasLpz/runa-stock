"use client";

import { motion } from "framer-motion";
import { AppScreenshot } from "@/shared/ui/app-screenshot";

type Shot = { name: string; label: string };

/**
 * Capturas reales del panel, no maquetas: cada imagen sale de `npm run capture:guide` navegando la
 * bodega de presentación (`npm run seed:presentacion`). Si falta una, `AppScreenshot` muestra
 * "captura pendiente".
 * Los nombres son los de `scripts/capture-guide-screenshots.ts`.
 */
const SHOTS: Shot[] = [
  { name: "compra-lote", label: "Compra con lote surtido" },
  { name: "catalogo", label: "Catálogo con precios y códigos" },
  { name: "inventario", label: "Inventario por ubicación y condición" },
  { name: "asignaciones", label: "Asignaciones a puntos" },
  { name: "venta-rapida", label: "Venta rápida" },
  { name: "cuentas", label: "Cuenta corriente de los puntos" },
  { name: "rentabilidad", label: "Rentabilidad por compra" },
  { name: "tickets", label: "Pedidos de la tienda" },
  { name: "tienda", label: "Tienda en línea" },
];

export function ProductShowcase() {
  return (
    <section id="capturas" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto mb-12 flex max-w-xl flex-col items-center gap-3 text-center">
        <span className="flex items-center gap-2 rounded-full border border-border bg-card/50 px-3 py-1">
          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
          <span className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
            Capturas reales, sin maquetas
          </span>
        </span>
        <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">
          Así se ve tu bodega por dentro
        </h2>
        <p className="text-sm text-muted-foreground">
          Toca cualquier captura para verla en grande. Es lo que ves al entrar, en la computadora o
          en el teléfono.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SHOTS.map((shot, index) => (
          <motion.figure
            key={shot.name}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.6, delay: index * 0.05 }}
            className="flex flex-col gap-2"
          >
            <AppScreenshot src={`/assets/guide/${shot.name}.png`} alt={shot.label} />
            <figcaption className="px-1 text-xs text-muted-foreground">{shot.label}</figcaption>
          </motion.figure>
        ))}
      </div>
    </section>
  );
}
