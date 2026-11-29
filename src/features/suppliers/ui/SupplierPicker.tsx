"use client";

import { useState } from "react";
import { SUPPLIER_TYPE_LABELS, type Supplier, type SupplierType } from "@/entities/supplier";
import { Combobox } from "@/shared/ui/combobox";
import { SupplierFormDialog } from "./SupplierFormDialog";

/**
 * Proveedor o técnico con búsqueda y alta en el momento (Ajustes 3). `groupFirst` agrupa y pone
 * primero ese tipo (técnicos al mandar a reparar); `createType` es el tipo con que nace el nuevo.
 */
export function SupplierPicker({
  workspaceId,
  suppliers,
  value,
  onChange,
  id,
  noneLabel,
  placeholder = "Elige el proveedor",
  groupFirst,
  createType = "vendor",
  canCreate = true,
}: {
  workspaceId: string;
  suppliers: Supplier[];
  value: string | null;
  onChange: (supplierId: string | null) => void;
  id?: string;
  noneLabel?: string;
  placeholder?: string;
  groupFirst?: SupplierType;
  createType?: SupplierType;
  canCreate?: boolean;
}) {
  const [creating, setCreating] = useState<string | null>(null);
  const active = suppliers.filter((supplier) => !supplier.archivedAt);
  const ordered = groupFirst
    ? [
        ...active.filter((supplier) => supplier.type === groupFirst),
        ...active.filter((supplier) => supplier.type !== groupFirst),
      ]
    : active;
  return (
    <>
      <Combobox
        id={id}
        value={value}
        onChange={onChange}
        noneLabel={noneLabel}
        placeholder={placeholder}
        searchPlaceholder="Nombre, contacto o teléfono"
        emptyText="Ningún proveedor con eso"
        options={ordered.map((supplier) => ({
          value: supplier.id,
          label: supplier.name,
          description: [supplier.contact, supplier.phone].filter(Boolean).join(" · ") || null,
          group: groupFirst ? (supplier.type === "repair" ? "Técnicos" : "Proveedores") : undefined,
          keywords: [SUPPLIER_TYPE_LABELS[supplier.type], supplier.phone?.replace(/\D/g, "")],
        }))}
        create={
          canCreate
            ? {
                label: createType === "repair" ? "Nuevo técnico" : "Nuevo proveedor",
                onCreate: setCreating,
              }
            : undefined
        }
      />
      {creating !== null && (
        <SupplierFormDialog
          workspaceId={workspaceId}
          open
          onOpenChange={(open) => {
            if (!open) setCreating(null);
          }}
          defaultName={creating}
          defaultType={createType}
          onCreated={onChange}
        />
      )}
    </>
  );
}
