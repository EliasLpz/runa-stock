"use client";

import Link from "next/link";
import { LoginForm, LoginSessionGate } from "@/features/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PoweredBy } from "@/shared/ui/powered-by";

export function DomainLoginScreen({
  workspaceId,
  slug,
  name,
  logoUrl,
}: {
  workspaceId: string;
  slug: string;
  name: string;
  logoUrl: string | null;
}) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-8 p-4">
      <div className="flex flex-col items-center gap-2">
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- logo de Storage con su token
          <img src={logoUrl} alt="" className="h-14 w-auto object-contain" />
        )}
        <span className="text-lg font-semibold tracking-tight text-foreground">{name}</span>
      </div>
      <LoginSessionGate target={{ workspaceId, slug, name }}>
        <Card className="w-full max-w-sm">
          <CardHeader>
            {/* Desde la tienda llega cualquiera con "Iniciar sesión": que quede claro que es para la
                gente de la bodega y que para pedir no hace falta cuenta. */}
            <CardTitle>Acceso del personal</CardTitle>
            <CardDescription>
              Sólo para el equipo de {name}. Si vienes a comprar, no necesitas cuenta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm scope={{ workspaceId, slug, name }} />
          </CardContent>
        </Card>
      </LoginSessionGate>
      <div className="flex flex-col items-center gap-2">
        <PoweredBy />
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/legal/terminos" className="underline underline-offset-2">
            Términos
          </Link>{" "}
          ·{" "}
          <Link href="/legal/privacidad" className="underline underline-offset-2">
            Privacidad
          </Link>
        </p>
      </div>
    </div>
  );
}
