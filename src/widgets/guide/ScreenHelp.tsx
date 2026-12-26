"use client";

import { BookOpen, CircleHelp, Lightbulb } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { guideForScreen, type GuideModule } from "@/shared/config/guide-content";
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
import { ModuleAccessTable } from "./AccessTable";

/** La página de la guía de la pantalla abierta (`/{slug}/{pantalla}`), o `null`. */
export function useScreenGuide(): GuideModule | null {
  const pathname = usePathname();
  const slug = useCurrentWorkspaceSlug();
  const { flags } = useWorkspaceFeatureFlags(useCurrentWorkspaceId());
  const screen = pathname.startsWith(`/${slug}/`) ? pathname.split("/")[2] : undefined;
  return guideForScreen(screen, flags);
}

/**
 * "¿Cómo funciona?" (Fase 28, D-28.7): la explicación larga de una pantalla vive aquí, con sus pasos
 * y su captura, y no pintada siempre bajo el título. Va junto al título de la pantalla; el topbar
 * tiene la misma ayuda en "Ayuda".
 */
export function ScreenHelp({
  guide: given,
  variant = "link",
}: {
  /** Por omisión, la de la pantalla abierta. */
  guide?: GuideModule | null;
  /** `link`: texto junto al título; `icon`: botón del topbar. */
  variant?: "link" | "icon";
}) {
  const current = useScreenGuide();
  const guide = given === undefined ? current : given;
  const [open, setOpen] = useState(false);
  if (!guide) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {variant === "icon" ? (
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
        ) : (
          <button
            type="button"
            className="inline-flex w-fit items-center gap-1 text-sm text-primary-text underline-offset-4 hover:underline"
          >
            <CircleHelp className="size-3.5" aria-hidden />
            ¿Cómo funciona?
          </button>
        )}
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
