"use client";

import { Barcode, Camera, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { MAX_BARCODES_PER_PRODUCT, normalizeBarcode } from "@/entities/product";
import { CameraScanner, useKeyboardWedge } from "@/features/scanner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { lookupProductByCode } from "../api/barcodes";

type BarcodeListFieldProps = {
  workspaceId: string;
  /** Producto que se edita (un código suyo no cuenta como ocupado). */
  productId: string | null;
  value: string[];
  onChange: (codes: string[]) => void;
};

/**
 * Códigos del producto. La pistola teclea el código y manda Enter: el campo lo agrega y queda
 * listo para el siguiente. No hace falta darle clic: con el foco fuera de los campos de texto (en el
 * switch, en un botón), lo que teclee la pistola cae aquí (`useKeyboardWedge`). Antes de agregarlo pregunta al servidor si ya es de otro producto; la
 * asignación real (con unicidad transaccional) pasa al guardar.
 *
 * En el teléfono, "Cámara" abre el escáner (D-3): el código leído se agrega igual que uno tecleado
 * y la cámara se cierra.
 */
export function BarcodeListField({
  workspaceId,
  productId,
  value,
  onChange,
}: BarcodeListFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  useKeyboardWedge(() => inputRef.current, {
    enabled: true,
    onChar: (char) => setDraft((current) => current + char),
  });

  async function add(raw: string = draft) {
    const code = normalizeBarcode(raw);
    if (!code) {
      setError("Código inválido: sin espacios ni “/”, máximo 64 caracteres.");
      return;
    }
    if (value.includes(code)) {
      setDraft("");
      setError(null);
      return;
    }
    if (value.length >= MAX_BARCODES_PER_PRODUCT) {
      setError(`Máximo ${MAX_BARCODES_PER_PRODUCT} códigos por producto.`);
      return;
    }
    setChecking(true);
    try {
      const owner = await lookupProductByCode(workspaceId, code);
      if (owner && owner.product.id !== productId) {
        setError(`El código ${code} ya es de “${owner.product.name}”.`);
        return;
      }
      onChange([...value, code]);
      setDraft("");
      setError(null);
    } catch {
      // Sin respuesta del servidor se agrega igual: al guardar se valida de verdad.
      onChange([...value, code]);
      setDraft("");
      setError(null);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Barcode
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            ref={inputRef}
            id="product-barcode"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void add();
              }
            }}
            placeholder="Escanea o escribe y Enter"
            autoComplete="off"
            className="pl-8 font-mono"
            aria-invalid={Boolean(error)}
          />
        </div>
        <Button type="button" variant="outline" onClick={() => void add()} disabled={checking}>
          {checking && <Loader2 className="animate-spin" />}
          Agregar
        </Button>
        <Button
          type="button"
          variant={cameraOpen ? "default" : "outline"}
          onClick={() => setCameraOpen((open) => !open)}
          aria-label={cameraOpen ? "Cerrar cámara" : "Escanear con la cámara"}
        >
          <Camera />
          <span className="max-sm:sr-only">Cámara</span>
        </Button>
      </div>
      {cameraOpen && (
        <CameraScanner
          onScan={(code) => {
            setCameraOpen(false);
            void add(code);
          }}
          onClose={() => setCameraOpen(false)}
          onDenied={(message) => {
            setCameraOpen(false);
            setError(message);
          }}
        />
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((code) => (
            <li
              key={code}
              className="flex items-center gap-1 rounded-md border border-border bg-muted py-0.5 pr-1 pl-2 font-mono text-xs text-foreground"
            >
              {code}
              <button
                type="button"
                onClick={() => onChange(value.filter((existing) => existing !== code))}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label={`Quitar ${code}`}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
