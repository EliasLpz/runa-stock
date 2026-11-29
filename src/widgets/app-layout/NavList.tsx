"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { navHref } from "./nav-items";
import { useNavItems } from "./useNavItems";

export function NavList({ slug, onNavigate }: { slug: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <nav aria-label="Principal" className="flex flex-col gap-0.5 px-2">
      {items.map((item) => {
        const href = navHref(item, slug);
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              active && "bg-muted font-medium text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span className="ml-auto rounded-full bg-primary px-1.5 font-mono text-[11px] leading-5 text-primary-foreground">
                {item.badge > 99 ? "99+" : item.badge}
                <span className="sr-only"> pendientes</span>
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
