"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import { isNavItemActive, navHref, splitMobileTabs } from "./nav-items";
import { NavList } from "./NavList";
import { useNavItems } from "./useNavItems";

const TAB_CLASS =
  "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground";

/**
 * Navegación inferior en móvil: el punto vende desde el teléfono. Las pestañas salen por tarea y
 * rol (`MOBILE_TAB_PRIORITY`, D-28.3); con más de cinco módulos, cuatro pestañas y el resto en
 * "Más", una hoja inferior que no repite las pestañas.
 */
export function BottomNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const allItems = useNavItems();
  const [moreOpen, setMoreOpen] = useState(false);
  const { tabs: items, more } = splitMobileTabs(allItems);
  const overflow = more.length > 0;
  const moreActive = more.some((item) => isNavItemActive(item, slug, pathname));
  const moreBadge = more.some((item) => item.badge);

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((item) => {
        const href = navHref(item, slug);
        const active = isNavItemActive(item, slug, pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(TAB_CLASS, active && "text-primary-text")}
          >
            <span className="relative">
              <Icon className="size-5" aria-hidden />
              {item.badge ? (
                <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-primary" />
              ) : null}
            </span>
            <span className="max-w-full truncate px-0.5">{item.short ?? item.label}</span>
            {item.badge ? <span className="sr-only"> ({item.badge} pendientes)</span> : null}
          </Link>
        );
      })}
      {overflow && (
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button type="button" className={cn(TAB_CLASS, moreActive && "text-primary-text")}>
              <span className="relative">
                <Menu className="size-5" aria-hidden />
                {moreBadge && (
                  <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-primary" />
                )}
              </span>
              Más
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1rem)]"
          >
            <SheetHeader>
              <SheetTitle>Más</SheetTitle>
            </SheetHeader>
            <NavList
              slug={slug}
              items={more}
              layoutId="more-active"
              onNavigate={() => setMoreOpen(false)}
            />
          </SheetContent>
        </Sheet>
      )}
    </nav>
  );
}
