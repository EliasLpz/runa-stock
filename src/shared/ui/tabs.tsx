"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { Tabs as TabsPrimitive } from "radix-ui";

import { cn } from "@/shared/lib/utils";

const TabsActiveValueContext = React.createContext<string | undefined>(undefined);
const TabsIndicatorIdContext = React.createContext<string>("tabs");

function Tabs({
  className,
  orientation = "horizontal",
  value,
  defaultValue,
  onValueChange,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const indicatorId = React.useId();
  const [internalValue, setInternalValue] = React.useState<string | undefined>(defaultValue);
  const activeValue = value !== undefined ? value : internalValue;

  return (
    <TabsIndicatorIdContext.Provider value={indicatorId}>
      <TabsActiveValueContext.Provider value={activeValue}>
        <TabsPrimitive.Root
          data-slot="tabs"
          data-orientation={orientation}
          value={value}
          defaultValue={defaultValue}
          onValueChange={(next) => {
            setInternalValue(next);
            onValueChange?.(next);
          }}
          className={cn("group/tabs flex gap-2 data-horizontal:flex-col", className)}
          {...props}
        />
      </TabsActiveValueContext.Provider>
    </TabsIndicatorIdContext.Provider>
  );
}

const tabsListVariants = cva(
  // `overflow-x-auto` sin fijar `overflow-y` deja que el eje Y herede "auto" también (así lo
  // define la spec de CSS cuando un eje es "visible" y el otro no) — eso es lo que producía la
  // barra de scroll vertical espuria y el parpadeo horizontal al cambiar de pestaña (la
  // animación de `layoutId` del indicador activo genera un desbordamiento de sub-píxel que con
  // ambos ejes en "auto" dispara el scrollbar). Fijar `overflow-y-hidden` explícito lo evita.
  //
  // `justify-start`, no `justify-center` (FIX-1110): con más pestañas de las que caben,
  // `justify-content: center` desborda por los DOS lados y el izquierdo queda fuera del alcance
  // del scroll — en el Taller, en móvil, la primera pestaña arrancaba en «acidad y ROI» y no había
  // forma de llegar a «Cap». Cuando sí caben no cambia nada: los triggers son `flex-1` y se
  // reparten el ancho igual que antes.
  "group/tabs-list inline-flex max-w-full items-center justify-start overflow-x-auto overflow-y-hidden rounded-lg p-[3px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  value,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const activeValue = React.useContext(TabsActiveValueContext);
  const indicatorId = React.useContext(TabsIndicatorIdContext);
  const isActive = value !== undefined && activeValue === value;

  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      value={value}
      className={cn(
        "text-foreground/60 hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring dark:text-muted-foreground dark:hover:text-foreground relative inline-flex h-[calc(100%-1px)] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap transition-colors group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent",
        "data-active:text-foreground dark:data-active:text-foreground",
        "after:bg-foreground after:absolute after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-5px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className,
      )}
      {...props}
    >
      {isActive && (
        <motion.span
          layoutId={`${indicatorId}-tabs-indicator`}
          className="bg-background dark:bg-input/30 absolute inset-0 rounded-md shadow-sm group-data-[variant=line]/tabs-list:hidden"
          // `bounce: 0` (spring críticamente amortiguado, sin overshoot): con bounce > 0 el
          // indicador rebasaba momentáneamente su destino al saltar entre pestañas lejanas
          // (ej. primera -> última), lo que dentro de un `TabsList` con overflow-x-auto disparaba
          // un scroll horizontal fantasma durante la animación.
          transition={{ type: "spring", bounce: 0, duration: 0.4 }}
        />
      )}
      <motion.span
        whileTap={{ scale: 0.97 }}
        className="relative z-10 inline-flex items-center gap-1.5"
      >
        {children}
      </motion.span>
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
