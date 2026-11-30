"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { NAV_GROUPS, isNavItemActive, navHref } from "./nav-items";
import { useNavItems } from "./useNavItems";

/**
 * Menú del panel por secciones (patrón de Runa Forge). Un grupo que queda vacío por permisos o
 * banderas desaparece con su título: un rótulo sin nada debajo sólo confunde.
 */
export function NavList({
  slug,
  onNavigate,
  layoutId = "sidebar-active",
}: {
  slug: string;
  onNavigate?: () => void;
  /** Distinto por instancia: la barra y la hoja "Más" no deben compartir el indicador. */
  layoutId?: string;
}) {
  const pathname = usePathname();
  const items = useNavItems();
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.key),
  })).filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Principal" className="flex flex-col gap-0.5 px-2">
      {groups.map((group, index) => (
        <div key={group.key} className="flex flex-col gap-0.5">
          {/* Inicio va solo, sin encabezado (Ajustes 9). */}
          {group.title ? (
            <span
              className={cn(
                "px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground/70 uppercase",
                index > 0 && "mt-4",
              )}
            >
              {group.title}
            </span>
          ) : null}
          {group.items.map((item) => {
            const href = navHref(item, slug);
            const active = isNavItemActive(item, slug, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                href={href}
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
          })}
        </div>
      ))}
    </nav>
  );
}
