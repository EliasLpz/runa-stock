"use client";

import { BookOpen, Check, LogOut, Monitor, Moon, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useLogout } from "@/features/auth";
import { useSessionStore } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

const THEMES = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Como el dispositivo", icon: Monitor },
] as const;

/**
 * Menú de cuenta del topbar (D-28.8): quién eres y con qué rol, apariencia, guía y cerrar sesión.
 * Junta lo que antes eran tres íconos sueltos que casi nunca se tocan.
 */
export function AccountMenu({ roleLabel }: { roleLabel: string | null }) {
  const name = useSessionStore((state) => state.user?.displayName ?? null);
  const email = useSessionStore((state) => state.user?.email ?? null);
  const { theme, setTheme } = useTheme();
  const { logout, isLoading } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Tu cuenta"
          title="Tu cuenta"
          className="text-muted-foreground hover:text-primary-text"
        >
          <UserRound />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-foreground">
            {name ?? email ?? "Tu cuenta"}
          </span>
          {name && email && (
            <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
          )}
          {roleLabel && (
            <span className="text-xs font-normal text-muted-foreground">{roleLabel}</span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Sun className="dark:hidden" />
            <Moon className="hidden dark:block" />
            Apariencia
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {THEMES.map(({ value, label, icon: Icon }) => (
              <DropdownMenuItem key={value} onSelect={() => setTheme(value)}>
                <Icon />
                {label}
                {(theme ?? "system") === value && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem asChild>
          <Link href="/guia">
            <BookOpen />
            Guía de uso
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={isLoading} onSelect={() => void logout()}>
          <LogOut />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
