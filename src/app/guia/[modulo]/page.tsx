import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppScreenshot } from "@/shared/ui/app-screenshot";
import { getPublicFeatureFlags } from "@/entities/feature-flags/server";
import { GUIDE_MODULES, guideModule, publicGuideModules } from "@/shared/config/guide-content";
import { ModuleAccessTable, RolesAccessTable } from "@/widgets/guide";

export function generateStaticParams() {
  return GUIDE_MODULES.map((guide) => ({ modulo: guide.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guia/[modulo]">): Promise<Metadata> {
  const guide = guideModule((await params).modulo);
  const visible = guide && publicGuideModules(await getPublicFeatureFlags()).includes(guide);
  return visible ? { title: `${guide.title} · Guía`, description: guide.summary } : {};
}

/**
 * Una página de la guía por módulo (Fase 16). `params` se espera dentro de `<Suspense>` para que la
 * navegación entre pasos sea instantánea con `cacheComponents` (guía "instant-shell-url-data").
 */
export default function GuiaModuloPage({ params }: PageProps<"/guia/[modulo]">) {
  return (
    <Suspense fallback={null}>
      <GuideStepContent params={params} />
    </Suspense>
  );
}

async function GuideStepContent({ params }: { params: PageProps<"/guia/[modulo]">["params"] }) {
  const { modulo } = await params;
  // Con la bandera global apagada o en piloto, la página de cobro en línea no existe (§9.5).
  const modules = publicGuideModules(await getPublicFeatureFlags());
  const guide = modules.find((entry) => entry.slug === modulo);
  if (!guide) notFound();
  const index = modules.indexOf(guide);
  const previous = modules[index - 1] ?? null;
  const next = modules[index + 1] ?? null;

  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-xs text-muted-foreground">
          Paso {index + 1} de {modules.length}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{guide.title}</h1>
        <p className="text-xs text-muted-foreground">{guide.who}</p>
        <p className="text-sm text-foreground">{guide.summary}</p>
      </div>

      {guide.screenshot && (
        <AppScreenshot
          src={`/assets/guide/${guide.screenshot.name}.png`}
          alt={guide.screenshot.alt}
        />
      )}

      {/* Junto a la captura, quién entra a esa pantalla: sale de la matriz de permisos. */}
      {guide.access && <ModuleAccessTable modules={guide.access} />}

      <ol className="flex flex-col gap-4">
        {guide.steps.map((step, stepIndex) => (
          <li key={step.title} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted font-mono text-xs text-foreground">
              {stepIndex + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-semibold text-foreground">{step.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      {guide.rolesTable && <RolesAccessTable />}

      {guide.tips.length > 0 && (
        <ul className="flex flex-col gap-2 rounded-xl border border-border bg-muted p-4">
          {guide.tips.map((tip) => (
            <li key={tip} className="flex items-start gap-2 text-sm text-foreground">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              {tip}
            </li>
          ))}
        </ul>
      )}

      <nav className="flex flex-wrap justify-between gap-3 border-t border-border pt-4 text-sm">
        {previous ? (
          <Link
            href={`/guia/${previous.slug}`}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {index}. {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={`/guia/${next.slug}`}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            {index + 2}. {next.title}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </article>
  );
}
