"use client";

import { toast } from "sonner";
import {
  checklistComplete,
  DOMAIN_CHECKLIST,
  DOMAIN_CHECKLIST_LABELS,
  updateDomain,
  type Domain,
} from "@/entities/domain";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { StatusActionDialog } from "./StatusActionDialog";

/** Las tres altas manuales de un dominio (D-14, runbook). Se marcan conforme se hacen. */
export function DomainChecklist({ domain }: { domain: Domain }) {
  async function toggle(key: (typeof DOMAIN_CHECKLIST)[number], checked: boolean) {
    try {
      await updateDomain(domain.hostname, { checklist: { ...domain.checklist, [key]: checked } });
    } catch {
      toast.error("No se pudo guardar el paso");
    }
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {DOMAIN_CHECKLIST.map((key) => (
        <li key={key}>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <Checkbox
              checked={domain.checklist[key]}
              onCheckedChange={(checked) => void toggle(key, checked === true)}
            />
            {DOMAIN_CHECKLIST_LABELS[key]}
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Encender (sólo con las tres altas hechas) o apagar, con confirmación. */
export function DomainStatusActions({ domain }: { domain: Domain }) {
  const ready = checklistComplete(domain);
  if (domain.status === "active") {
    return (
      <StatusActionDialog
        trigger={
          <Button size="sm" variant="outline">
            Apagar
          </Button>
        }
        title={`¿Apagar ${domain.hostname}?`}
        description="El dominio deja de llevar a la bodega en cuanto se vence la caché (un minuto). La bodega sigue en su dirección de Runa Stock."
        confirmLabel="Sí, apagar"
        destructive
        onConfirm={() => updateDomain(domain.hostname, { status: "disabled" })}
        successMessage={`${domain.hostname} apagado`}
      />
    );
  }
  return (
    <StatusActionDialog
      trigger={
        <Button size="sm" disabled={!ready} title={ready ? undefined : "Faltan altas manuales"}>
          Encender
        </Button>
      }
      title={`¿Encender ${domain.hostname}?`}
      description="Desde ahora (en un minuto como mucho) el dominio sirve la tienda y el login de la bodega."
      confirmLabel="Sí, encender"
      onConfirm={() => updateDomain(domain.hostname, { status: "active" })}
      successMessage={`${domain.hostname} encendido`}
    />
  );
}
