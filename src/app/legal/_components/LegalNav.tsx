"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/utils";

const LEGAL_LINKS = [
  { href: "/legal/terminos", label: "Términos" },
  { href: "/legal/privacidad", label: "Privacidad" },
];

export function LegalNav() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1">
      {LEGAL_LINKS.map((link) => {
        const isActive = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
              isActive && "bg-muted text-primary-text",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
