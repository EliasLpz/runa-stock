import {
  ArrowRight,
  BookOpen,
  Boxes,
  ChartColumn,
  Receipt,
  Send,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { APP_VERSION } from "@/shared/lib/app-version";
import { Badge } from "@/shared/ui/badge";
import { BrandMark } from "@/shared/ui/brand-mark";
import { Button } from "@/shared/ui/button";

const FEATURES = [
  {
    icon: Boxes,
    title: "Compras y cajas surtidas",
    body: "Compra por pieza o por caja, recibe escaneando y conoce el costo real de cada pieza, merma incluida.",
  },
  {
    icon: Send,
    title: "Asignaciones a tus puntos",
    body: "Manda mercancía a crédito, a consignación o pagada, con su precio a punto y su remisión.",
  },
  {
    icon: Receipt,
    title: "Venta rápida desde el teléfono",
    body: "Con pistola o con la cámara, en la bodega o en el punto. Cotizaciones en PDF y WhatsApp.",
  },
  {
    icon: Wallet,
    title: "Quién te debe",
    body: "La cuenta corriente de cada punto, sus pagos y lo más viejo sin cobrar.",
  },
  {
    icon: ChartColumn,
    title: "¿De verdad estás ganando?",
    body: "Rentabilidad por compra, por caja y por producto, con aviso cuando conviene subir el precio.",
  },
  {
    icon: ShoppingBag,
    title: "Tu tienda en línea",
    body: "Una tienda por ubicación con tus colores; los pedidos llegan como tickets.",
  },
];

/** Landing mínima de Runa Stock (Fase 16): qué es, qué resuelve y cómo entrar. */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-background">
      <section className="mx-auto flex w-full max-w-4xl flex-col items-center gap-6 px-6 pt-24 pb-16 text-center">
        <div className="flex items-center gap-3">
          <BrandMark className="size-10" />
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Runa Stock</h1>
        </div>
        <p className="max-w-xl text-lg text-balance text-muted-foreground">
          Inventario para bodegas y sus puntos de venta: compras, asignaciones, ventas, cuenta
          corriente y tienda en línea, en un solo lugar.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/login">
              Entrar
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/guia">
              <BookOpen />
              Ver la guía
            </Link>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Las bodegas nuevas se aprueban antes de operar.
        </p>
      </section>

      <section className="mx-auto w-full max-w-4xl px-6 pb-20">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li
              key={title}
              className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4"
            >
              <Icon className="size-5 text-primary-text" aria-hidden />
              <span className="font-medium text-foreground">{title}</span>
              <span className="text-sm text-muted-foreground">{body}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto border-t border-border">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-muted-foreground">
          <Badge variant="outline" className="font-mono">
            v{APP_VERSION}
          </Badge>
          <nav className="flex gap-4">
            <Link href="/guia" className="hover:text-foreground">
              Guía
            </Link>
            <Link href="/legal/terminos" className="hover:text-foreground">
              Términos
            </Link>
            <Link href="/legal/privacidad" className="hover:text-foreground">
              Privacidad
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
