"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Minus, Plus, Search, Send, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  createBranchRequest,
  MAX_REQUEST_LINES,
  type RequestLine,
  type RequestType,
} from "@/entities/branch-request";
import { CONDITION_LABELS } from "@/entities/inventory";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { matchesSearch } from "@/shared/lib/text";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Textarea } from "@/shared/ui/textarea";
import { fetchAvailability } from "../api/availability";
import { addRequestLine, setRequestQty } from "../model/lines";

/**
 * El punto pide mercancía (con lo que hay en la principal, sólo cantidades) o pregunta algo
 * (D-11.1, D-11.2). La bodega contesta o lo surte con una asignación.
 */
export function NewRequestDialog({
  workspaceId,
  branchId,
  branchName,
  uid,
  byName,
  open,
  onClose,
}: {
  workspaceId: string;
  branchId: string;
  branchName: string;
  uid: string;
  byName: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [type, setType] = useState<RequestType>("restock");
  const [lines, setLines] = useState<RequestLine[]>([]);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const availability = useQuery({
    queryKey: ["availability", workspaceId],
    queryFn: () => fetchAvailability(workspaceId),
    enabled: open,
    staleTime: 30_000,
  });
  const items = availability.data ?? [];
  const visible = (
    search.trim()
      ? items.filter((item) => matchesSearch(search, [item.name, item.category]))
      : items
  ).slice(0, 40);
  const ready =
    type === "restock"
      ? lines.length > 0 && lines.length <= MAX_REQUEST_LINES
      : text.trim().length >= 3;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    try {
      await createBranchRequest(workspaceId, {
        type,
        lines: type === "restock" ? lines : [],
        text: text.trim() || null,
        branchId,
        branchName,
        createdBy: uid,
        createdByName: byName,
      });
      toast.success(type === "restock" ? "Pedido enviado a la bodega" : "Pregunta enviada");
      onClose();
    } catch {
      toast.error("No se pudo enviar la solicitud");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pedir a la bodega</DialogTitle>
          <DialogDescription>
            Lo que pidas llega a la bodega principal; te contestan aquí mismo.
          </DialogDescription>
        </DialogHeader>
        <Tabs value={type} onValueChange={(next) => setType(next as RequestType)}>
          <TabsList className="w-full">
            <TabsTrigger value="restock" className="flex-1">
              Pedir mercancía
            </TabsTrigger>
            <TabsTrigger value="ask" className="flex-1">
              Preguntar
            </TabsTrigger>
          </TabsList>
          <TabsContent value="restock" className="flex flex-col gap-3">
            {lines.length > 0 && (
              <ul className="flex flex-col gap-2">
                {lines.map((line) => (
                  <li
                    key={`${line.productId}|${line.condition}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm"
                  >
                    <span className="min-w-0 truncate text-foreground">
                      {line.productName}{" "}
                      <span className="text-muted-foreground">
                        · {CONDITION_LABELS[line.condition]}
                      </span>
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label="Una menos"
                        onClick={() => setLines(setRequestQty(lines, line, line.qty - 1))}
                      >
                        {line.qty > 1 ? <Minus /> : <X />}
                      </Button>
                      <span className="w-8 text-center font-mono">{line.qty}</span>
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label="Una más"
                        onClick={() => setLines(setRequestQty(lines, line, line.qty + 1))}
                      >
                        <Plus />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar en la bodega"
                className="pl-9"
                aria-label="Buscar en la bodega"
              />
            </div>
            {availability.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : availability.error ? (
              <p className="text-sm text-destructive">No se pudo ver qué hay en la bodega.</p>
            ) : visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {search.trim() ? "No hay nada con ese nombre." : "La bodega no tiene existencias."}
              </p>
            ) : (
              <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {visible.map((item) => (
                  <li key={`${item.productId}|${item.condition}`}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                      onClick={() => setLines(addRequestLine(lines, item))}
                    >
                      <span className="min-w-0 truncate text-foreground">
                        {item.name}{" "}
                        <span className="text-muted-foreground">
                          · {CONDITION_LABELS[item.condition]}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        hay <span className="font-mono">{item.qty}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="ask" className="flex flex-col gap-1.5">
            <Label htmlFor="request-ask">Tu pregunta</Label>
            <Textarea
              id="request-ask"
              value={text}
              maxLength={1000}
              placeholder="¿Les llega más de este producto esta semana?"
              onChange={(event) => setText(event.target.value)}
            />
          </TabsContent>
        </Tabs>
        {type === "restock" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="request-note">Nota (opcional)</Label>
            <Textarea
              id="request-note"
              value={text}
              maxLength={1000}
              placeholder="Para el fin de semana"
              onChange={(event) => setText(event.target.value)}
            />
          </div>
        )}
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !ready}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
