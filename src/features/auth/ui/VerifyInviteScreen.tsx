"use client";

import { sendEmailVerification } from "firebase/auth";
import { Loader2, MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { readLastWorkspaceSlug, useSessionStore } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { StatusScreen } from "@/shared/ui/status-screen";
import { ensureAccount, resolveHomeSlug } from "../api/ensure-account";
import { ownWorkspaceIds } from "../model/scope";
import { LogoutButton } from "./LogoutButton";

/**
 * Lo invitaron a una bodega pero se dio de alta con correo y contraseña y todavía no abre el
 * enlace de verificación. La invitación sólo aplica con el correo verificado (si no, cualquiera
 * podría registrarse con el correo de otro y quedarse con su lugar); aquí se le explica y, al
 * verificar, entra directo a la bodega que lo invitó.
 */
export function VerifyInviteScreen() {
  const router = useRouter();
  const user = useSessionStore((state) => state.user);
  const setAccount = useSessionStore((state) => state.setAccount);
  const [busy, setBusy] = useState<"check" | "resend" | null>(null);

  async function check() {
    if (!user) return;
    setBusy("check");
    try {
      await user.reload();
      if (!user.emailVerified) {
        toast.error("Tu correo todavía no está verificado", {
          description: "Abre el enlace que te mandamos y vuelve a intentarlo.",
        });
        return;
      }
      await user.getIdToken(true);
      const account = await ensureAccount(user);
      const homeSlug = resolveHomeSlug(account, readLastWorkspaceSlug(user.uid));
      setAccount("ready", {
        username: account.username,
        homeSlug,
        inviteNeedsVerification: account.inviteNeedsVerification,
        workspaceIds: ownWorkspaceIds(account, user.uid),
      });
      router.replace(`/${homeSlug}/inicio`);
    } catch (error) {
      logger.authError("VerifyInviteScreen.check", error);
      toast.error("No pudimos revisar tu cuenta. Inténtalo de nuevo.");
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    if (!user) return;
    setBusy("resend");
    try {
      await sendEmailVerification(user);
      toast.success("Te mandamos otro enlace", { description: user.email ?? undefined });
    } catch (error) {
      logger.authError("VerifyInviteScreen.resend", error);
      toast.error("No se pudo mandar el enlace. Espera un momento y vuelve a intentarlo.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <StatusScreen
      icon={MailCheck}
      tone="warning"
      title="Verifica tu correo para entrar"
      description={
        <>
          Te invitaron a una bodega. Para entrar, abre el enlace de verificación que mandamos a{" "}
          <strong className="text-foreground">{user?.email}</strong> (revisa también el spam) y
          luego toca «Ya lo verifiqué».
        </>
      }
    >
      <Button onClick={() => void check()} disabled={busy !== null}>
        {busy === "check" && <Loader2 className="animate-spin" />}
        Ya lo verifiqué
      </Button>
      <Button variant="outline" onClick={() => void resend()} disabled={busy !== null}>
        {busy === "resend" && <Loader2 className="animate-spin" />}
        Mandar el enlace otra vez
      </Button>
      <LogoutButton />
    </StatusScreen>
  );
}
