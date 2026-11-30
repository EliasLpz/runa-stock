"use client";

import { RefreshCcw, Trash2, Wrench } from "lucide-react";
import type { PieceSelection } from "@/features/inventory";
import { Button } from "@/shared/ui/button";
import type { PieceAction } from "./actions";

/**
 * Acciones sobre piezas: reclasificar, mandar a reparar (sólo desde la principal) y dar de baja.
 * A la vista y no en un menú de tres puntos (Ajustes 8): "ni había visto que ahí estaba el de
 * mandar a reparar". Dar de baja pide confirmación en su diálogo.
 */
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
    <div className="flex items-center justify-end gap-1 max-md:flex-wrap">
      <Button size="sm" variant="ghost" onClick={() => onAction("reclassify", selection)}>
        <RefreshCcw />
        Reclasificar
      </Button>
      {canRepair && (
        <Button size="sm" variant="ghost" onClick={() => onAction("repair", selection)}>
          <Wrench />
          Reparar
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="text-destructive hover:text-destructive"
        onClick={() => onAction("writeOff", selection)}
      >
        <Trash2 />
        Baja
      </Button>
    </div>
  );
}
