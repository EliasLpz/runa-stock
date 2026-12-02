"use client";

import { BookOpen, CircleHelp, Lightbulb } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { guideForScreen } from "@/shared/config/guide-content";
import { AppScreenshot } from "@/shared/ui/app-screenshot";
import { ModuleAccessTable } from "@/widgets/guide";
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
  const { flags } = useWorkspaceFeatureFlags(useCurrentWorkspaceId());
  const screen = pathname.startsWith(`/${slug}/`) ? pathname.split("/")[2] : undefined;
  const guide = guideForScreen(screen, flags);
  // La guía ya no está en el menú lateral (Ajustes 9): este ícono es la puerta, así que en una
  // pantalla sin página propia lleva al índice en vez de desaparecer.
  if (!guide) {
    return (
      <Button
        asChild
        variant="ghost"
        size="icon-sm"
        title="Guía de uso"
        className="text-muted-foreground hover:text-primary-text"
      >
        <Link href="/guia" aria-label="Guía de uso">
          <CircleHelp />
        </Link>
      </Button>
    );
  }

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
          {guide.access && <ModuleAccessTable modules={guide.access} />}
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
          <div className="flex flex-wrap gap-2">
            {/* Una página con bandera puede no ser pública todavía (piloto): aquí ya se ve entera. */}
            {!guide.flag && (
              <Button asChild variant="outline" className="w-fit">
                <Link href={`/guia/${guide.slug}`} onClick={() => setOpen(false)}>
                  <BookOpen />
                  Abrir en la guía
                </Link>
              </Button>
            )}
            <Button asChild variant="ghost" className="w-fit">
              <Link href="/guia" onClick={() => setOpen(false)}>
                Ver toda la guía
              </Link>
            </Button>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
