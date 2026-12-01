import type { ReactNode } from "react";
import { CustomDomainNote } from "@/shared/ui/custom-domain-note";

/**
 * Extras del dominio propio en Marca (1.2.6): la app instalable y lo que se ve al compartir el
 * enlace, juntos en un recuadro. Sin dominio activo se ven deshabilitados con el aviso de que es un
 * extra que se pide a soporte; el servidor tampoco los guarda (`workspaceHasDomain`).
 */
export function DomainExtrasSection({
  hasDomain,
  children,
}: {
  hasDomain: boolean;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-foreground">Tu dominio propio</h2>
        <p className="text-sm text-muted-foreground">
          Lo que cambia cuando tu bodega tiene su propia dirección. Aplica a la bodega y a todos sus
          puntos.
        </p>
      </div>
      {!hasDomain && (
        <CustomDomainNote>
          Disponible con dominio propio: tu tienda en tu dirección, tu app instalable con tu ícono y
          tu nombre, y la descripción de tu enlace al compartirlo.
        </CustomDomainNote>
      )}
      <div className="flex flex-col gap-6 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-6">
        {children}
      </div>
    </section>
  );
}
