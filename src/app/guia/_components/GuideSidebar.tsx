"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/shared/lib/utils";

export type GuideSidebarModule = { slug: string; title: string };

/**
 * Selector de pasos de la guía (patrón de Runa Forge): todos los pasos a la vista, numerados desde
 * el 1, para saltar directo a cualquiera sin pasar por los demás. En escritorio es una columna fija
 * a un lado; en el teléfono, una tira que se desliza de lado y se centra en el paso abierto.
 */
export function GuideSidebar({ modules }: { modules: GuideSidebarModule[] }) {
  const pathname = usePathname();
  const items = [
    { href: "/guia", label: "Introducción", number: null as number | null },
    ...modules.map((guide, index) => ({
      href: `/guia/${guide.slug}`,
      label: guide.title,
      number: index + 1,
    })),
  ];
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav aria-label="Pasos de la guía">
      <ol className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                ref={active ? activeRef : undefined}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:whitespace-normal",
                  active && "text-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="guide-sidebar-active"
                    className="absolute inset-0 rounded-md bg-muted"
                    transition={{ type: "spring", bounce: 0.25, duration: 0.4 }}
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[11px]",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground",
                  )}
                  aria-hidden
                >
                  {item.number ?? "·"}
                </span>
                <span className="relative z-10">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
