"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import { navHref } from "./nav-items";
import { NavList } from "./NavList";
import { useNavItems } from "./useNavItems";

const MAX_TABS = 5;
const TAB_CLASS =
  "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground";

/**
 * Navegación inferior en móvil: el punto vende desde el teléfono. Con más de cinco módulos, los
 * cuatro primeros quedan como pestañas y el resto va en "Más" (hoja inferior con la lista).
 */
export function BottomNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const allItems = useNavItems();
  const [moreOpen, setMoreOpen] = useState(false);
  const overflow = allItems.length > MAX_TABS;
  const items = overflow ? allItems.slice(0, MAX_TABS - 1) : allItems;
  const moreActive =
    overflow &&
    allItems.slice(MAX_TABS - 1).some((item) => {
      const href = navHref(item, slug);
      return pathname === href || pathname.startsWith(`${href}/`);
    });

  const moreBadge = overflow && allItems.slice(MAX_TABS - 1).some((item) => item.badge);

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((item) => {
        const href = navHref(item, slug);
        const active = pathname === href || pathname.startsWith(`${href}/`);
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
            {item.label}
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
              <SheetTitle>Módulos</SheetTitle>
            </SheetHeader>
            <NavList slug={slug} layoutId="more-active" onNavigate={() => setMoreOpen(false)} />
          </SheetContent>
        </Sheet>
      )}
    </nav>
  );
}
