"use client";

import { BookOpen, CircleHelp, Lightbulb } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { guideForScreen } from "@/shared/config/guide-content";
import { AppScreenshot } from "@/shared/ui/app-screenshot";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/responsive-dialog";

/**
 * Ayuda de la pantalla (patrón `SectionHelpButton` de Runa Forge): abre la página de la guía que
 * explica este módulo, con su captura, sin salir de lo que estabas haciendo. Hace falta porque los
 * textos de los estados vacíos dejan de verse en cuanto la pantalla tiene datos.
 */
export function ModuleHelpButton({ slug }: { slug: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const screen = pathname.startsWith(`/${slug}/`) ? pathname.split("/")[2] : undefined;
  const guide = guideForScreen(screen);
  if (!guide) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Ayuda: ${guide.title}`}
          title="Ayuda de esta pantalla"
          className="text-muted-foreground hover:text-primary-text"
        >
          <CircleHelp />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{guide.title}</DialogTitle>
          <DialogDescription>{guide.summary}</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-5">
          {guide.screenshot && (
            <AppScreenshot
              src={`/assets/guide/${guide.screenshot.name}.png`}
              alt={guide.screenshot.alt}
            />
          )}
          <ol className="flex flex-col gap-3">
            {guide.steps.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted font-mono text-xs text-foreground">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-medium text-foreground">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {guide.tips.length > 0 && (
            <ul className="flex flex-col gap-2 rounded-lg bg-muted p-3">
              {guide.tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-sm text-foreground">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {tip}
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="outline" className="w-fit">
            <Link href={`/guia/${guide.slug}`} onClick={() => setOpen(false)}>
              <BookOpen />
              Abrir en la guía
            </Link>
          </Button>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
