"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { resetPassword } from "../api/auth";
import { getAuthErrorMessage } from "../lib/error-messages";
import { resetPasswordSchema, type ResetPasswordValues } from "../model/schema";
import { logger } from "@/shared/lib/logger";

export function ResetPasswordForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ResetPasswordValues) {
    try {
      await resetPassword(values.email);
      setSent(true);
    } catch (error) {
      logger.authError("ResetPasswordForm.onSubmit", error);
      toast.error(getAuthErrorMessage(error));
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <MailCheck className="size-8 text-chart-1" />
        <p className="text-sm text-foreground">
          Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reset-email">Correo</Label>
        <Input
          id="reset-email"
          type="email"
          autoComplete="email"
          placeholder="tú@negocio.com"
          aria-invalid={Boolean(errors.email)}
          disabled={isSubmitting}
          {...register("email")}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
      </div>

      <Button type="submit" variant="secondary" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting && <Loader2 className="animate-spin" />}
        Enviar enlace de recuperación
      </Button>
    </form>
  );
}
