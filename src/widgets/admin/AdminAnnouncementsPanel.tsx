"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, Loader2, Mail, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_MAX_POINTS,
  announcementEmailContent,
  announcementInputSchema,
  announcementWhatsAppText,
  useAnnouncements,
  type Announcement,
  type AnnouncementAudience,
} from "@/entities/campaign";
import {
  countAnnouncementRecipients,
  sendAnnouncement,
  sendAnnouncementTest,
} from "@/features/campaigns";
import { renderEmail } from "@/shared/api/email/layout";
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
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";

const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/**
 * Super admin → Novedades (Fase 25, D-25.1 y D-25.2): lo nuevo de cada versión, por correo a los
 * dueños (o dueños y admins) de bodegas activas y, con el mismo texto, para pegar en WhatsApp.
 */
export function AdminAnnouncementsPanel() {
  const [title, setTitle] = useState("");
  const [pointsText, setPointsText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("owners");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const counts = useQuery({
    queryKey: ["announcement-recipients"],
    queryFn: countAnnouncementRecipients,
    retry: false,
  });
  const { announcements } = useAnnouncements(true);

  const input = { title, points: pointsText.split("\n"), linkUrl, linkLabel, audience };
  const parsed = announcementInputSchema.safeParse(input);
  const draft = parsed.success
    ? parsed.data
    : {
        title: title || "Título",
        points: pointsText.split("\n").filter((point) => point.trim()),
        linkUrl: "",
        linkLabel: "",
      };
  const email = renderEmail(announcementEmailContent(draft));
  const recipients = counts.data?.[audience] ?? 0;

  async function copy(content: Pick<Announcement, "title" | "points" | "linkUrl" | "linkLabel">) {
    try {
      await navigator.clipboard.writeText(announcementWhatsAppText(content));
      toast.success("Copiado. Pégalo en WhatsApp.");
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  async function sendTest() {
    if (!parsed.success) return;
    setTesting(true);
    try {
      const result = await sendAnnouncementTest(parsed.data);
      toast.success(`Prueba mandada a ${result.to}. Revisa tu bandeja y spam.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo mandar la prueba");
    } finally {
      setTesting(false);
    }
  }

  async function send() {
    if (!parsed.success) return;
    setBusy(true);
    try {
      const content = parsed.data;
      const result = await sendAnnouncement(content);
      // El formulario se vacía: el texto para WhatsApp queda a un toque en el aviso y en «Enviadas».
      toast.success(
        result.failed > 0
          ? `Se mandó a ${result.sent} de ${result.recipients}; ${result.failed} no salieron`
          : `Se mandó a ${result.sent} correos`,
        {
          duration: 15000,
          action: { label: "Copiar para WhatsApp", onClick: () => void copy(content) },
        },
      );
      setTitle("");
      setPointsText("");
      setLinkUrl("");
      setLinkLabel("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo mandar");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        Lo nuevo de cada versión para quien usa Runa Stock. Son avisos del servicio: no piden
        permiso de promociones.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="announcement-title">Título</Label>
            <Input
              id="announcement-title"
              value={title}
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Runa Stock 1.9: escríbele a tus clientes"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="announcement-points">
              Puntos (uno por renglón, hasta {ANNOUNCEMENT_MAX_POINTS})
            </Label>
            <Textarea
              id="announcement-points"
              value={pointsText}
              rows={6}
              onChange={(event) => setPointsText(event.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="announcement-link">Enlace (opcional)</Label>
              <Input
                id="announcement-link"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="https://stock.runaforge.app/guia"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="announcement-link-label">Texto del enlace</Label>
              <Input
                id="announcement-link-label"
                value={linkLabel}
                maxLength={40}
                onChange={(event) => setLinkLabel(event.target.value)}
                placeholder="Ver la guía"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="announcement-audience">A quién</Label>
            <Select
              value={audience}
              onValueChange={(value) => setAudience(value as AnnouncementAudience)}
            >
              <SelectTrigger id="announcement-audience">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ANNOUNCEMENT_AUDIENCES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {ANNOUNCEMENT_AUDIENCE_LABELS[value]}
                    {counts.data && ` (${counts.data[value]})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!draft.points.length}
              onClick={() => void copy(draft)}
            >
              <Copy />
              Copiar para WhatsApp
            </Button>
            <Button
              variant="outline"
              disabled={!parsed.success || testing || busy}
              onClick={() => void sendTest()}
            >
              {testing ? <Loader2 className="animate-spin" /> : <Mail />}
              Mandarme una prueba
            </Button>
            <Button
              disabled={!parsed.success || recipients === 0 || busy}
              onClick={() => setConfirming(true)}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar por correo
            </Button>
          </div>
          {!parsed.success && (title || pointsText) && (
            <p className="text-xs text-muted-foreground">{parsed.error.issues[0]?.message}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">Así se ve el correo</span>
          <iframe
            title="Vista previa de la novedad"
            srcDoc={email.html}
            sandbox=""
            className="h-[26rem] w-full rounded-lg border border-border bg-background"
          />
        </div>
      </div>

      {announcements.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">Enviadas</h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {announcements.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm text-foreground">{item.title}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono">{dateTime.format(item.createdAt)}</span> ·{" "}
                    {ANNOUNCEMENT_AUDIENCE_LABELS[item.audience]}
                    {item.failed.length > 0 && ` · no llegó a ${item.failed.join(", ")}`}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.status === "sending" ? (
                    <Badge variant="outline">Enviando</Badge>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.sent}/{item.recipients}
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Copiar «${item.title}» para WhatsApp`}
                    title="Copiar para WhatsApp"
                    onClick={() => void copy(item)}
                  >
                    <Copy />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Mandar a {recipients} correos?</AlertDialogTitle>
            <AlertDialogDescription>
              {ANNOUNCEMENT_AUDIENCE_LABELS[audience]}. Un correo mandado no se puede regresar.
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
