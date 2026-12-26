"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { NAV_GROUPS, isNavItemActive, navHref, type NavItem } from "./nav-items";
import { useNavSectionsStore } from "./nav-config-store";
import { useNavItems } from "./useNavItems";

const SPRING = { type: "spring", bounce: 0.15, duration: 0.35 } as const;

/**
 * Menú del panel por tareas (Fase 28). Un grupo que queda vacío por permisos o banderas desaparece
 * con su título: un rótulo sin nada debajo sólo confunde. "Configuración" va plegada (D-28.1) y se
 * abre sola si la pantalla activa está adentro.
 */
export function NavList({
  slug,
  onNavigate,
  layoutId = "sidebar-active",
  items: only,
}: {
  slug: string;
  onNavigate?: () => void;
  /** Distinto por instancia: la barra y la hoja "Más" no deben compartir el indicador. */
  layoutId?: string;
  /** Sólo estas entradas (la hoja "Más" no repite las pestañas del teléfono). */
  items?: NavItem[];
}) {
  const pathname = usePathname();
  const all = useNavItems();
  const items = only ?? all;
  const openSections = useNavSectionsStore((state) => state.open);
  const toggle = useNavSectionsStore((state) => state.toggle);
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.key),
  })).filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Principal" className="flex flex-col gap-0.5 px-2">
      {groups.map((group, index) => {
        const collapsible = "collapsible" in group && group.collapsible;
        const hasActive = group.items.some((item) => isNavItemActive(item, slug, pathname));
        const open = !collapsible || hasActive || Boolean(openSections[group.key]);
        const links = group.items.map((item) => (
          <NavLink
            key={item.key}
            item={item}
            slug={slug}
            active={isNavItemActive(item, slug, pathname)}
            layoutId={layoutId}
            onNavigate={onNavigate}
          />
        ));
        return (
          <div key={group.key} className="flex flex-col gap-0.5">
            {/* Inicio va solo, sin encabezado (Ajustes 9). */}
            {group.title && collapsible ? (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(group.key, !open)}
                disabled={hasActive}
                className={cn(
                  "flex items-center gap-1 rounded-md px-2.5 pb-1 text-left text-[10px] font-semibold tracking-wider text-muted-foreground/70 uppercase hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground/70",
                  index > 0 && "mt-4",
                )}
              >
                {group.title}
                <motion.span animate={{ rotate: open ? 90 : 0 }} transition={SPRING}>
                  <ChevronRight className="size-3" aria-hidden />
                </motion.span>
              </button>
            ) : group.title ? (
              <span
                className={cn(
                  "px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground/70 uppercase",
                  index > 0 && "mt-4",
                )}
              >
                {group.title}
              </span>
            ) : null}
            {collapsible ? (
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING}
                    className="flex flex-col gap-0.5 overflow-hidden"
                  >
                    {links}
                  </motion.div>
                )}
              </AnimatePresence>
            ) : (
              links
            )}
          </div>
        );
      })}
    </nav>
  );
}

function NavLink({
  item,
  slug,
  active,
  layoutId,
  onNavigate,
}: {
  item: NavItem;
  slug: string;
  active: boolean;
  layoutId: string;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={navHref(item, slug)}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground",
        active && "font-medium text-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId={layoutId}
          className="absolute inset-0 rounded-md bg-muted"
          transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
          aria-hidden
        />
      )}
      <Icon
        className={cn(
          "relative size-4 shrink-0 group-hover:text-primary-text",
          active && "text-primary-text",
        )}
        aria-hidden
      />
      <span className="relative truncate">{item.label}</span>
      {item.badge ? (
        <span className="relative ml-auto rounded-full bg-primary px-1.5 font-mono text-[11px] leading-5 text-primary-foreground">
          {item.badge > 99 ? "99+" : item.badge}
          <span className="sr-only"> pendientes</span>
        </span>
      ) : null}
    </Link>
  );
}
