"use client";

import { ScanLine } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Input } from "@/shared/ui/input";
import { prefersPhysicalKeyboard, useKeyboardWedge } from "../model/keyboard-wedge";

type ScannerInputProps = {
  onScan: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Enfocarse solo al aparecer (sólo en computadora; en el teléfono abriría el teclado). */
  autoFocus?: boolean;
  "aria-label"?: string;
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
    ...rest
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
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

  return (
    <div className={cn("relative", className)}>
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
});
