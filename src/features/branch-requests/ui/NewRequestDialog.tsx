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
import { CONDITION_LABELS, ConditionBadge } from "@/entities/inventory";
import { requestPushNotice } from "@/entities/push";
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
 * (D-11.1, D-11.2). La bodega contesta o lo surte con una asignación. Ajustes 4: cualquier
 * condición asignable; la lista sale al buscar (no se recorre entera) y cada renglón dice cuántas
 * hay y cuántas pides. Pedir más de lo que hay avisa y no bloquea.
 */
export function NewRequestDialog({
  workspaceId,
  branchId,
  branchName,
  uid,
  byName,
  open,
  onClose,
  initialLines = [],
}: {
  workspaceId: string;
  branchId: string;
  branchName: string;
  uid: string;
  byName: string | null;
  open: boolean;
  onClose: () => void;
  /** Lo que ya se propone pedir ("Pedir surtido" de Inicio, Fase 24): se revisa antes de mandar. */
  initialLines?: RequestLine[];
}) {
  const { isOffline } = useNetworkStatus();
  const [type, setType] = useState<RequestType>("restock");
  const [lines, setLines] = useState<RequestLine[]>(initialLines);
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
    search.trim() ? items.filter((item) => matchesSearch(search, [item.name, item.category])) : []
  ).slice(0, 40);
  const availableQty = (line: RequestLine) =>
    items.find((item) => item.productId === line.productId && item.condition === line.condition)
      ?.qty ?? 0;
  const ready =
    type === "restock"
      ? lines.length > 0 && lines.length <= MAX_REQUEST_LINES
      : text.trim().length >= 3;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    try {
      const requestId = await createBranchRequest(workspaceId, {
        type,
        lines: type === "restock" ? lines : [],
        text: text.trim() || null,
        branchId,
        branchName,
        createdBy: uid,
        createdByName: byName,
      });
      requestPushNotice(workspaceId, "request", requestId);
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
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Busca qué pedir: nombre o categoría"
                className="pl-9"
                aria-label="Buscar en la bodega"
                autoFocus
              />
            </div>
            {availability.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : availability.error ? (
              <p className="text-sm text-destructive">No se pudo ver qué hay en la bodega.</p>
            ) : !search.trim() ? (
              <p className="text-xs text-muted-foreground">
                {items.length === 0
                  ? "La bodega no tiene existencias."
                  : "Escribe para ver lo que hay en la bodega, en cualquier condición, y cuánto."}
              </p>
            ) : visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay nada con ese nombre.</p>
            ) : (
              <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-1">
                {visible.map((item) => {
                  const inList = lines.find(
                    (line) =>
                      line.productId === item.productId && line.condition === item.condition,
                  );
                  return (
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
                        <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                          hay <span className="font-mono">{item.qty}</span>
                          {inList ? (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                              pides {inList.qty}
                            </span>
                          ) : (
                            <Plus className="size-4" aria-label="Agregar" />
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {lines.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-medium text-foreground">Tu pedido ({lines.length})</p>
                <ul className="flex flex-col gap-2">
                  {lines.map((line) => {
                    const available = availableQty(line);
                    return (
                      <li
                        key={`${line.productId}|${line.condition}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm"
                      >
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-foreground">{line.productName}</span>
                          <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                            <ConditionBadge condition={line.condition} /> hay{" "}
                            <span className="font-mono">{available}</span>
                            {line.qty > available && " (pides más de lo que hay)"}
                          </span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            aria-label={line.qty > 1 ? "Una menos" : "Quitar"}
                            onClick={() => setLines(setRequestQty(lines, line, line.qty - 1))}
                          >
                            {line.qty > 1 ? <Minus /> : <X />}
                          </Button>
                          <Input
                            inputMode="numeric"
                            aria-label={`Cuántas pides de ${line.productName}`}
                            className="h-8 w-14 text-center font-mono"
                            value={String(line.qty)}
                            onChange={(event) => {
                              const next = Number.parseInt(
                                event.target.value.replace(/\D/g, ""),
                                10,
                              );
                              setLines(setRequestQty(lines, line, Number.isNaN(next) ? 1 : next));
                            }}
                          />
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            aria-label="Una más"
                            onClick={() => setLines(setRequestQty(lines, line, line.qty + 1))}
                          >
                            <Plus />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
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
