import type { Metadata } from "next";
import Link from "next/link";
import { GUIDE_MODULES } from "./_content";

export const metadata: Metadata = {
  title: "Guía de uso",
  description: "Cómo se usa Runa Stock, módulo por módulo.",
};

/** Índice de la guía (Fase 16): una tarjeta por módulo. */
export default function GuiaPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Guía de uso</h1>
        <p className="text-sm text-muted-foreground">
          Cómo se trabaja en Runa Stock, de la compra a la venta. Cada módulo en pocos pasos.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {GUIDE_MODULES.map((guide, index) => (
          <li key={guide.slug}>
            <Link
              href={`/guia/${guide.slug}`}
              className="flex h-full flex-col gap-1.5 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
            >
              <span className="font-mono text-xs text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="font-medium text-foreground">{guide.title}</span>
              <span className="text-sm text-muted-foreground">{guide.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
