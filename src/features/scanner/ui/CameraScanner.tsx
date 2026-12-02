"use client";

import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { cameraErrorMessage, openBackCamera } from "../model/camera";
import { createDedupe } from "../model/preference";

type DetectorLike = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorConstructor = (new (options?: { formats?: string[] }) => DetectorLike) & {
  getSupportedFormats?: () => Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "itf"];

/** Cada cuánto se mira un cuadro. */
const TICK_MS = 300;
/** Errores seguidos del detector nativo antes de dejarlo y quedarse sólo con zxing. */
const NATIVE_MAX_ERRORS = 3;

/**
 * `BarcodeDetector` sólo si de verdad lee nuestros formatos: en Chrome de escritorio (Windows,
 * Linux) la clase existe pero no soporta ninguno, y en Android depende de Google Play Services.
 */
async function nativeDetector(): Promise<DetectorLike | null> {
  const Detector = (globalThis as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  if (typeof Detector !== "function") return null;
  try {
    const supported = (await Detector.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((format) => supported.includes(format));
    return formats.length > 0 ? new Detector({ formats }) : null;
  } catch {
    return null;
  }
}

/**
 * Escaneo por cámara (D-3, D-4.5), continuo mientras está abierto. `@zxing/browser` se carga con
 * `import()` sólo al abrir la cámara para no inflar el bundle de quien usa pistola.
 *
 * Fix 2-dic-2026 (Chrome no leía, Safari sí): la cámara se abre con `openBackCamera` (trasera
 * principal, 1280×720, enfoque continuo). El detector nativo, donde existe y sirve, lee primero;
 * zxing (el que usa Safari) lee siempre también, cada segundo cuadro mientras el nativo esté sano
 * y en cada cuadro si el nativo falla o no existe. Así un `BarcodeDetector` que no lee nada en
 * silencio ya no deja la cámara inútil. Si la cámara no abre, explica por qué y regresa a pistola.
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
    let stream: MediaStream | null = null;
    let timer = 0;

    const emit = (code: string) => {
      if (!cancelled && accept(code)) onScanRef.current(code);
    };

    async function start(target: HTMLVideoElement) {
      try {
        const [native, zxing] = await Promise.all([nativeDetector(), import("@zxing/browser")]);
        if (cancelled) return;
        const opened = await openBackCamera();
        if (cancelled) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        target.srcObject = opened;
        try {
          await target.play();
        } catch {
          // `autoPlay` + `muted` lo arrancan igual; un `play()` interrumpido no es falla de cámara.
        }
        if (cancelled) return;
        setStarting(false);

        const reader = new zxing.BrowserMultiFormatReader();
        let detector = native;
        let nativeErrors = 0;
        let canvas: HTMLCanvasElement | null = null;
        let context: CanvasRenderingContext2D | null = null;
        let tick = 0;

        const readWithZxing = (): string | null => {
          const width = target.videoWidth;
          const height = target.videoHeight;
          if (!width || !height) return null;
          if (!canvas || canvas.width !== width || canvas.height !== height) {
            canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            context = canvas.getContext("2d", { willReadFrequently: true });
          }
          if (!context) return null;
          context.drawImage(target, 0, 0, width, height);
          try {
            return reader.decodeFromCanvas(canvas).getText();
          } catch {
            // Sin código en este cuadro (NotFound, checksum, formato): se intenta en el siguiente.
            return null;
          }
        };

        const loop = async () => {
          if (cancelled) return;
          tick += 1;
          let code: string | null = null;
          if (detector) {
            try {
              const codes = await detector.detect(target);
              code = codes[0]?.rawValue || null;
              nativeErrors = 0;
            } catch {
              nativeErrors += 1;
              if (nativeErrors >= NATIVE_MAX_ERRORS) detector = null;
            }
          }
          if (!cancelled && !code && (!detector || tick % 2 === 0)) code = readWithZxing();
          if (code) emit(code);
          if (!cancelled) timer = window.setTimeout(() => void loop(), TICK_MS);
        };
        void loop();
      } catch (error) {
        if (cancelled) return;
        onDeniedRef.current(cameraErrorMessage(error));
      }
    }

    void start(video);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-muted">
      <video
        ref={videoRef}
        className="aspect-[4/3] w-full object-cover"
        autoPlay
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
