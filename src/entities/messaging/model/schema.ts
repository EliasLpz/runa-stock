import { z } from "zod";
import { MAX_MESSAGE_LENGTH, MESSAGE_KINDS, type MessageKind } from "./templates";

/** `messageSettings/{locationId}` (Fase 20, D-20.4): un texto propio por tipo, o `null`. */
export type MessageSettings = {
  locationId: string;
  messages: Partial<Record<MessageKind, string>>;
  updatedAt: number | null;
  updatedByName: string | null;
};

const text = z.string().max(MAX_MESSAGE_LENGTH);

/** Lo que manda el formulario: texto por tipo; vacío = el de siempre. */
export const messageSettingsInputSchema = z.object(
  Object.fromEntries(
    MESSAGE_KINDS.map((kind) => [
      kind,
      z
        .string()
        .max(MAX_MESSAGE_LENGTH, `Máximo ${MAX_MESSAGE_LENGTH} caracteres`)
        .nullable()
        .optional(),
    ]),
  ) as Record<MessageKind, z.ZodOptional<z.ZodNullable<z.ZodString>>>,
);
export type MessageSettingsInput = z.infer<typeof messageSettingsInputSchema>;

/** Del documento a lo que usa la app: lo que no es texto o está vacío no cuenta. */
export function parseMessageSettings(
  locationId: string,
  raw: Record<string, unknown> | null | undefined,
): MessageSettings | null {
  if (!raw) return null;
  const messages: Partial<Record<MessageKind, string>> = {};
  for (const kind of MESSAGE_KINDS) {
    const value = text.safeParse(raw[kind]);
    if (value.success && value.data.trim() !== "") messages[kind] = value.data;
  }
  return {
    locationId,
    messages,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : null,
    updatedByName: typeof raw.updatedByName === "string" ? raw.updatedByName : null,
  };
}

/** Normaliza lo que se guarda: recorta y deja `null` lo vacío. */
export function messageSettingsToDoc(
  input: MessageSettingsInput,
): Record<MessageKind, string | null> {
  return Object.fromEntries(
    MESSAGE_KINDS.map((kind) => {
      const value = (input[kind] ?? "").replace(/\r\n/g, "\n").trim();
      return [kind, value === "" ? null : value];
    }),
  ) as Record<MessageKind, string | null>;
}
