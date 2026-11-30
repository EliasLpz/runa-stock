"use client";

import { Check, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { resolveUsernameOwner, validateUsername } from "@/entities/username";
import { generateSlug } from "@/shared/lib/slugify";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

export type Availability = "idle" | "checking" | "free" | "own" | "taken" | "invalid";

/**
 * Nombre y enlace de una bodega con la disponibilidad del enlace en vivo. El enlace sale del
 * nombre mientras no se toque a mano. Un enlace que ya fue de esta bodega (alias) se puede volver
 * a usar.
 */
export function useIdentityDraft(workspaceId: string, initial: { name: string; username: string }) {
  const [name, setName] = useState(initial.name);
  const [username, setUsername] = useState(initial.username);
  const [touched, setTouched] = useState(false);
  const [checked, setChecked] = useState<{ slug: string; result: Availability } | null>(null);
  const validation = validateUsername(username);
  const slug = validation.ok ? validation.username : null;

  useEffect(() => {
    if (!slug || slug === initial.username) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      resolveUsernameOwner(slug)
        .then((owner) => {
          if (cancelled) return;
          setChecked({
            slug,
            result: owner === null ? "free" : owner === workspaceId ? "own" : "taken",
          });
        })
        .catch(() => {
          if (!cancelled) setChecked({ slug, result: "idle" });
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug, workspaceId, initial.username]);

  const availability: Availability = !validation.ok
    ? "invalid"
    : slug === initial.username
      ? "own"
      : checked?.slug === slug
        ? checked.result
        : "checking";
  const changed = name.trim() !== initial.name || slug !== initial.username;
  const ready =
    name.trim().length > 0 && changed && (availability === "free" || availability === "own");

  return {
    name,
    username,
    slug,
    validation,
    availability,
    ready,
    setName: (next: string) => {
      setName(next);
      if (!touched) setUsername(generateSlug(next));
    },
    setUsername: (next: string) => {
      setTouched(true);
      setUsername(next.toLowerCase().replace(/\s+/g, "-"));
    },
  };
}

export type IdentityDraft = ReturnType<typeof useIdentityDraft>;

export function IdentityFields({ draft, idPrefix }: { draft: IdentityDraft; idPrefix: string }) {
  const message =
    draft.availability === "invalid" && !draft.validation.ok
      ? draft.validation.message
      : draft.availability === "taken"
        ? "Ese enlace ya lo usa otra bodega"
        : draft.availability === "free"
          ? "Disponible"
          : draft.availability === "own"
            ? "Es de esta bodega"
            : draft.availability === "checking"
              ? "Revisando…"
              : "";
  const bad = draft.availability === "invalid" || draft.availability === "taken";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>Nombre de la bodega</Label>
        <Input
          id={`${idPrefix}-name`}
          value={draft.name}
          maxLength={80}
          onChange={(event) => draft.setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-slug`}>Enlace</Label>
        <div className="flex items-center rounded-md border border-input bg-transparent focus-within:ring-[3px] focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive">
          <span className="shrink-0 pl-3 font-mono text-sm text-muted-foreground">/</span>
          <Input
            id={`${idPrefix}-slug`}
            value={draft.username}
            maxLength={40}
            className="border-0 pl-0.5 font-mono shadow-none focus-visible:ring-0"
            aria-invalid={bad}
            aria-describedby={`${idPrefix}-slug-help`}
            onChange={(event) => draft.setUsername(event.target.value)}
          />
          <span className="shrink-0 pr-3" aria-hidden>
            {draft.availability === "checking" ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : bad ? (
              <X className="size-4 text-destructive" />
            ) : draft.availability === "free" || draft.availability === "own" ? (
              <Check className="size-4 text-primary-text" />
            ) : null}
          </span>
        </div>
        <p
          id={`${idPrefix}-slug-help`}
          className={bad ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          aria-live="polite"
        >
          {message ? `${message}. ` : ""}Es el primer pedazo de la dirección del panel y de la
          tienda. Minúsculas, números y guiones.
        </p>
      </div>
    </div>
  );
}
