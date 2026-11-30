"use client";

import { Ban, Clock, SearchX, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { LogoutButton, VerifyInviteScreen } from "@/features/auth";
import {
  CurrentWorkspaceContext,
  useCurrentUserId,
  useSessionStore,
  writeLastWorkspaceSlug,
} from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { resolveUsernameOwner } from "@/entities/username";
import { BrandStyle, useWorkspace } from "@/entities/workspace";
import { isPermissionDeniedError } from "@/shared/lib/firestore-errors";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StatusScreen } from "@/shared/ui/status-screen";

type Resolution = { slug: string; workspaceId: string | null };

/**
 * Resuelve la bodega de la URL (`/{slug}/…`) y decide si se puede operar:
 *
 * - cuenta suspendida → aviso, nada más (las reglas ya no le dejan leer nada).
 * - bodega `pending` → "Tu bodega está en revisión" (D-9).
 * - bodega `suspended` → "Bodega suspendida".
 * - sin acceso o inexistente → aviso con enlace a la propia bodega.
 *
 * El super admin pasa a cualquier bodega para revisarla. Igual que `AuthGuard`, esto es
 * experiencia: la seguridad son `firestore.rules` y las rutas `/api`.
 */
export function WorkspaceGate({ slug, children }: { slug: string; children: React.ReactNode }) {
  const uid = useCurrentUserId();
  const ownUsername = useSessionStore((state) => state.homeSlug);
  const inviteNeedsVerification = useSessionStore((state) => state.inviteNeedsVerification);
  const { profile, isLoading: isProfileLoading } = useUserProfile(uid);
  const [resolution, setResolution] = useState<Resolution | null>(null);

  useEffect(() => {
    let cancelled = false;
    resolveUsernameOwner(slug)
      .then((workspaceId) => {
        if (!cancelled) setResolution({ slug, workspaceId });
      })
      .catch((error: unknown) => {
        logger.firestoreError("WorkspaceGate.resolveUsernameOwner", error, {
          path: `usernames/${slug}`,
        });
        if (!cancelled) setResolution({ slug, workspaceId: null });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const current = resolution?.slug === slug ? resolution : null;
  const accountActive = profile?.status === "active";
  const { workspace, isLoading, error } = useWorkspace(
    accountActive && current?.workspaceId ? current.workspaceId : null,
  );
  const canOperate =
    workspace !== null && (workspace.status === "active" || isPlatformAdmin(profile));
  const workspaceId = canOperate && workspace ? workspace.workspaceId : null;
  // Los hijos leen `useCurrentWorkspaceId()` de este contexto (ver `current-workspace-context`).
  const currentWorkspace = useMemo(
    () => (workspaceId ? { workspaceId, slug } : null),
    [workspaceId, slug],
  );

  // Sólo una bodega propia o de la que es miembro se recuerda como inicio (hotfix 1.0.1): la que el
  // super admin revisa con sus permisos no se vuelve su bodega al volver a entrar.
  const workspaceIds = useSessionStore((state) => state.workspaceIds);
  const isMine = workspaceId !== null && workspaceIds.includes(workspaceId);
  useEffect(() => {
    if (workspaceId && isMine) writeLastWorkspaceSlug(uid, slug);
  }, [workspaceId, isMine, slug, uid]);

  // Un enlace viejo (alias tras cambiar el nombre, Ajustes 5) sigue llegando: se pasa al vigente.
  const router = useRouter();
  const pathname = usePathname();
  const canonical = workspace?.username;
  useEffect(() => {
    if (!canonical || canonical === slug || !pathname.startsWith(`/${slug}`)) return;
    router.replace(`/${canonical}${pathname.slice(slug.length + 1)}${window.location.search}`);
  }, [canonical, slug, pathname, router]);

  if (isProfileLoading) return <FullScreenLoader />;

  if (profile?.status === "suspended") {
    return (
      <StatusScreen
        icon={ShieldAlert}
        tone="destructive"
        title="Cuenta suspendida"
        description={
          <>
            Tu cuenta está suspendida y no puede usar Runa Stock por ahora.
            {profile.suspendedReason && (
              <span className="mt-2 block">Motivo: {profile.suspendedReason}</span>
            )}
            <span className="mt-2 block">Si crees que es un error, contáctanos.</span>
          </>
        }
      >
        <LogoutButton />
      </StatusScreen>
    );
  }

  if (!current || isLoading) return <FullScreenLoader label="Abriendo bodega…" />;

  // Invitado que se dio de alta con correo y aún no lo verifica: su "bodega" es la que lo invitó.
  if (
    inviteNeedsVerification &&
    current.workspaceId === uid &&
    (!workspace || workspace.status === "pending")
  ) {
    return <VerifyInviteScreen />;
  }

  const ownHref = ownUsername && ownUsername !== slug ? `/${ownUsername}/inicio` : null;
  const goHome = ownHref && (
    <Button asChild variant="outline">
      <Link href={ownHref}>Ir a mi inicio</Link>
    </Button>
  );

  if (!current.workspaceId || (!workspace && !error)) {
    return (
      <StatusScreen
        icon={SearchX}
        title="Esta bodega no existe"
        description={`No encontramos ninguna bodega en /${slug}.`}
      >
        {goHome}
        <LogoutButton />
      </StatusScreen>
    );
  }

  if (error || !workspace) {
    return (
      <StatusScreen
        icon={ShieldAlert}
        title="Sin acceso a esta bodega"
        description={
          isPermissionDeniedError(error)
            ? "Tu cuenta no tiene acceso a esta bodega. Pide a su dueño que te invite."
            : "No pudimos abrir la bodega. Revisa tu conexión e inténtalo de nuevo."
        }
      >
        {goHome}
        <LogoutButton />
      </StatusScreen>
    );
  }

  if (!canOperate && workspace.status === "pending") {
    return (
      <StatusScreen
        icon={Clock}
        tone="warning"
        title="Tu bodega está en revisión"
        description={
          <>
            Creamos <strong className="text-foreground">{workspace.name}</strong>. Antes de que
            puedas operar, la tenemos que aprobar. Te avisaremos por fuera en cuanto esté lista; no
            necesitas hacer nada más.
          </>
        }
      >
        {profile?.memberships.map((membership) => (
          <Button key={membership.workspaceId} asChild variant="outline">
            <Link href={`/${membership.workspaceUsername}/inicio`}>
              Ir a {membership.workspaceName}
            </Link>
          </Button>
        ))}
        <LogoutButton />
      </StatusScreen>
    );
  }

  if (!canOperate) {
    return (
      <StatusScreen
        icon={Ban}
        tone="destructive"
        title="Bodega suspendida"
        description={
          <>
            <strong className="text-foreground">{workspace.name}</strong> está suspendida. Tu
            información sigue guardada y vuelve a estar disponible en cuanto se reactive.
            {workspace.suspendedReason && (
              <span className="mt-2 block">Motivo: {workspace.suspendedReason}</span>
            )}
          </>
        }
      >
        {goHome}
        <LogoutButton />
      </StatusScreen>
    );
  }

  return (
    <CurrentWorkspaceContext value={currentWorkspace}>
      {/* Marca de la bodega (Fase 13) sobre los tokens del panel. */}
      <BrandStyle theme={workspace.theme} />
      {!isMine && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-muted px-4 py-1.5 text-center text-xs text-foreground"
        >
          <span>
            Estás revisando <strong>{workspace.name}</strong> como super admin. No eres de su
            equipo.
          </span>
          {ownHref && (
            <Link href={ownHref} className="font-medium underline underline-offset-2">
              Volver a mi bodega
            </Link>
          )}
        </div>
      )}
      {children}
    </CurrentWorkspaceContext>
  );
}
