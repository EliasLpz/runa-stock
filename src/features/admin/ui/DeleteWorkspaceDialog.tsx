"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "@/entities/workspace";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  deleteWorkspace,
  downloadWorkspaceExport,
  fetchWorkspaceRemovalPreview,
  type WorkspaceRemovalPreview,
} from "../api/admin-delete";
import { TypeToConfirmDialog } from "./TypeToConfirmDialog";

function who(account: { name: string | null; email: string | null }): string {
  if (account.name && account.email) return `${account.name} · ${account.email}`;
  return account.name ?? account.email ?? "Sin nombre";
}

function AccountList({
  title,
  accounts,
}: {
  title: string;
  accounts: WorkspaceRemovalPreview["deleteAccounts"];
}) {
  if (accounts.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <ul className="flex max-h-32 flex-col gap-0.5 overflow-y-auto text-sm text-muted-foreground">
        {accounts.map((account, index) => (
          <li key={`${account.email ?? account.name}-${index}`} className="break-all">
            {who(account)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Eliminar una bodega completa desde Super admin (30-nov-2026). Al abrir pide al servidor la vista
 * previa (qué cuentas se van con ella y cuáles sólo la pierden). Desde Bodegas se confirma con el
 * enlace; desde Cuentas (la cuenta es dueña de la bodega), con su correo.
 */
export function DeleteWorkspaceDialog({
  workspace,
  confirmWithEmail = null,
}: {
  workspace: Workspace;
  /** Correo del dueño: lo que se escribe al eliminar la cuenta desde Cuentas. */
  confirmWithEmail?: string | null;
}) {
  const [preview, setPreview] = useState<WorkspaceRemovalPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const expected = confirmWithEmail ?? workspace.username;
  const fromAccount = confirmWithEmail !== null;

  function load(open: boolean) {
    if (!open) return;
    setPreview(null);
    setError(null);
    fetchWorkspaceRemovalPreview(workspace.workspaceId)
      .then(setPreview)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "No se pudo revisar la bodega"),
      );
  }

  return (
    <TypeToConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 />
          Eliminar
        </Button>
      }
      title={
        fromAccount
          ? `¿Eliminar la cuenta ${confirmWithEmail} y su bodega?`
          : `¿Eliminar la bodega "${workspace.name}"?`
      }
      description={
        fromAccount
          ? `Esta cuenta es dueña de "${workspace.name}" (/${workspace.username}): se elimina junto con su bodega completa.`
          : `Se borra /${workspace.username} por completo: productos, inventario, ventas, cotizaciones, puntos, tienda, dominios, invitaciones y archivos.`
      }
      expected={expected}
      blocked={error ?? preview?.blocked ?? null}
      isLoading={!preview && !error}
      onOpenChange={load}
      successMessage={fromAccount ? "Cuenta y bodega eliminadas" : "Bodega eliminada"}
      onConfirm={async (step) => {
        step("exporting");
        await downloadWorkspaceExport(workspace.workspaceId, workspace.username);
        step("deleting");
        await deleteWorkspace(workspace.workspaceId, expected);
      }}
    >
      {!preview && !error ? (
        <Skeleton className="h-16 w-full" />
      ) : preview && !preview.blocked ? (
        <div className="flex flex-col gap-3">
          <AccountList
            title="Cuentas que se eliminan (también de Authentication)"
            accounts={preview.deleteAccounts}
          />
          <AccountList
            title="Siguen en otra bodega: sólo pierden ésta"
            accounts={preview.keepAccounts}
          />
        </div>
      ) : null}
    </TypeToConfirmDialog>
  );
}
