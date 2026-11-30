"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { BrandMark } from "@/shared/ui/brand-mark";
import { Button } from "@/shared/ui/button";

const LINKS = [
  { href: "#capturas", label: "Capturas" },
  { href: "#funciones", label: "Funciones" },
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "/guia", label: "Guía" },
];

/** Barra de la landing (estructura de Runa Forge). */
export function LandingNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/70 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="size-5" />
          <span className="font-mono text-sm font-semibold tracking-tight text-foreground">
            RUNA STOCK
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="group relative text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
              <span className="absolute inset-x-0 -bottom-1 h-px origin-left scale-x-0 bg-primary transition-transform duration-200 ease-spring group-hover:scale-x-100" />
            </a>
          ))}
        </nav>

        <motion.div whileTap={{ scale: 0.96 }}>
          <Button asChild size="sm">
            <Link href="/login">Entrar</Link>
          </Button>
        </motion.div>
      </div>
    </header>
  );
}
