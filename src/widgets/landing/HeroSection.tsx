"use client";

import { motion } from "framer-motion";
import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { APP_VERSION } from "@/shared/lib/app-version";
import { Button } from "@/shared/ui/button";

/** Título grande, versión visible arriba y la entrada (estructura de Runa Forge). */
export function HeroSection() {
  return (
    <section className="relative overflow-hidden px-4 pt-16 pb-24 sm:px-6 sm:pt-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
          backgroundSize: "42px 42px",
        }}
      />
      <div
        aria-hidden
        className="absolute top-0 left-1/2 h-[420px] w-[720px] max-w-[200%] -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]"
      />

      <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-8 text-center">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
          className="flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5"
        >
          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
          <span className="font-mono text-xs text-primary-text">
            v{APP_VERSION} · Inventario para bodegas y puntos de venta
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.2, duration: 0.6, delay: 0.05 }}
          className="max-w-3xl text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl lg:text-6xl"
        >
          Tu inventario, de la compra a la venta, en la bodega y en cada punto
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.2, duration: 0.6, delay: 0.1 }}
          className="max-w-2xl text-base text-balance text-muted-foreground sm:text-lg"
        >
          Compra por pieza o por lote surtido, recibe escaneando, reparte a tus puntos y vende desde
          el teléfono. Runa Stock te dice cuánto te costó cada pieza, quién te debe y si de verdad
          estás ganando, vendas lo que vendas.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.2, duration: 0.6, delay: 0.15 }}
          className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row"
        >
          <Button asChild size="lg">
            <Link href="/login">
              Entrar a mi bodega
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/guia">
              <BookOpen className="size-4" />
              Ver la guía
            </Link>
          </Button>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="-mt-2 font-mono text-xs text-muted-foreground"
        >
          Las bodegas nuevas se aprueban antes de operar.
        </motion.p>
      </div>
    </section>
  );
}
