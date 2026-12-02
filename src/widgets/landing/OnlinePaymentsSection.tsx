"use client";

import { motion } from "framer-motion";
import { BadgePercent, Banknote, Link2, Truck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";

const POINTS = [
  {
    icon: Banknote,
    title: "El dinero cae directo en tu cuenta",
    description:
      "Cada tienda conecta su propia cuenta de Mercado Pago. Runa Stock no recibe ni retiene tu dinero.",
  },
  {
    icon: BadgePercent,
    title: "Sin comisión de Runa Stock",
    description: "Sólo la de Mercado Pago, la misma que ya pagas con tu terminal.",
  },
  {
    icon: Link2,
    title: "Al confirmar o al pedir",
    description:
      "Manda el enlace de pago por WhatsApp o deja que tu tienda cobre al pedir. El abono se registra solo.",
  },
  {
    icon: Truck,
    title: "Envíos con su costo",
    description:
      "Fijo, gratis desde cierto monto o aparte. El cliente ve su pedido en camino con la guía.",
  },
];

/** "Cobra en línea con Mercado Pago" (Fase 18, §9.5): sólo con la bandera global encendida. */
export function OnlinePaymentsSection() {
  return (
    <section id="cobro-en-linea" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">
          Cobra en línea con Mercado Pago
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Tus clientes pagan con tarjeta, saldo o en OXXO desde tu tienda o desde el enlace que les
          mandas. Facturas, reembolsos y garantías siguen siendo tuyos, como en mostrador.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {POINTS.map((point, index) => (
          <motion.div
            key={point.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.5, delay: index * 0.06 }}
            className="flex flex-col gap-2 rounded-2xl bg-card/60 p-5 ring-1 ring-border"
          >
            <point.icon className="size-5 text-primary-text" aria-hidden />
            <h3 className="text-sm font-medium text-foreground">{point.title}</h3>
            <p className="text-sm text-muted-foreground">{point.description}</p>
          </motion.div>
        ))}
      </div>
      <div className="mt-8 flex justify-center">
        <Button asChild variant="outline">
          <Link href="/guia/cobro-en-linea">Cómo funciona, paso por paso</Link>
        </Button>
      </div>
    </section>
  );
}
