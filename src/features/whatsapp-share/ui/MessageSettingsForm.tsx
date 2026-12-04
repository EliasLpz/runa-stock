"use client";

import { Loader2, RotateCcw, Save } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_MESSAGES,
  MAX_MESSAGE_LENGTH,
  MESSAGE_KIND_HINTS,
  MESSAGE_KIND_LABELS,
  MESSAGE_KINDS,
  MESSAGE_VARIABLES,
  renderMessage,
  sampleValues,
  saveMessageSettings,
  type MessageKind,
  type MessageSettings,
} from "@/entities/messaging";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

type Texts = Record<MessageKind, string>;

function initial(settings: MessageSettings | null): Texts {
  return Object.fromEntries(
    MESSAGE_KINDS.map((kind) => [kind, settings?.messages[kind] ?? ""]),
  ) as Texts;
}

function MessageField({
  kind,
  value,
  readOnly,
  onChange,
}: {
  kind: MessageKind;
  value: string;
  readOnly: boolean;
  onChange: (next: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = `message-${kind}`;
  const shown = value.trim() === "" ? DEFAULT_MESSAGES[kind] : value;
  const preview = renderMessage(shown, sampleValues(kind));

  // Pone la variable donde está el cursor (o al final) y deja el cursor después de ella.
  function insert(key: string) {
    const token = `{${key}}`;
    const base = value.trim() === "" ? DEFAULT_MESSAGES[kind] : value;
    const area = ref.current;
    const start = area && value.trim() !== "" ? area.selectionStart : base.length;
    const end = area && value.trim() !== "" ? area.selectionEnd : base.length;
    const next = `${base.slice(0, start)}${token}${base.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={id}>{MESSAGE_KIND_LABELS[kind]}</Label>
          <p className="text-xs text-muted-foreground">{MESSAGE_KIND_HINTS[kind]}</p>
        </div>
        {!readOnly && value.trim() !== "" && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            <RotateCcw />
            Usar el texto de siempre
          </Button>
        )}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Textarea
            id={id}
            ref={ref}
            rows={6}
            value={value}
            placeholder={DEFAULT_MESSAGES[kind]}
            readOnly={readOnly}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => onChange(event.target.value)}
          />
          {!readOnly && (
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_VARIABLES[kind].map((variable) => (
                <Button
                  key={variable.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 font-mono text-xs"
                  title={variable.label}
                  onClick={() => insert(variable.key)}
                >
                  {`{${variable.key}}`}
                </Button>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {value.trim() === "" ? "Vacío: se usa el texto de siempre. " : ""}
            Un renglón cuya variable venga vacía no se manda.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Así le llega (datos de ejemplo)</span>
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-line text-foreground">
            {preview}
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Ajustes → Mensajes (Fase 20, D-20.4): un texto por tipo de mensaje de WhatsApp, con sus
 * variables a la mano y la vista previa con datos de ejemplo. Vacío = el de siempre.
 */
export function MessageSettingsForm({
  workspaceId,
  locationId,
  settings,
  canEdit,
}: {
  workspaceId: string;
  locationId: string;
  settings: MessageSettings | null;
  canEdit: boolean;
}) {
  const [texts, setTexts] = useState<Texts>(() => initial(settings));
  const [saving, setSaving] = useState(false);
  const { isOffline } = useNetworkStatus();
  const dirty = MESSAGE_KINDS.some((kind) => texts[kind] !== initial(settings)[kind]);

  async function save() {
    setSaving(true);
    try {
      await saveMessageSettings({ workspaceId, locationId, messages: texts });
      toast.success("Mensajes guardados");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los mensajes");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {MESSAGE_KINDS.map((kind) => (
        <MessageField
          key={kind}
          kind={kind}
          value={texts[kind]}
          readOnly={!canEdit}
          onChange={(next) => setTexts((current) => ({ ...current, [kind]: next }))}
        />
      ))}
      {canEdit && (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] flex justify-end">
          <Button onClick={() => void save()} disabled={saving || !dirty || isOffline}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar mensajes
          </Button>
        </div>
      )}
    </div>
  );
}
