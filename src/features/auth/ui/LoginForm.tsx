"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { User } from "firebase/auth";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { readLastWorkspaceSlug } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { signInWithEmail, signInWithGoogle, signOutUser, signUpWithEmail } from "../api/auth";
import { ensureAccount, resolveHomeSlug, setLoginScope } from "../api/ensure-account";
import { belongsToWorkspace } from "../model/scope";
import { getAuthErrorMessage } from "../lib/error-messages";
import {
  authCredentialsSchema,
  registerCredentialsSchema,
  type AuthCredentials,
  type RegisterCredentials,
} from "../model/schema";

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        fill="#EA4335"
        d="M12 10.2v3.92h5.48c-.24 1.4-1.68 4.12-5.48 4.12-3.3 0-5.99-2.73-5.99-6.09s2.69-6.09 5.99-6.09c1.88 0 3.14.8 3.86 1.49l2.63-2.53C16.9 3.24 14.66 2.2 12 2.2 6.98 2.2 2.9 6.27 2.9 11.15S6.98 20.1 12 20.1c5.24 0 8.86-3.68 8.86-8.86 0-.6-.06-1.05-.15-1.5H12z"
      />
    </svg>
  );
}

function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onToggle}
      className="absolute inset-y-0 right-0 flex items-center px-2.5 text-muted-foreground transition-colors hover:text-foreground"
      aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
    >
      {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
    </button>
  );
}

function LoginEmailForm({
  onSubmitCredentials,
}: {
  onSubmitCredentials: (values: AuthCredentials) => Promise<void>;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AuthCredentials>({
    resolver: zodResolver(authCredentialsSchema),
    defaultValues: { email: "", password: "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmitCredentials)} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-email">Correo</Label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="tú@negocio.com"
          aria-invalid={Boolean(errors.email)}
          disabled={isSubmitting}
          {...register("email")}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password">Contraseña</Label>
          <Link
            href="/reset-password"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="login-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className="pr-9"
            aria-invalid={Boolean(errors.password)}
            disabled={isSubmitting}
            {...register("password")}
          />
          <PasswordToggle visible={showPassword} onToggle={() => setShowPassword((p) => !p)} />
        </div>
        {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
      </div>

      <Button type="submit" variant="secondary" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting && <Loader2 className="animate-spin" />}
        Iniciar sesión
      </Button>
    </form>
  );
}

function RegisterEmailForm({
  onSubmitCredentials,
}: {
  onSubmitCredentials: (values: RegisterCredentials) => Promise<void>;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterCredentials>({
    resolver: zodResolver(registerCredentialsSchema),
    defaultValues: { email: "", password: "", confirmPassword: "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmitCredentials)} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-email">Correo</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          placeholder="tú@negocio.com"
          aria-invalid={Boolean(errors.email)}
          disabled={isSubmitting}
          {...register("email")}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-password">Contraseña</Label>
        <div className="relative">
          <Input
            id="register-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            className="pr-9"
            aria-invalid={Boolean(errors.password)}
            disabled={isSubmitting}
            {...register("password")}
          />
          <PasswordToggle visible={showPassword} onToggle={() => setShowPassword((p) => !p)} />
        </div>
        {errors.password ? (
          <p className="text-xs text-destructive">{errors.password.message}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            8-20 caracteres, con mayúscula, minúscula, número y carácter especial.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-confirm-password">Confirmar contraseña</Label>
        <div className="relative">
          <Input
            id="register-confirm-password"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            className="pr-9"
            aria-invalid={Boolean(errors.confirmPassword)}
            disabled={isSubmitting}
            {...register("confirmPassword")}
          />
          <PasswordToggle
            visible={showConfirmPassword}
            onToggle={() => setShowConfirmPassword((p) => !p)}
          />
        </div>
        {errors.confirmPassword && (
          <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
        )}
      </div>

      <Button type="submit" variant="secondary" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting && <Loader2 className="animate-spin" />}
        Crear cuenta
      </Button>
    </form>
  );
}

/** Login con Google (popup, D-1.5) o correo y contraseña, con alta en la misma pantalla. */
/** Bodega del dominio propio (Fase 14): el login sólo deja entrar a su gente. */
export type LoginScope = { workspaceId: string; slug: string; name: string };

export function LoginForm({ scope = null }: { scope?: LoginScope | null }) {
  const router = useRouter();
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const scopeId = scope?.workspaceId ?? null;

  // En el login de un dominio el alta no crea bodega propia (D-14.3).
  useEffect(() => {
    setLoginScope(scopeId);
    return () => setLoginScope(null);
  }, [scopeId]);

  async function completeSignIn(user: User) {
    // Se resuelve aquí (y no esperando a la sesión) para redirigir con el slug correcto desde el
    // primer login. `SessionProvider` corre lo mismo y la llamada se deduplica.
    const account = await ensureAccount(user);
    const homeSlug = resolveHomeSlug(account, readLastWorkspaceSlug(user.uid));
    if (scope) {
      if (belongsToWorkspace(account, user.uid, scope.workspaceId)) {
        router.push(`/${scope.slug}/inicio`);
        return;
      }
      // El super admin no entra a una bodega ajena por su tienda (hotfix 1.0.1): va a la suya y,
      // si quiere revisarla, la abre desde Administración.
      if (account.isPlatformAdmin) {
        toast.info(`No eres del equipo de ${scope.name}`, {
          description: "Te llevamos a tu bodega. Para revisarla, ábrela desde Administración.",
        });
        router.push(`/${homeSlug}/inicio`);
        return;
      }
      await signOutUser();
      toast.error(`Esta cuenta no pertenece a ${scope.name}`);
      return;
    }
    router.push(`/${homeSlug}/inicio`);
  }

  async function onGoogleClick() {
    setIsGoogleSubmitting(true);
    try {
      const credential = await signInWithGoogle();
      await completeSignIn(credential.user);
    } catch (error) {
      logger.authError("LoginForm.onGoogleClick", error);
      toast.error(getAuthErrorMessage(error));
    } finally {
      setIsGoogleSubmitting(false);
    }
  }

  async function onLoginSubmit(values: AuthCredentials) {
    try {
      const credential = await signInWithEmail(values.email, values.password);
      await completeSignIn(credential.user);
    } catch (error) {
      logger.authError("LoginForm.onLoginSubmit", error);
      toast.error(getAuthErrorMessage(error));
    }
  }

  async function onRegisterSubmit(values: RegisterCredentials) {
    try {
      const credential = await signUpWithEmail(values.email, values.password);
      await completeSignIn(credential.user);
    } catch (error) {
      logger.authError("LoginForm.onRegisterSubmit", error);
      toast.error(getAuthErrorMessage(error));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Button
        type="button"
        disabled={isGoogleSubmitting}
        onClick={onGoogleClick}
        className="w-full"
      >
        {isGoogleSubmitting ? (
          <Loader2 className="animate-spin" />
        ) : (
          <GoogleIcon className="size-4" />
        )}
        Continuar con Google
      </Button>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
          o con tu correo
        </span>
        <Separator className="flex-1" />
      </div>

      <Tabs defaultValue="login" className="gap-4">
        <TabsList className="w-full">
          <TabsTrigger value="login" className="flex-1">
            Iniciar sesión
          </TabsTrigger>
          <TabsTrigger value="register" className="flex-1">
            Crear cuenta
          </TabsTrigger>
        </TabsList>
        <TabsContent value="login">
          <LoginEmailForm onSubmitCredentials={onLoginSubmit} />
        </TabsContent>
        <TabsContent value="register">
          <RegisterEmailForm onSubmitCredentials={onRegisterSubmit} />
        </TabsContent>
      </Tabs>

      <p className="text-center text-xs text-muted-foreground">
        {scope
          ? `Entra con la cuenta a la que te invitaron a ${scope.name}.`
          : "Al entrar por primera vez se crea tu bodega. Queda en revisión hasta que la aprobemos."}
      </p>
    </div>
  );
}
