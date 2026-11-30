"use client";

import * as React from "react";

import { cn } from "@/shared/lib/utils";

/**
 * Fase de responsividad general (todas las tablas comparten estos primitivos): por debajo de
 * `md` la tabla deja de depender de scroll horizontal y se convierte en una pila de "cards" por
 * fila — el `<thead>` se oculta (los encabezados no aportan en una card) y cada `<tr>` pasa a
 * `display: block` con borde/fondo propio. Dentro de la card, CADA celda es también
 * `display: block` a ancho completo — una debajo de la otra, sin empaquetarlas en línea entre sí
 * (eso fue justo el primer intento y se veía apretado) — para que ninguna columna quede oculta o
 * amontonada contra otra. La primera celda se destaca como título (negritas) y la última como
 * pie de acciones (separada por un borde superior), pero ambas conservan el mismo bloque de
 * ancho completo que el resto. Es puramente estructural via `:first-child`/`:last-child` — no
 * requiere tocar ninguno de los ~13 widgets que consumen `Table`, así que el fix es de raíz y
 * automático para cualquier tabla nueva.
 */

/**
 * Casi todos los widgets de tabla animan sus filas con `motion.tr` (stagger de Framer Motion al
 * cargar) en vez del `<TableRow>` de abajo — `motion.tr` no puede envolver ese componente sin
 * perder sus props de animación, así que cada widget declaraba su propio `<tr>` con un
 * `className` duplicado a mano (`"hover:bg-muted/50 border-b transition-colors"`), congelado
 * ANTES de que existiera el modo card responsive. Resultado real (bug encontrado por el propio
 * usuario probando Máquinas y Filamentos): esas filas nunca recibían las clases `max-md:*` de
 * tarjeta — no porque el mecanismo fallara, sino porque casi ninguna fila real pasaba por
 * `TableRow`. Se exporta esta constante para que `TableRow` y cada `motion.tr` compartan
 * exactamente la misma clase, en vez de que cada widget mantenga su propia copia divergente.
 */
export const TABLE_ROW_CLASS_NAME =
  "hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted border-b transition-colors max-md:mb-2 max-md:block max-md:rounded-lg max-md:border max-md:border-border max-md:bg-muted/40 max-md:px-3 max-md:py-2.5 max-md:last:mb-0";

/**
 * Mismo problema que `TABLE_ROW_CLASS_NAME`, un nivel arriba: los widgets animan el `<tbody>`
 * completo con `motion.tbody` (para el stagger de sus filas) en vez de `<TableBody>`, así que
 * nunca recibía `max-md:block`. Con el `<table>` ya en `display:block` pero el `<tbody>` real
 * quedándose en su `display:table-row-group` por default del navegador, el navegador genera una
 * tabla anónima huérfana alrededor del `<tbody>` (fixup de CSS2.1 §17.2.1) que se autoajusta al
 * ancho de su contenido en vez de estirarse al 100% del `<table>` — la card resultante ocupaba
 * sólo la mitad del espacio disponible. Se exporta para que `motion.tbody` la use igual que
 * `TableBody`.
 */
// `[&_tr:last-child]:border-0` quita el `border-b` de la última fila en la TABLA de escritorio
// (convención normal: no queda un borde inferior colgando). Sin `md:`, ese `border-0`
// (border-width:0 en las 4 direcciones) también apagaba el contorno completo de la ÚLTIMA CARD
// en mobile, la única sin ese borde — bug reportado por el usuario ("el último elemento de las
// cards no tiene contorno"). Acotado a `md:` para que sólo actúe en la tabla de escritorio.
export const TABLE_BODY_CLASS_NAME = "max-md:block md:[&_tr:last-child]:border-0";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto max-md:overflow-visible"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm max-md:block", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("max-md:hidden [&_tr]:border-b", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody data-slot="table-body" className={cn(TABLE_BODY_CLASS_NAME, className)} {...props} />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium max-md:block max-md:bg-transparent [&>tr]:last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn(TABLE_ROW_CLASS_NAME, className)} {...props} />;
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className,
      )}
      {...props}
    />
  );
}

/**
 * `label` (FIX-1110): el encabezado de la columna, para la tarjeta. Un «1» o un «8h» sueltos en
 * una tarjeta no dicen nada — el `<thead>` que los explicaba se oculta por debajo de `md`. Con
 * `label`, en móvil la celda pasa a una fila «etiqueta a la izquierda · valor a la derecha», que
 * es la distribución que el usuario señaló como la buena en Cotizaciones. En escritorio la
 * etiqueta no se pinta y el envoltorio del valor es `display: contents`, así que la tabla no
 * cambia ni un píxel. Sólo la llevan las celdas cuyo valor solo es ambiguo: las de texto (título,
 * cliente, dirección) se leen sin ella.
 *
 * `max-md:empty:hidden`: una celda vacía (`<TableCell />` de relleno en un pie) en la tarjeta
 * era un renglón hueco con borde, no un hueco de columna.
 */
function TableCell({
  className,
  label,
  children,
  ...props
}: React.ComponentProps<"td"> & { label?: string }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        "max-md:w-full max-md:py-1 max-md:whitespace-normal max-md:empty:hidden",
        label
          ? "max-md:flex max-md:items-center max-md:justify-between max-md:gap-3"
          : "max-md:block",
        "max-md:first:pt-0 max-md:first:pb-1.5 max-md:first:text-sm max-md:first:font-medium",
        "max-md:last:mt-1 max-md:last:border-t max-md:last:border-border/60 max-md:last:pt-2 max-md:last:pb-0",
        className,
      )}
      {...props}
    >
      {label ? (
        <>
          {/* `font-sans` explícito: la celda de un importe es `font-mono`, y la etiqueta no es un dato. */}
          <span className="shrink-0 font-sans text-xs font-normal text-muted-foreground md:hidden">
            {label}
          </span>
          <span className="max-md:min-w-0 max-md:text-right md:contents">{children}</span>
        </>
      ) : (
        children
      )}
    </td>
  );
}

/**
 * La celda de acciones de una fila (FIX-1110). Antes cada tabla escribía
 * `className="flex justify-end gap-1"` sobre su `<td>`, y eso fallaba en dos sitios: en
 * escritorio un `td` en `display: flex` deja de ser una celda de tabla, y en móvil el
 * `max-md:block` de arriba le gana al `flex` base — el `justify-end` desaparecía y los botones
 * fluían a la izquierda de la tarjeta. Aquí la celda sigue siendo celda y el `flex` va **dentro**,
 * así que los botones quedan a la derecha en los dos anchos.
 *
 * En la tarjeta siempre envuelve (Inventario lleva hasta siete acciones y en 375 px no caben en
 * una línea); en la tabla, sólo con `wrap`: sin envolver, el ancho mínimo de la celda es la fila
 * entera de botones y la columna crece para contenerla, que es lo que las tablas ya hacían. Con
 * `wrap` (Máquinas, Usuarios del admin) la columna se queda en su ancho y los botones bajan.
 */
function TableActionsCell({
  className,
  wrap = false,
  children,
  ...props
}: React.ComponentProps<"td"> & { wrap?: boolean }) {
  return (
    <TableCell className={cn("text-right", className)} {...props}>
      <div
        className={cn(
          "flex items-center justify-end gap-1",
          wrap ? "flex-wrap" : "max-md:flex-wrap",
        )}
      >
        {children}
      </div>
    </TableCell>
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableActionsCell,
  TableCaption,
};
