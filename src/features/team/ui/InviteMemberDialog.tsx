"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { INVITE_EXPIRY_DAYS, inviteInputSchema } from "@/entities/member";
import type { LocationAccess } from "@/entities/location";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { inviteMember } from "../api/team";
import { AccessEditor, type EditableLocation } from "./AccessEditor";

/**
 * Invitar por correo (D-2.5). La persona entra con ese correo (Google o correo verificado) y queda
 * dentro. Desde la fase 2 (F2-5) además le llega un correo; si no sale (sin Resend o tope diario),
 * el aviso lo dice y el enlace se sigue compartiendo por WhatsApp desde la lista.
 */
export function InviteMemberDialog({
  workspaceId,
  locations,
}: {
  workspaceId: string;
  locations: EditableLocation[];
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [access, setAccess] = useState<LocationAccess>(
    locations.length === 1 && locations[0] ? { [locations[0].locationId]: "ventas" } : {},
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = inviteInputSchema.safeParse({ email, access });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa los datos");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const emailStatus = await inviteMember(workspaceId, parsed.data.email, parsed.data.access);
      if (emailStatus === "sent") {
        toast.success(`Invitación lista: le mandamos un correo a ${parsed.data.email}`);
      } else {
        toast.success(`Invitación lista para ${parsed.data.email}`, {
          description: "No se pudo mandar el correo. Avísale tú que entre con ese correo.",
        });
      }
      setEmail("");
      setAccess({});
      setOpen(false);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo invitar");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus />
          Invitar
        </Button>
      </DialogTrigger>
      {/* El diálogo no hace scroll (Ajustes 8): sólo la lista de ubicaciones, que se encoge para que
          el botón quede siempre a la vista sin espacio de sobra debajo. */}
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Invitar a alguien</DialogTitle>
          <DialogDescription>
            Entra con este correo (Google o correo verificado) y queda dentro con el acceso que
            elijas. La invitación vence en {INVITE_EXPIRY_DAYS} días.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-email">Correo</Label>
            <Input
              id="invite-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="persona@correo.com"
            />
          </div>
          <div className="flex min-h-0 flex-col gap-1.5">
            <Label>Dónde trabaja y con qué rol</Label>
            <AccessEditor locations={locations} value={access} onChange={setAccess} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="animate-spin" />}
              Invitar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
