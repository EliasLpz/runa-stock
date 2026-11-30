"use client";

import { LogoutButton } from "@/features/auth";
import { BrandMark } from "@/shared/ui/brand-mark";
import { NavList } from "./NavList";

export function Sidebar({ slug }: { slug: string }) {
  return (
    <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-border bg-background md:flex">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <BrandMark />
        <span className="truncate font-mono text-sm font-semibold tracking-tight text-foreground">
          RUNA STOCK
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between overflow-y-auto py-3">
        <NavList slug={slug} />
        <div className="px-3">
          <LogoutButton />
        </div>
      </div>
    </aside>
  );
}
