"use client";

import { ScanLine } from "lucide-react";
import { forwardRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Input } from "@/shared/ui/input";

type ScannerInputProps = {
  onScan: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
};

/**
 * Campo para pistola (D-3): la pistola se comporta como teclado y termina con Enter. El campo se
 * limpia en cada lectura para quedar listo para la siguiente; quien lo usa le devuelve el foco
 * (`ref.focus()`) después de cada acción.
 */
export const ScannerInput = forwardRef<HTMLInputElement, ScannerInputProps>(function ScannerInput(
  {
    onScan,
    placeholder = "Escanea con la pistola o escribe y Enter",
    disabled,
    className,
    ...rest
  },
  ref,
) {
  const [value, setValue] = useState("");
  return (
    <div className={cn("relative", className)}>
      <ScanLine
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        ref={ref}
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
