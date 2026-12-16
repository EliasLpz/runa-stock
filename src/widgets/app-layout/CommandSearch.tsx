"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { matchesSearch } from "@/shared/lib/text";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { navHref } from "./nav-items";
import { useQuickActions } from "./useQuickActions";
import { useNavItems } from "./useNavItems";

type Entry = {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  fields: string[];
  run: () => void;
};

/**
 * "Ir a…" (D-28.6): busca acciones y pantallas con las palabras de quien lo usa ("stock", "abono",
 * "llegó"), no con las del menú. Lupa en el topbar y Ctrl/⌘ + K. Sólo lo que la sesión puede ver:
 * las mismas entradas que el menú y las mismas acciones que Inicio.
 */
export function CommandSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Buscar en el sistema (Ctrl + K)"
        title="Buscar (Ctrl + K)"
        className="text-muted-foreground hover:text-primary-text md:w-auto md:gap-2 md:border md:border-border md:px-2.5"
        onClick={() => setOpen(true)}
      >
        <Search />
        <span className="hidden text-sm md:inline">Buscar</span>
        <kbd className="hidden rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground lg:inline">
          Ctrl K
        </kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[calc(env(safe-area-inset-top,0px)+1rem)] translate-y-0 gap-0 p-0 sm:top-[12vh] sm:max-w-lg"
        >
          <DialogTitle className="sr-only">Ir a…</DialogTitle>
          <DialogDescription className="sr-only">
            Escribe lo que quieres hacer o la pantalla que buscas.
          </DialogDescription>
          {open && <CommandList onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CommandList({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const slug = useCurrentWorkspaceSlug();
  const items = useNavItems();
  const { actions, run } = useQuickActions();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const listId = useId();

  const entries: Entry[] = [
    ...actions.map((action) => ({
      id: `action-${action.key}`,
      label: action.label,
      hint: action.hint,
      icon: action.icon,
      fields: [action.label, action.hint, ...action.keywords],
      run: () => run(action),
    })),
    ...items.map((item) => ({
      id: `screen-${item.key}`,
      label: item.label,
      hint: "Ir a la pantalla",
      icon: item.icon,
      fields: [item.label, ...(item.keywords ?? [])],
      run: () => {
        const href = navHref(item, slug);
        if (href !== pathname) router.push(href);
      },
    })),
  ];
  const visible = entries.filter((entry) => matchesSearch(query, entry.fields));
  const active = Math.min(cursor, Math.max(visible.length - 1, 0));

  function choose(entry: Entry | undefined) {
    if (!entry) return;
    onDone();
    entry.run();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((active + 1) % Math.max(visible.length, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((active - 1 + visible.length) % Math.max(visible.length, 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(visible[active]);
    }
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCursor(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="¿Qué quieres hacer? (vender, meter mercancía, abono…)"
          aria-label="Buscar acción o pantalla"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={visible[active] ? `${listId}-${visible[active].id}` : undefined}
          className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>
      <ul id={listId} role="listbox" className="max-h-[60dvh] overflow-y-auto p-1.5">
        {visible.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            Nada con “{query}”. Prueba con otra palabra.
          </li>
        )}
        {visible.map((entry, index) => {
          const Icon = entry.icon;
          const selected = index === active;
          return (
            <li
              key={entry.id}
              id={`${listId}-${entry.id}`}
              role="option"
              aria-selected={selected}
              onMouseMove={() => setCursor(index)}
              onClick={() => choose(entry)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5",
                selected && "bg-muted",
              )}
            >
              <Icon className="size-4 shrink-0 text-primary-text" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm text-foreground">{entry.label}</span>
                <span className="truncate text-xs text-muted-foreground">{entry.hint}</span>
              </span>
              {selected && (
                <CornerDownLeft className="hidden size-3.5 text-muted-foreground sm:block" />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
