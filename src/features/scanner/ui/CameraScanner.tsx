"use client";

import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { createDedupe } from "../model/preference";

type DetectorLike = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorConstructor = new (options?: { formats?: string[] }) => DetectorLike;

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "itf"];

function nativeDetector(): DetectorConstructor | null {
  const candidate = (globalThis as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
}

/**
 * Escaneo por cámara (D-3, D-4.5), continuo mientras está abierto. Usa `BarcodeDetector` nativo
 * donde existe (Chrome Android) y si no `@zxing/browser`, cargada con `import()` sólo al abrir la
 * cámara para no inflar el bundle de quien usa pistola (Safari iOS cae aquí). Si el permiso se
 * niega, avisa y quien lo usa regresa a pistola.
 */
export function CameraScanner({
  onScan,
  onClose,
  onDenied,
}: {
  onScan: (code: string) => void;
  onClose: () => void;
  onDenied: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [starting, setStarting] = useState(true);
  const onScanRef = useRef(onScan);
  const onDeniedRef = useRef(onDenied);

  useEffect(() => {
    onScanRef.current = onScan;
    onDeniedRef.current = onDenied;
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const accept = createDedupe();
    let cancelled = false;
    let stopCurrent: (() => void) | null = null;

    const emit = (code: string) => {
      if (!cancelled && accept(code)) onScanRef.current(code);
    };

    async function start(target: HTMLVideoElement) {
      try {
        const Detector = nativeDetector();
        if (Detector) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          target.srcObject = stream;
          await target.play();
          const detector = new Detector({ formats: FORMATS });
          let frame = 0;
          const loop = async () => {
            if (cancelled) return;
            try {
              const codes = await detector.detect(target);
              if (codes[0]?.rawValue) emit(codes[0].rawValue);
            } catch {
              // Un cuadro ilegible no detiene el ciclo.
            }
            frame = window.setTimeout(() => void loop(), 250);
          };
          void loop();
          stopCurrent = () => {
            window.clearTimeout(frame);
            stream.getTracks().forEach((track) => track.stop());
          };
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (cancelled) return;
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromConstraints(
            { video: { facingMode: "environment" }, audio: false },
            target,
            (result) => {
              if (result) emit(result.getText());
            },
          );
          if (cancelled) controls.stop();
          else stopCurrent = () => controls.stop();
        }
        if (!cancelled) setStarting(false);
      } catch (error) {
        if (cancelled) return;
        const denied =
          error instanceof DOMException &&
          (error.name === "NotAllowedError" || error.name === "SecurityError");
        onDeniedRef.current(
          denied
            ? "Sin permiso de cámara. Seguimos con la pistola; puedes darlo en los ajustes del navegador."
            : "No se pudo abrir la cámara. Seguimos con la pistola.",
        );
      }
    }

    void start(video);
    return () => {
      cancelled = true;
      stopCurrent?.();
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-muted">
      <video
        ref={videoRef}
        className="aspect-[4/3] w-full object-cover"
        muted
        playsInline
        aria-label="Vista de la cámara"
      />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-primary/70" />
      {starting && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
        </div>
      )}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={onClose}
        className="absolute top-2 right-2"
      >
        <X />
        Cerrar
      </Button>
    </div>
  );
}
