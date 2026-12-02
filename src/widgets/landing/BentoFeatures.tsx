"use client";

import { motion } from "framer-motion";
import {
  Boxes,
  ChartColumn,
  CreditCard,
  FileText,
  Inbox,
  Palette,
  Receipt,
  ScanLine,
  Send,
  ShoppingBag,
  UserCog,
  Wallet,
  Wrench,
} from "lucide-react";

const FEATURES = [
  {
    icon: Boxes,
    title: "Compras por pieza o por lote surtido",
    description:
      "Registra lo que compras pieza por pieza o como un lote surtido a un solo precio, venga en caja, bolsa o tarima. Al recibirlo, el costo del lote se reparte entre lo que traía y la merma queda en cero.",
    span: "sm:col-span-2 sm:row-span-2",
  },
  {
    icon: ScanLine,
    title: "Escanea con pistola o con la cámara",
    description:
      "La pistola lee sin darle clic a nada; en el teléfono, la cámara. Para recibir, vender y buscar.",
    span: "",
  },
  {
    icon: Send,
    title: "Asignaciones a tus puntos",
    description:
      "Manda mercancía a crédito, a consignación o pagada, con su precio a punto y su remisión en PDF.",
    span: "",
  },
  {
    icon: Receipt,
    title: "Venta rápida",
    description: "Escanea, cobra y listo. O venta con cliente, cobro parcial y saldo pendiente.",
    span: "",
  },
  {
    icon: Wallet,
    title: "Quién te debe",
    description: "La cuenta corriente de cada punto, sus pagos y lo más viejo sin cobrar.",
    span: "",
  },
  {
    icon: ChartColumn,
    title: "¿De verdad estás ganando?",
    description:
      "Rentabilidad por compra, por lote y por producto, con aviso cuando conviene subir un precio.",
    span: "",
  },
  {
    icon: Wrench,
    title: "Merma, detalles y reparaciones",
    description:
      "Cada pieza con su condición. Lo que se manda a reparar regresa con su costo nuevo.",
    span: "",
  },
  {
    icon: FileText,
    title: "Cotizaciones",
    description: "En PDF o por WhatsApp, y se vuelven venta cuando el cliente acepta.",
    span: "",
  },
  {
    icon: ShoppingBag,
    title: "Tu tienda en línea",
    description:
      "Una por ubicación, con tus colores y cada calidad con su precio; el cliente pide sin crear cuenta.",
    span: "",
  },
  {
    icon: Inbox,
    title: "Pedidos como tickets",
    description: "Cada pedido llega a un tablero y el cliente ve cómo va en su página.",
    span: "",
  },
  {
    icon: UserCog,
    title: "Tu gente, con su rol",
    description:
      "Admin, ventas u operaciones, por ubicación. El punto ve lo que hay sin ver tus costos.",
    span: "",
  },
  {
    icon: Palette,
    title: "Tu marca, en tu dominio",
    description:
      "Tus colores y tu logo. Con dominio propio: tu tienda en tu dirección, tu app con tu ícono y tu enlace con tu nombre en WhatsApp.",
    span: "",
  },
];

/** Renglón de cobro en línea (Fase 18): sólo con la bandera global encendida (§9.5). */
const ONLINE_PAYMENTS_FEATURE = {
  icon: CreditCard,
  title: "Cobra en línea con Mercado Pago",
  description:
    "Cada tienda conecta su cuenta: el cliente paga con tarjeta, saldo u OXXO y el abono aparece solo en la venta. Sin comisión de Runa Stock.",
  span: "",
};

export function BentoFeatures({ onlinePayments = false }: { onlinePayments?: boolean }) {
  const features = onlinePayments
    ? [...FEATURES.slice(0, 9), ONLINE_PAYMENTS_FEATURE, ...FEATURES.slice(9)]
    : FEATURES;
  return (
    <section id="funciones" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">
          Para cualquier giro que compre y revenda
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Electrónica, juguetes, ropa o abarrotes: si compras mercancía y la mueves entre tu bodega
          y tus puntos de venta, esto es para ti.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {features.map((feature, index) => (
          <motion.div
            key={feature.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.6, delay: index * 0.04 }}
            whileHover={{ y: -3 }}
            className={`group rounded-2xl bg-card/60 p-6 ring-1 ring-border transition-shadow duration-300 hover:shadow-[0_12px_32px_-12px_var(--primary)] ${feature.span}`}
          >
            <feature.icon className="size-6 text-primary-text transition-transform duration-300 group-hover:scale-110" />
            <h3 className="mt-4 text-base font-medium text-foreground">{feature.title}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{feature.description}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
