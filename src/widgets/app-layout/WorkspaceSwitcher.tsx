"use client";

import { ChevronsUpDown, Warehouse } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCurrentUserId, useCurrentWorkspaceSlug, useSessionStore } from "@/entities/session";
import { useUserProfile } from "@/entities/user";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

/** Cambiar de bodega cuando la cuenta pertenece a más de una (la propia + las que la invitaron). */
export function WorkspaceSwitcher({ currentName }: { currentName: string }) {
  const router = useRouter();
  const uid = useCurrentUserId();
  const slug = useCurrentWorkspaceSlug();
  const ownUsername = useSessionStore((state) => state.username);
  const { profile } = useUserProfile(uid);

  const options = [
    ...(ownUsername && profile?.memberships.length !== undefined
      ? [{ slug: ownUsername, name: "Mi bodega" }]
      : []),
    ...(profile?.memberships ?? []).map((membership) => ({
      slug: membership.workspaceUsername,
      name: membership.workspaceName,
    })),
  ].filter((option, index, all) => all.findIndex((other) => other.slug === option.slug) === index);

  if (options.length <= 1) {
    return (
      <span className="truncate text-sm font-semibold tracking-wide text-foreground uppercase">
        {currentName}
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="min-w-0 px-1.5 font-semibold">
          <span className="truncate tracking-wide uppercase">{currentName}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Bodegas</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((option) => (
          <DropdownMenuItem
            key={option.slug}
            disabled={option.slug === slug}
            onSelect={() => router.push(`/${option.slug}/inicio`)}
          >
            <Warehouse className="size-4" aria-hidden />
            <span className="uppercase">{option.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
