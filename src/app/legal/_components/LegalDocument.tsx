import { LEGAL_LAST_UPDATED, type LegalSection } from "@/shared/lib/legal-content";

export function LegalDocument({ title, sections }: { title: string; sections: LegalSection[] }) {
  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="text-xs text-muted-foreground">Última actualización: {LEGAL_LAST_UPDATED}</p>
      </div>
      <div className="flex flex-col gap-7">
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {section.title}
            </h2>
            {section.body.map((paragraph, index) => (
              <p key={index} className="text-sm leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
