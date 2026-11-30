"use client";

import * as React from "react";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";

/**
 * Patrón de Runa Forge: misma API que `Dialog`, pero resuelve a un `Dialog` centrado en escritorio
 * (≥768 px) y a un `Drawer` inferior con gesto de deslizar para cerrar en el teléfono, sin que cada
 * pantalla tenga que decidirlo.
 *
 * Diferencia con Forge: aquí el `Drawer` no trae padding en su contenido (sólo cabecera y pie), así
 * que el cuerpo va en `DialogBody`, que en el cajón le pone el margen y el scroll y en el diálogo no
 * hace nada (el diálogo ya trae su padding).
 */
const ResponsiveDialogContext = React.createContext(true);

type ResponsiveDialogProps = React.ComponentProps<typeof Dialog> & {
  /**
   * Sólo aplica al `Drawer` (vaul). Con `true` el cajón se redimensiona al abrirse el teclado y al
   * cerrarlo deja congelada la altura de la primera vez (Runa Forge FIX-1110): un cajón que crece
   * con lo que se agrega, como la venta rápida, lo apaga.
   */
  repositionInputs?: boolean;
};

function ResponsiveDialog({ repositionInputs, ...props }: ResponsiveDialogProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  return (
    <ResponsiveDialogContext.Provider value={isDesktop}>
      {isDesktop ? (
        <Dialog {...props} />
      ) : (
        <Drawer repositionInputs={repositionInputs} {...props} />
      )}
    </ResponsiveDialogContext.Provider>
  );
}

function ResponsiveDialogTrigger(props: React.ComponentProps<typeof DialogTrigger>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? <DialogTrigger {...props} /> : <DrawerTrigger {...props} />;
}

function ResponsiveDialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogContent>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? (
    <DialogContent className={className} {...props}>
      {children}
    </DialogContent>
  ) : (
    <DrawerContent>{children}</DrawerContent>
  );
}

function ResponsiveDialogBody({ className, ...props }: React.ComponentProps<"div">) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col gap-4",
        !isDesktop && "overflow-y-auto px-4 pb-2",
        className,
      )}
      {...props}
    />
  );
}

function ResponsiveDialogHeader(props: React.ComponentProps<typeof DialogHeader>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? <DialogHeader {...props} /> : <DrawerHeader {...props} />;
}

function ResponsiveDialogFooter(props: React.ComponentProps<typeof DialogFooter>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? <DialogFooter {...props} /> : <DrawerFooter {...props} />;
}

function ResponsiveDialogTitle(props: React.ComponentProps<typeof DialogTitle>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? <DialogTitle {...props} /> : <DrawerTitle {...props} />;
}

function ResponsiveDialogDescription(props: React.ComponentProps<typeof DialogDescription>) {
  const isDesktop = React.useContext(ResponsiveDialogContext);
  return isDesktop ? <DialogDescription {...props} /> : <DrawerDescription {...props} />;
}

export {
  ResponsiveDialog as Dialog,
  ResponsiveDialogBody as DialogBody,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogDescription as DialogDescription,
  ResponsiveDialogFooter as DialogFooter,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
  ResponsiveDialogTrigger as DialogTrigger,
};
