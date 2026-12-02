import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { LoginForm, LoginSessionGate } from "@/features/auth";
import { BrandMark } from "@/shared/ui/brand-mark";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

export default function LoginPage() {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center gap-8 bg-background p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Button asChild variant="ghost" size="sm" className="absolute top-4 left-4">
        <Link href="/">
          <ArrowLeft className="size-4" />
          Inicio
        </Link>
      </Button>

      <div className="flex items-center gap-2">
        <BrandMark />
        <span className="font-mono text-lg font-semibold tracking-tight text-foreground">
          RUNA STOCK
        </span>
      </div>

      <LoginSessionGate>
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Entra a tu bodega</CardTitle>
            <CardDescription>
              Inventario, compras, puntos y ventas en un solo lugar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>
      </LoginSessionGate>

      <p className="text-center text-xs text-muted-foreground">
        Al continuar aceptas los{" "}
        <Link href="/legal/terminos" className="underline underline-offset-2">
          Términos
        </Link>{" "}
        y el{" "}
        <Link href="/legal/privacidad" className="underline underline-offset-2">
          Aviso de Privacidad
        </Link>
        .
      </p>
    </div>
  );
}
