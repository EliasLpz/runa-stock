import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { getPublicFeatureFlags } from "@/entities/feature-flags/server";
import { publicGuideModules } from "@/shared/config/guide-content";

export const metadata: Metadata = {
  title: "Guía de uso",
  description: "Cómo se usa Runa Stock, paso por paso.",
};

/** Introducción de la guía: qué hay en cada paso. El selector de la izquierda salta a cualquiera. */
export default async function GuiaPage() {
  const modules = publicGuideModules(await getPublicFeatureFlags());
  const first = modules[0];
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Guía de uso
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Cómo se trabaja en Runa Stock, de la compra a la venta, en {modules.length} pasos. Sirve
          para cualquier mercancía: lo que cambia de un negocio a otro son tus productos, no la
          forma de trabajar. Empieza por el 1 o salta directo al que necesites.
        </p>
        {first && (
          <Button asChild className="self-start">
            <Link href={`/guia/${first.slug}`}>
              Empezar por el paso 1
              <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {modules.map((guide, index) => (
          <li key={guide.slug}>
            <Link
              href={`/guia/${guide.slug}`}
              className="flex h-full flex-col gap-1.5 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
            >
              <span className="font-mono text-xs text-muted-foreground">
                Paso {String(index + 1).padStart(2, "0")}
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
