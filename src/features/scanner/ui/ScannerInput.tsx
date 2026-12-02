"use client";

import { Camera, ScanLine } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { prefersPhysicalKeyboard, useKeyboardWedge } from "../model/keyboard-wedge";
import { CameraScanner } from "./CameraScanner";

type ScannerInputProps = {
  onScan: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Enfocarse solo al aparecer (sólo en computadora; en el teléfono abriría el teclado). */
  autoFocus?: boolean;
  "aria-label"?: string;
  /**
   * Agrega el botón "Cámara" junto al campo (D-3) para quien no trae pistola. Lo leído llega a
   * `onScan` igual que lo tecleado y la cámara sigue abierta para la siguiente lectura.
   */
  camera?: boolean;
};

/**
 * Campo para pistola (D-3): la pistola se comporta como teclado y termina con Enter. El campo se
 * limpia en cada lectura y conserva el foco para la siguiente.
 *
 * No hace falta darle clic: en computadora nace enfocado y lo recupera al volver a habilitarse
 * (p. ej. después de guardar una recepción), y aunque el foco se haya ido a un botón o a la tabla,
 * lo que teclee la pistola llega aquí (`useKeyboardWedge`). Quien lo usa puede devolverle el foco
 * con `ref.focus()`.
 */
export const ScannerInput = forwardRef<HTMLInputElement, ScannerInputProps>(function ScannerInput(
  {
    onScan,
    placeholder = "Escanea con la pistola o escribe y Enter",
    disabled,
    className,
    autoFocus = true,
    camera = false,
    ...rest
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement, []);

  useKeyboardWedge(() => inputRef.current, {
    enabled: !disabled,
    onChar: (char) => setValue((current) => current + char),
  });

  // Al aparecer y cada vez que se vuelve a habilitar (un campo deshabilitado pierde el foco).
  useEffect(() => {
    if (!autoFocus || disabled || !prefersPhysicalKeyboard()) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== inputRef.current) {
      // Si la persona ya está escribiendo en otro campo, no se le quita el foco.
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return;
    }
    inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus, disabled]);

  const field = (
    <div className={cn("relative", camera ? "flex-1" : className)}>
      <ScanLine
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        ref={inputRef}
        value={value}
        disabled={disabled}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          const code = value.trim();
          setValue("");
          if (code) onScan(code);
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
        className="h-12 pl-10 font-mono text-base"
        aria-label={rest["aria-label"] ?? "Código"}
      />
    </div>
  );

  if (!camera) return field;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex gap-2">
        {field}
        <Button
          type="button"
          variant={cameraOpen ? "default" : "outline"}
          className="h-12"
          disabled={disabled}
          onClick={() => setCameraOpen((open) => !open)}
          aria-label={cameraOpen ? "Cerrar cámara" : "Escanear con la cámara"}
        >
          <Camera />
          <span className="max-sm:sr-only">Cámara</span>
        </Button>
      </div>
      {cameraOpen && !disabled && (
        <CameraScanner
          onScan={onScan}
          onClose={() => setCameraOpen(false)}
          onDenied={(message) => {
            toast.error(message, { duration: 10_000 });
            setCameraOpen(false);
          }}
        />
      )}
    </div>
  );
});
