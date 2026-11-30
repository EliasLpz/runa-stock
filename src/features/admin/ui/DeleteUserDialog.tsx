"use client";

import { Trash2 } from "lucide-react";
import type { UserProfile } from "@/entities/user";
import { Button } from "@/shared/ui/button";
import { deleteAccount, downloadAccountExport } from "../api/admin-delete";
import { TypeToConfirmDialog } from "./TypeToConfirmDialog";

/**
 * Eliminar una cuenta que no es dueña de ninguna bodega (30-nov-2026): se confirma escribiendo su
 * correo. Se le quita el lugar en cada bodega donde trabaja; lo que hizo allá (ventas,
 * movimientos) se queda con su nombre. El dueño de una bodega se elimina con su bodega
 * (`DeleteWorkspaceDialog`); uno mismo y los super admin no se ofrecen.
 */
export function DeleteUserDialog({ profile }: { profile: UserProfile }) {
  const expected = profile.email ?? profile.username;
  const name = profile.displayName ?? profile.username;
  const workspaces = profile.memberships.map((membership) => membership.workspaceName);

  return (
    <TypeToConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 />
          Eliminar
        </Button>
      }
      title={`¿Eliminar la cuenta de ${name}?`}
      description="Se borra su perfil, su acceso (Authentication) y sus invitaciones pendientes."
      expected={expected}
      successMessage="Cuenta eliminada"
      onConfirm={async (step) => {
        step("exporting");
        await downloadAccountExport(profile.uid, profile.username);
        step("deleting");
        await deleteAccount(profile.uid, expected);
      }}
    >
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
        <li>
          {workspaces.length > 0
            ? `Pierde el acceso a: ${workspaces.join(", ")}.`
            : "No trabaja en ninguna bodega."}
        </li>
        <li>Sus ventas, cotizaciones y movimientos se quedan en cada bodega con su nombre.</li>
        <li>
          Si vuelve a entrar con el mismo correo, nace como cuenta nueva. Para impedirlo, mejor
          suspéndela.
        </li>
      </ul>
    </TypeToConfirmDialog>
  );
}
