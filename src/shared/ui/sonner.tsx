"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";

const Toaster = ({ ...props }: ToasterProps) => {
  // Arriba en los dos tamaños, y por el mismo motivo en ambos (FIX-0205): abajo el toast se
  // sienta encima de lo que se acaba de tocar. En móvil era el BottomNav; en escritorio son los
  // botones de acción de la esquina inferior derecha —el pie de un diálogo, el flotante de subir—
  // que quedaban tapados justo cuando el toast confirmaba la acción anterior.
  //
  // La diferencia que queda es sólo la anchura útil: en móvil el toast ocupa casi todo el ancho,
  // así que centrado; en escritorio se ancla a la derecha, donde nace la mayoría de las acciones.
  const isDesktop = useMediaQuery("(min-width: 768px)");

  return (
    <Sonner
      // El esquema del SISTEMA, y da igual: los tres colores que `sonner` decide con él —fondo,
      // texto y borde— se le pasan abajo como tokens de la bodega, y el cuarto que quedaba fuera
      // —el del texto secundario, que llegaba casi blanco sobre un toast blanco— lo fija ahora
      // `globals.css` con `--muted-foreground` (FIX-2120). El esquema de la app lo elige cada
      // bodega y no tiene por qué coincidir con el del sistema operativo.
      theme="system"
      position={isDesktop ? "top-right" : "top-center"}
      // Por DEBAJO del Topbar, que mide 56 px y es fijo. Con el desplazamiento por defecto de
      // sonner el toast caía justo encima de «Cotizador rápido» y del menú de la cuenta: habríamos
      // mudado el estorbo de una esquina a la otra en vez de quitarlo. En móvil el Topbar es el
      // mismo, así que la cuenta no cambia.
      offset={64}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
