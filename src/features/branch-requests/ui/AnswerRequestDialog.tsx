"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { answerBranchRequest, type BranchRequest } from "@/entities/branch-request";
import { requestPushNotice } from "@/entities/push";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

/** La bodega contesta (queda "Contestada") o dice que no se surte (cerrada). */
export function AnswerRequestDialog({
  workspaceId,
  request,
  mode,
  byName,
  onClose,
}: {
  workspaceId: string;
  request: BranchRequest;
  mode: "answered" | "declined";
  byName: string | null;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [answer, setAnswer] = useState(request.answer ?? "");
  const [busy, setBusy] = useState(false);
  const declined = mode === "declined";

  async function submit() {
    const text = answer.trim();
    if (!text) return;
    setBusy(true);
    try {
      await answerBranchRequest(workspaceId, request.id, { status: mode, answer: text, byName });
      requestPushNotice(workspaceId, "request-answered", request.id);
      toast.success(declined ? "Solicitud cerrada" : "Respuesta enviada");
      onClose();
    } catch {
      toast.error("No se pudo guardar la respuesta");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {declined ? "¿No se surte?" : "Contestar"} a {request.branchName}
          </DialogTitle>
          <DialogDescription>
            {declined
              ? "La solicitud queda cerrada. Di por qué para que el punto sepa."
              : "El punto ve tu respuesta. Si es un pedido, todavía lo puedes surtir después."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="request-answer">{declined ? "Motivo" : "Respuesta"}</Label>
          <Textarea
            id="request-answer"
            value={answer}
            maxLength={1000}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder={
              declined ? "No nos queda; llega la próxima semana" : "Te lo mando el lunes"
            }
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant={declined ? "destructive" : "default"}
            onClick={() => void submit()}
            disabled={busy || isOffline || !answer.trim()}
          >
            {busy && <Loader2 className="animate-spin" />}
            {declined ? "Sí, no se surte" : "Enviar respuesta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
