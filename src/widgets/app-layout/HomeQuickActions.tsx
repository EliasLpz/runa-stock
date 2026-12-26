"use client";

import { motion } from "framer-motion";
import { homeActions } from "./quick-actions";
import { useQuickActions } from "./useQuickActions";

const SPRING = { type: "spring", stiffness: 420, damping: 30 } as const;

/**
 * "¿Qué quieres hacer?" (D-28.4): las tareas del día del rol, a un toque, arriba de Inicio. Van
 * dentro de la página, nunca flotando: el botón de venta rápida sigue siendo el único flotante.
 */
export function HomeQuickActions() {
  const { context, run } = useQuickActions();
  const actions = context ? homeActions(context) : [];
  if (actions.length === 0) return null;

  return (
    <section aria-labelledby="home-actions" className="flex flex-col gap-2">
      <h2 id="home-actions" className="text-sm font-medium text-muted-foreground">
        ¿Qué quieres hacer?
      </h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <motion.button
              key={action.key}
              type="button"
              onClick={() => run(action)}
              whileTap={{ scale: 0.96 }}
              transition={SPRING}
              className="flex min-h-14 items-center gap-2.5 rounded-xl border border-border bg-card p-2.5 text-left outline-none hover:border-primary/60 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-20 sm:flex-col sm:items-start sm:justify-between sm:gap-2 sm:p-3"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-text">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground">{action.label}</span>
                <span className="truncate text-xs text-muted-foreground">{action.hint}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
