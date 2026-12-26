"use client";

import { BadgeCheck, CircleSlash, ShieldAlert } from "lucide-react";
import { canManagePaymentAccount } from "@/entities/payment";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import {
  canEditPaymentDetails,
  canReadPaymentDetails,
  hasPaymentMethod,
  PaymentDetailsView,
  usePaymentDetails,
  usePaymentStatus,
} from "@/entities/payment-details";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { OnlinePaymentsCard } from "@/features/online-payments";
import { PaymentDetailsForm } from "@/features/payment-details";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { HelpHint } from "@/shared/ui/help-hint";

/**
 * Ajustes → Cobro (Fase 17 y 18): "Datos de pago" y, con la bandera de cobro en línea encendida
 * para la bodega (o en piloto), "Mercado Pago".
 *
 * - Mercado Pago: sólo el admin de ESA ubicación conecta y ve la cuenta (D-P3); los demás ven si
 *   la ubicación cobra en línea, sin cuenta ni correo.
 * - Admin de la ubicación (en un punto, por acceso propio): los edita.
 * - Ventas: los ve para dictarlos por teléfono.
 * - El dueño en un punto: sólo "sí/no" (D-17.3); la regla no le deja leer la CLABE.
 */
export function PaymentDetailsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const uid = useCurrentUserId();
  const { locationId, role, name } = useActiveLocation();
  const isOwner = uid === workspaceId;
  const atMain = locationId === MAIN_LOCATION_ID;
  const access = { locationId: locationId ?? "", isOwner, role };
  const canRead = locationId !== null && canReadPaymentDetails(access);
  const canEdit = locationId !== null && canEditPaymentDetails(access);
  const { details, isLoading } = usePaymentDetails(
    canRead ? workspaceId : null,
    canRead ? locationId : null,
  );
  const { status, isLoading: statusLoading } = usePaymentStatus(
    !canRead && locationId ? workspaceId : null,
    locationId,
  );
  const placeName = atMain ? "la bodega principal" : (name ?? "este punto");
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const online = flags.enableOnlinePayments;
  const canManageOnline = locationId !== null && canManagePaymentAccount(access);
  const { status: onlineStatus, isLoading: onlineLoading } = usePaymentStatus(
    online && !canManageOnline && locationId ? workspaceId : null,
    locationId,
  );

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Cobro</h1>
        <p className="text-sm text-muted-foreground">
          Cómo te pagan tus clientes: transferencia, depósito o tu propio link.{" "}
          <HelpHint label="Cuándo los ve el cliente">
            El cliente los ve en el seguimiento de su pedido cuando ya lo pasaste a venta o
            cotización y tiene saldo. Tú registras el pago al verlo en tu banco.
          </HelpHint>
        </p>
      </div>

      <div className="flex gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <p className="text-muted-foreground">
          Runa Stock no recibe, no retiene y no verifica pagos. Revisa el depósito en tu banco antes
          de registrar el pago: los comprobantes se falsifican. Aclaraciones y reembolsos son entre{" "}
          {placeName} y su cliente.
        </p>
      </div>

      {online && locationId ? (
        canManageOnline ? (
          <OnlinePaymentsCard
            workspaceId={workspaceId}
            locationId={locationId}
            placeName={placeName}
          />
        ) : (
          <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-foreground">Cobro en línea</h2>
              {onlineLoading ? (
                <Skeleton className="h-5 w-16" />
              ) : onlineStatus?.onlineEnabled ? (
                <Badge variant="secondary">
                  <BadgeCheck />
                  Sí
                </Badge>
              ) : (
                <Badge variant="outline">
                  <CircleSlash />
                  No
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              La cuenta de Mercado Pago la conecta el admin de esta ubicación; el dinero llega a su
              cuenta.
            </p>
          </section>
        )
      ) : null}

      {!canRead ? (
        <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-foreground">Datos de pago</h2>
            {statusLoading ? (
              <Skeleton className="h-5 w-16" />
            ) : status?.enabled ? (
              <Badge variant="secondary">
                <BadgeCheck />
                Sí
              </Badge>
            ) : (
              <Badge variant="outline">
                <CircleSlash />
                No
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isOwner
              ? "Los datos de pago de un punto son de su admin: como dueño sólo ves si los publica."
              : "Los datos de pago los maneja el admin de esta ubicación."}
          </p>
        </section>
      ) : isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : canEdit && locationId ? (
        <PaymentDetailsForm
          key={`${locationId}-${details?.updatedAt ?? 0}`}
          workspaceId={workspaceId}
          locationId={locationId}
          details={details}
        />
      ) : (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-foreground">Datos de pago</h2>
            <Badge variant={details?.enabled ? "secondary" : "outline"}>
              {details?.enabled ? "Publicados" : "Sin publicar"}
            </Badge>
          </div>
          {details && hasPaymentMethod(details) ? (
            <PaymentDetailsView details={details} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Todavía no hay datos de pago. Los pone el admin de esta ubicación.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
