"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MAX_PRODUCT_IMAGES } from "@/entities/product";
import { compressImage, ImageCompressError } from "@/shared/lib/image-compress";
import type { GalleryItem } from "../model/gallery";

/**
 * Galería del formulario (D-3.5): hasta 6 fotos. Cada foto se comprime al elegirla (canvas, 1600
 * px, WebP/JPEG) para que quien sube desde el teléfono se entere en el momento si algo falla. La
 * primera es la portada.
 */
export function ImageGalleryField({
  value,
  onChange,
}: {
  value: GalleryItem[];
  onChange: (items: GalleryItem[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const created = previews.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_PRODUCT_IMAGES - value.length;
    const picked = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > room) toast.warning(`Sólo caben ${MAX_PRODUCT_IMAGES} fotos por producto`);
    setProcessing(true);
    const added: GalleryItem[] = [];
    for (const file of picked) {
      try {
        const compressed = await compressImage(file);
        const preview = URL.createObjectURL(compressed);
        previews.current.add(preview);
        added.push({ kind: "file", key: preview, file: compressed, preview });
      } catch (error) {
        toast.error(
          error instanceof ImageCompressError ? error.message : `No se pudo usar ${file.name}`,
        );
      }
    }
    setProcessing(false);
    if (added.length > 0) onChange([...value, ...added]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function remove(key: string) {
    const item = value.find((candidate) => candidate.key === key);
    if (item?.kind === "file") {
      URL.revokeObjectURL(item.preview);
      previews.current.delete(item.preview);
    }
    onChange(value.filter((candidate) => candidate.key !== key));
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {value.map((item, index) => (
          <li
            key={item.key}
            className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o URL de Storage */}
            <img
              src={item.kind === "url" ? item.url : item.preview}
              alt={index === 0 ? "Portada" : `Foto ${index + 1}`}
              className="size-full object-cover"
            />
            <button
              type="button"
              onClick={() => remove(item.key)}
              className="absolute top-1 right-1 rounded-full bg-background/90 p-1 text-foreground shadow-sm"
              aria-label="Quitar foto"
            >
              <X className="size-3" />
            </button>
          </li>
        ))}
        {value.length < MAX_PRODUCT_IMAGES && (
          <li>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={processing}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:bg-muted"
            >
              {processing ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="size-5" aria-hidden />
              )}
              Foto
            </button>
          </li>
        )}
      </ul>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => void addFiles(event.target.files)}
      />
      <p className="text-xs text-muted-foreground">
        Hasta {MAX_PRODUCT_IMAGES} fotos; la primera es la portada. Se comprimen antes de subir.
      </p>
    </div>
  );
}
