"use client";

import { Loader2, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  BLOCKABLE_MODULES,
  MAX_BLOCK_NOTE_LENGTH,
  MODULE_GROUPS,
  MODULE_LABELS,
  parseBlockedModules,
} from "@/entities/module-access";
import type { AppModule } from "@/entities/team";
import type { UserProfile } from "@/entities/user";
import { logger } from "@/shared/lib/logger";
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
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { saveUserBlockedModules } from "../api/admin-status";

/**
 * Fase 19 · Módulos de una cuenta. Apaga módulos a esa persona en todas sus bodegas (D-19.1), por
 * soporte o mantenimiento, sin tocar a nadie más. Encima siguen mandando las banderas global y de
 * la bodega, y debajo su rol. La cuenta ve el motivo en la pantalla del módulo (D-19.2).
 *
 * "Apagar todo" deja sólo Super admin a una cuenta de super admin (la de Elias, que no usa el
 * sistema como cliente): Super admin no es un módulo y no se puede apagar.
 */
export function UserModulesDialog({ profile }: { profile: UserProfile }) {
  const saved = parseBlockedModules(profile.blockedModules);
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState<AppModule[]>(saved);
  const [note, setNote] = useState(profile.blockedModulesNote ?? "");
  const [saving, setSaving] = useState(false);
  const name = profile.displayName ?? profile.username;
  const changed =
    blocked.length !== saved.length ||
    blocked.some((module) => !saved.includes(module)) ||
    (blocked.length > 0 && note.trim() !== (profile.blockedModulesNote ?? ""));

  function onOpenChange(next: boolean) {
    if (next) {
      setBlocked(parseBlockedModules(profile.blockedModules));
      setNote(profile.blockedModulesNote ?? "");
    }
    setOpen(next);
  }

  function toggle(module: AppModule, isOpen: boolean) {
    setBlocked((current) =>
      parseBlockedModules(
        isOpen ? current.filter((item) => item !== module) : [...current, module],
      ),
    );
  }

  async function save() {
    setSaving(true);
    try {
      await saveUserBlockedModules(profile.uid, blocked, note.trim() || null);
      toast.success(
        blocked.length === 0
          ? `${name} tiene todos sus módulos`
          : `${name}: ${blocked.length} ${blocked.length === 1 ? "módulo apagado" : "módulos apagados"}`,
      );
      setOpen(false);
    } catch (error) {
      logger.actionError("UserModulesDialog.save", error, { uid: profile.uid });
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los módulos");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <SlidersHorizontal />
          Módulos
          {saved.length > 0 && <span className="font-mono text-xs">({saved.length})</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Módulos de {name}</DialogTitle>
          <DialogDescription>
            Lo que apagues aquí desaparece del menú de esta cuenta y se bloquea en todas sus
            bodegas, también en el servidor. A las demás cuentas no les cambia nada.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setBlocked([...BLOCKABLE_MODULES])}
          >
            Apagar todo
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setBlocked([])}>
            Abrir todo
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          {MODULE_GROUPS.map((group) => (
            <section key={group.title} className="flex flex-col gap-1.5">
              <h3 className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.title}
              </h3>
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
                {group.modules.map((module) => {
                  const isOpen = !blocked.includes(module);
                  const id = `module-${profile.uid}-${module}`;
                  return (
                    <li key={module} className="flex items-center justify-between gap-3 px-3 py-2">
                      <Label htmlFor={id} className="text-sm font-normal text-foreground">
                        {MODULE_LABELS[module]}
                      </Label>
                      <span className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {isOpen ? "Abierto" : "Apagado"}
                        </span>
                        <Switch
                          id={id}
                          checked={isOpen}
                          onCheckedChange={(value) => toggle(module, value)}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {blocked.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`module-note-${profile.uid}`}>Motivo (lo verá la cuenta)</Label>
            <Textarea
              id={`module-note-${profile.uid}`}
              value={note}
              maxLength={MAX_BLOCK_NOTE_LENGTH}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Opcional. Ej.: estamos revisando un error en las cotizaciones."
              rows={2}
            />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void save()} disabled={!changed || saving}>
            {saving && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
