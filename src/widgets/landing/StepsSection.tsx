"use client";

import { motion } from "framer-motion";
import { PackageCheck, Send, ShoppingCart } from "lucide-react";

const STEPS = [
  {
    icon: PackageCheck,
    title: "Compra y recibe",
    description:
      "Da de alta tu catálogo, registra la compra y recíbela escaneando. Así nace tu inventario con su costo real.",
  },
  {
    icon: Send,
    title: "Reparte a tus puntos",
    description:
      "Asigna mercancía a cada punto con su precio y su forma de pago. La cuenta corriente se lleva sola.",
  },
  {
    icon: ShoppingCart,
    title: "Vende y cobra",
    description:
      "En la bodega, en el punto o en tu tienda en línea. Cada venta descuenta inventario y suma a tus reportes.",
  },
];

export function StepsSection() {
  return (
    <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto mb-12 max-w-xl text-center">
        <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">Cómo funciona</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          De la primera compra a la primera venta, en tres pasos.
        </p>
      </div>

      <div className="relative grid gap-8 sm:grid-cols-3">
        <div
          aria-hidden
          className="absolute top-6 right-[16.5%] left-[16.5%] hidden h-px bg-gradient-to-r from-border via-primary/40 to-border sm:block"
        />
        {STEPS.map((step, index) => (
          <motion.div
            key={step.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.5, delay: index * 0.1 }}
            className="relative flex flex-col items-center gap-3 text-center"
          >
            <div className="relative z-10 flex size-12 items-center justify-center rounded-full border border-primary/40 bg-background">
              <step.icon className="size-5 text-primary-text" />
            </div>
            <span className="font-mono text-xs text-muted-foreground">0{index + 1}</span>
            <h3 className="text-base font-medium text-foreground">{step.title}</h3>
            <p className="max-w-xs text-sm text-muted-foreground">{step.description}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
