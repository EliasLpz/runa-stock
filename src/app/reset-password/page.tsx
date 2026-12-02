import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ResetPasswordForm } from "@/features/auth";
import { BrandMark } from "@/shared/ui/brand-mark";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
};

/** El correo de recuperación lo manda Firebase Auth con su plantilla nativa (sin Resend). */
export default function ResetPasswordPage() {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center gap-8 bg-background p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Button asChild variant="ghost" size="sm" className="absolute top-4 left-4">
        <Link href="/login">
          <ArrowLeft className="size-4" />
          Volver
        </Link>
      </Button>
      <BrandMark />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Recuperar contraseña</CardTitle>
          <CardDescription>Te mandamos un enlace para crear una nueva.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResetPasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
