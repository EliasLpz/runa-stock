"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Megaphone, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  CAMPAIGN_BODY_MAX,
  CAMPAIGN_INACTIVE_DAYS,
  CAMPAIGN_INACTIVE_LABELS,
  campaignContentSchema,
  campaignParagraphs,
  useCampaigns,
  type CampaignInactiveDays,
} from "@/entities/campaign";
import { useProducts } from "@/entities/product";
import { renderEmail } from "@/shared/api/email/layout";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/responsive-dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { previewCampaign, sendCampaign } from "../api/campaigns";

const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/**
 * "Escribir a mis clientes" (Fase 25, D-25.4): el admin de la ubicación arma una campaña para sus
 * clientes que aceptaron promociones. Antes de mandar dice a cuántos va y cuánto queda del tope.
 */
export function CampaignDialog({
  workspaceId,
  locationId,
  businessName,
}: {
  workspaceId: string;
  locationId: string;
  businessName: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Megaphone />
          Escribir a mis clientes
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Escribir a mis clientes</DialogTitle>
          <DialogDescription>
            Un correo con tu marca para los clientes de aquí que aceptaron promociones. Cada correo
            trae su enlace para darse de baja.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <CampaignForm
            workspaceId={workspaceId}
            locationId={locationId}
            businessName={businessName}
            onSent={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CampaignForm({
  workspaceId,
  locationId,
  businessName,
  onSent,
}: {
  workspaceId: string;
  locationId: string;
  businessName: string;
  onSent: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const { products } = useProducts(workspaceId);
  const { campaigns } = useCampaigns(workspaceId, locationId);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [buttonLabel, setButtonLabel] = useState("");
  const [inactiveDays, setInactiveDays] = useState<CampaignInactiveDays>(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const content = { subject, body, productId, buttonLabel, inactiveDays };
  const parsed = campaignContentSchema.safeParse(content);
  const preview = useQuery({
    queryKey: ["campaign-preview", workspaceId, locationId, inactiveDays],
    queryFn: () =>
      previewCampaign({
        workspaceId,
        locationId,
        content: {
          subject: "Vista previa",
          body: "Vista previa del conteo",
          productId: null,
          buttonLabel: "",
          inactiveDays,
        },
      }),
    retry: false,
  });
  const recipients = preview.data?.recipients ?? 0;
  const fits = preview.data ? recipients > 0 && recipients <= preview.data.remaining : false;

  const withPhoto = products.filter((product) => !product.archivedAt && product.images.length > 0);
  const product = withPhoto.find((item) => item.id === productId) ?? null;
  const email = renderEmail({
    preheader: subject,
    title: subject || "Asunto",
    paragraphs: campaignParagraphs(body).length ? campaignParagraphs(body) : ["Tu mensaje"],
    image: product?.images[0] ? { url: product.images[0], alt: product.name } : undefined,
    cta: {
      label: buttonLabel || (product ? "Ver en la tienda" : "Ir a la tienda"),
      url: "https://stock.runaforge.app",
    },
    footnote: `Te llegó porque aceptaste recibir promociones de ${businessName}.`,
    unsubscribe: {
      label: "Ya no quiero recibir estos correos",
      url: "https://stock.runaforge.app",
    },
    brand: { name: businessName },
  });

  async function send() {
    if (!parsed.success) return;
    setBusy(true);
    try {
      const result = await sendCampaign({ workspaceId, locationId, content: parsed.data });
      toast.success(
        result.failed > 0
          ? `Se mandó a ${result.sent} de ${result.recipients}; ${result.failed} no salieron`
          : `Se mandó a ${result.sent} clientes`,
      );
      onSent();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo mandar");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg bg-muted px-3 py-2 text-sm">
        {preview.isLoading ? (
          <span className="text-muted-foreground">Contando a quién le llega…</span>
        ) : preview.error ? (
          <span className="text-destructive">
            {preview.error instanceof Error ? preview.error.message : "No se pudo contar"}
          </span>
        ) : preview.data ? (
          <span className="text-foreground">
            Va a <span className="font-mono">{recipients}</span>{" "}
            {recipients === 1 ? "cliente" : "clientes"}. Te quedan{" "}
            <span className="font-mono">{preview.data.remaining}</span> de{" "}
            <span className="font-mono">{preview.data.limit}</span> correos este mes.
          </span>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="campaign-audience">A quién</Label>
            <Select
              value={String(inactiveDays)}
              onValueChange={(value) => setInactiveDays(Number(value) as CampaignInactiveDays)}
            >
              <SelectTrigger id="campaign-audience">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CAMPAIGN_INACTIVE_DAYS.map((days) => (
                  <SelectItem key={days} value={String(days)}>
                    {CAMPAIGN_INACTIVE_LABELS[days]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="campaign-subject">Asunto</Label>
            <Input
              id="campaign-subject"
              value={subject}
              maxLength={120}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Llegaron fundas nuevas"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="campaign-body">Mensaje</Label>
            <Textarea
              id="campaign-body"
              value={body}
              rows={6}
              maxLength={CAMPAIGN_BODY_MAX}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Cada renglón es un párrafo."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Producto (opcional)</Label>
            <Combobox
              aria-label="Producto"
              value={productId}
              onChange={setProductId}
              noneLabel="Sin producto"
              searchPlaceholder="Buscar producto"
              options={withPhoto.map((item) => ({
                value: item.id,
                label: item.name,
                description: item.category ?? null,
              }))}
            />
            <p className="text-xs text-muted-foreground">
              Sale su foto y el botón abre ese producto en tu tienda. Sólo los que tienen foto.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="campaign-button">Texto del botón (opcional)</Label>
            <Input
              id="campaign-button"
              value={buttonLabel}
              maxLength={40}
              onChange={(event) => setButtonLabel(event.target.value)}
              placeholder={product ? "Ver en la tienda" : "Ir a la tienda"}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">Así se ve</span>
          <iframe
            title="Vista previa del correo"
            srcDoc={email.html}
            sandbox=""
            className="h-[28rem] w-full rounded-lg border border-border bg-background"
          />
        </div>
      </div>

      <Button
        className="w-fit"
        disabled={!parsed.success || !fits || busy || isOffline}
        onClick={() => setConfirming(true)}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Send />}
        Mandar
      </Button>
      {!parsed.success && (subject || body) && (
        <p className="text-xs text-muted-foreground">{parsed.error.issues[0]?.message}</p>
      )}

      {campaigns.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <span className="text-sm font-medium text-foreground">Lo que has mandado</span>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm text-foreground">{campaign.subject}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono">{dateTime.format(campaign.createdAt)}</span> ·{" "}
                    {campaign.createdByName ?? "—"}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {campaign.sent}/{campaign.recipients}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Mandar a {recipients} clientes?</AlertDialogTitle>
            <AlertDialogDescription>
              Un correo ya mandado no se puede regresar. Cuenta contra el tope del mes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void send()}>Mandar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
