"use client";

import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { createDomain, isPlatformHost, normalizeHostname, type Domain } from "@/entities/domain";
import type { Workspace } from "@/entities/workspace";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

/** Alta de un dominio propio (Fase 14). Nace "Configurando"; se enciende con las tres altas. */
export function DomainForm({
  workspaces,
  domains,
}: {
  workspaces: Workspace[];
  domains: Domain[];
}) {
  const [host, setHost] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const hostname = normalizeHostname(host);
  const taken = hostname !== null && domains.some((domain) => domain.hostname === hostname);
  // El dominio de Runa Stock no puede ser de una bodega: su `/login` sería el de esa bodega para
  // todo el mundo (hotfix 1.0.1).
  const platform =
    hostname !== null &&
    (isPlatformHost(hostname, process.env.NEXT_PUBLIC_APP_URL) ||
      (typeof window !== "undefined" && hostname === window.location.hostname));
  const ready = hostname !== null && !taken && !platform && workspaceId !== "";

  async function submit() {
    if (!ready || !hostname) return;
    setBusy(true);
    try {
      await createDomain({ hostname, workspaceId, note: note.trim() || null });
      toast.success(`${hostname} dado de alta. Falta hacer las tres altas manuales.`);
      setHost("");
      setNote("");
    } catch {
      toast.error("No se pudo dar de alta el dominio");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="domain-host">Dominio</Label>
        <Input
          id="domain-host"
          className="font-mono"
          placeholder="midominio.com"
          value={host}
          aria-invalid={host.trim() !== "" && (hostname === null || taken || platform)}
          onChange={(event) => setHost(event.target.value)}
        />
        {taken && <p className="text-xs text-destructive">Ese dominio ya está dado de alta.</p>}
        {platform && (
          <p className="text-xs text-destructive">
            Ése es el dominio de Runa Stock, no de una bodega.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="domain-workspace">Bodega</Label>
        <Select value={workspaceId} onValueChange={setWorkspaceId}>
          <SelectTrigger id="domain-workspace" className="w-full">
            <SelectValue placeholder="Elige la bodega" />
          </SelectTrigger>
          <SelectContent>
            {workspaces
              .filter((workspace) => workspace.status === "active")
              .map((workspace) => (
                <SelectItem key={workspace.workspaceId} value={workspace.workspaceId}>
                  {workspace.name} · /{workspace.username}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="domain-note">Nota (opcional)</Label>
        <Input
          id="domain-note"
          maxLength={500}
          placeholder="DNS en GoDaddy"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <Button onClick={() => void submit()} disabled={busy || !ready}>
        {busy ? <Loader2 className="animate-spin" /> : <Plus />}
        Dar de alta
      </Button>
    </div>
  );
}
