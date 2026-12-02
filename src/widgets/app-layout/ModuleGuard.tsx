"use client";

import { Lock, PowerOff, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useActiveLocation } from "@/entities/location";
import { MODULE_LABELS, useModuleAccess, type ModuleBlockReason } from "@/entities/module-access";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import type { AppModule } from "@/entities/team";
import { Skeleton } from "@/shared/ui/skeleton";
import { navHref } from "./nav-items";
import { useNavState } from "./useNavItems";

/**
 * Muestra el módulo sólo si está abierto para esta sesión en la ubicación activa: bandera (global
 * y de la bodega), cuenta (Fase 19) y rol (§9.2), con la MISMA función que el menú
 * (`useModuleAccess`). Es visibilidad: lo que de verdad se puede leer o escribir lo deciden las
 * reglas y las rutas, que revisan las mismas capas.
 */
export function ModuleGuard({
  module,
  children,
}: {
  module: AppModule;
  children: React.ReactNode;
}) {
  const access = useModuleAccess();
  if (access.isLoading) return <GuardSkeleton />;
  const reason = access.blockOf(module);
  if (reason === null) return children;
  return <BlockedModule module={module} reason={reason} note={access.blockNote} />;
}

/**
 * Inicio (Fase 19): todo el mundo aterriza aquí (login, invitación, `/admin`). Si Inicio está
 * cerrado para esta sesión, manda al primer módulo que su menú enseña y, si no queda ninguno, a
 * Super admin (la cuenta de Elias sólo para administrar). Así el aterrizaje se decide en un solo
 * sitio, donde ya se conocen ubicación, rol y banderas (la segunda pasada de FIX-2029 en Runa
 * Forge tuvo que tocar cuatro).
 */
export function HomeGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const slug = useCurrentWorkspaceSlug();
  const access = useModuleAccess();
  const { items, isLoading } = useNavState();
  const reason = access.isLoading ? null : access.blockOf("dashboard");
  const target =
    isLoading || access.isLoading || reason === null
      ? null
      : (items.find((item) => item.key !== "inicio") ?? null);
  const href = target ? navHref(target, slug) : null;

  useEffect(() => {
    if (href) router.replace(href);
  }, [href, router]);

  if (access.isLoading || isLoading || href) return <GuardSkeleton />;
  if (reason === null) return children;
  return <BlockedModule module="dashboard" reason={reason} note={access.blockNote} />;
}

function GuardSkeleton() {
  return (
    <div className="flex w-full flex-col gap-3">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

const COPY: Record<
  ModuleBlockReason,
  { icon: typeof Lock; title: (label: string) => string; description: string }
> = {
  flag: {
    icon: PowerOff,
    title: (label) => `${label} está apagado`,
    description:
      "Este módulo no está disponible en esta bodega por ahora. Si lo necesitas, habla con quien administra la bodega.",
  },
  account: {
    icon: Wrench,
    title: (label) => `${label} está en mantenimiento para tu cuenta`,
    description:
      "Lo apagamos un momento mientras revisamos algo. El resto del sistema sigue igual; vuelve a intentarlo más tarde.",
  },
  role: {
    icon: Lock,
    title: () => "Sin acceso en esta ubicación",
    description:
      "Tu rol en {lugar} no incluye este módulo. Cambia de ubicación arriba o pide acceso a quien administra la bodega.",
  },
};

function BlockedModule({
  module,
  reason,
  note,
}: {
  module: AppModule;
  reason: ModuleBlockReason;
  note: string | null;
}) {
  const { name } = useActiveLocation();
  const copy = COPY[reason];
  const Icon = copy.icon;
  const description = copy.description.replace("{lugar}", name ?? "esta ubicación");
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <Icon className="size-6 text-muted-foreground" aria-hidden />
      <h1 className="text-lg font-semibold text-foreground">{copy.title(MODULE_LABELS[module])}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
      {reason === "account" && note && (
        <p className="w-full rounded-lg bg-muted p-3 text-left text-sm text-foreground">{note}</p>
      )}
    </div>
  );
}
