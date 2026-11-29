import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GUIDE_MODULES, guideModule } from "../_content";

export function generateStaticParams() {
  return GUIDE_MODULES.map((guide) => ({ modulo: guide.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guia/[modulo]">): Promise<Metadata> {
  const guide = guideModule((await params).modulo);
  return guide ? { title: `${guide.title} · Guía`, description: guide.summary } : {};
}

/** Una página de la guía por módulo (Fase 16). */
export default async function GuiaModuloPage({ params }: PageProps<"/guia/[modulo]">) {
  const { modulo } = await params;
  const guide = guideModule(modulo);
  if (!guide) notFound();
  const index = GUIDE_MODULES.indexOf(guide);
  const previous = GUIDE_MODULES[index - 1] ?? null;
  const next = GUIDE_MODULES[index + 1] ?? null;

  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Link href="/guia" className="text-xs text-muted-foreground hover:text-foreground">
          Guía de uso
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{guide.title}</h1>
        <p className="text-xs text-muted-foreground">{guide.who}</p>
        <p className="text-sm text-foreground">{guide.summary}</p>
      </div>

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
            {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={`/guia/${next.slug}`}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            {next.title}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </article>
  );
}
