"use client";

import { MoreHorizontal, RefreshCcw, Trash2, Wrench } from "lucide-react";
import type { PieceSelection } from "@/features/inventory";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import type { PieceAction } from "./actions";

/** Acciones sobre piezas: reclasificar, mandar a reparar (sólo desde la principal) y dar de baja. */
export function PieceActionsMenu({
  selection,
  canRepair,
  onAction,
}: {
  selection: PieceSelection;
  canRepair: boolean;
  onAction: (action: PieceAction, selection: PieceSelection) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Acciones">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onAction("reclassify", selection)}>
          <RefreshCcw />
          Reclasificar
        </DropdownMenuItem>
        {canRepair && (
          <DropdownMenuItem onSelect={() => onAction("repair", selection)}>
            <Wrench />
            Mandar a reparar
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => onAction("writeOff", selection)}>
          <Trash2 />
          Dar de baja
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
