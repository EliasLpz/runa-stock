import {
  LOCATION_ROLE_DESCRIPTIONS,
  LOCATION_ROLE_LABELS,
  LOCATION_ROLES,
  type LocationKind,
} from "@/entities/location";
// El modelo puro y no el barril: el barril trae hooks con el SDK de cliente y esto se pinta en el
// servidor (regla FIX-2018).
import {
  APP_MODULES,
  MODULE_PERMISSIONS,
  type AppModule,
  type ModuleAccess,
} from "@/entities/team/model/permissions";
import { cn } from "@/shared/lib/utils";

/** Cómo se llama cada módulo en el menú, para que la tabla hable como la pantalla. */
const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: "Inicio",
  sales: "Ventas",
  quotations: "Cotizaciones",
  tickets: "Pedidos en línea",
  storefront: "Tienda en línea",
  catalog: "Productos",
  purchaseOrders: "Compras",
  inventoryGlobal: "Existencias de toda la bodega",
  repairs: "Reparaciones",
  assignments: "Envíos a puntos",
  locationInventory: "Existencias",
  requests: "Surtido de puntos",
  ledger: "Cobranza",
  payments: "Registrar pagos",
  reports: "Reportes",
  customers: "Clientes",
  suppliers: "Proveedores",
  branches: "Puntos y Directorio",
  team: "Equipo",
  settings: "Ajustes, Marca y PDF",
};

/** Orden del menú (Ajustes 9), no el de la matriz: así se lee de arriba abajo como el panel. */
const MENU_ORDER = Object.keys(MODULE_LABELS) as AppModule[];

const KIND_LABELS: Record<LocationKind, string> = {
  main: "Bodega principal",
  branch: "Puntos",
};

const ACCESS_LABELS: Record<ModuleAccess, string> = { write: "Edita", read: "Ve", none: "—" };

function isAppModule(value: string): value is AppModule {
  return (APP_MODULES as readonly string[]).includes(value);
}

function AccessCell({ access }: { access: ModuleAccess }) {
  return (
    <td className="px-2 py-1.5 text-center">
      <span
        className={cn(
          "inline-block min-w-12 rounded-full px-2 py-0.5 text-xs",
          access === "write" && "bg-primary/10 font-medium text-primary-text",
          access === "read" && "bg-muted text-foreground",
          access === "none" && "text-muted-foreground/60",
        )}
      >
        {ACCESS_LABELS[access]}
        {access === "none" && <span className="sr-only">Sin acceso</span>}
      </span>
    </td>
  );
}

function RoleHeader() {
  return (
    <thead>
      <tr className="border-b border-border text-xs text-muted-foreground">
        <th scope="col" className="px-2 py-2 text-left font-medium">
          Pantalla
        </th>
        {LOCATION_ROLES.map((role) => (
          <th key={role} scope="col" className="px-2 py-2 text-center font-medium">
            {LOCATION_ROLE_LABELS[role]}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Frame({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[20rem] text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

/**
 * Tabla completa de roles y accesos (Ajustes 9, pedido de Elias): sale de `MODULE_PERMISSIONS`,
 * la misma matriz que decide el menú, así que la guía nunca se queda vieja. Una tabla por tipo de
 * ubicación porque el mismo rol no hace lo mismo en la principal que en un punto.
 */
export function RolesAccessTable() {
  return (
    <div className="flex flex-col gap-8">
      {(["main", "branch"] as const).map((kind) => (
        <section key={kind} className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-foreground">{KIND_LABELS[kind]}</h2>
          <ul className="grid gap-2 sm:grid-cols-3">
            {LOCATION_ROLES.map((role) => (
              <li key={role} className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <span className="font-medium text-foreground">{LOCATION_ROLE_LABELS[role]}</span>
                <p className="mt-1 text-muted-foreground">
                  {LOCATION_ROLE_DESCRIPTIONS[kind][role]}
                </p>
              </li>
            ))}
          </ul>
          <Frame caption={`Accesos por rol en ${KIND_LABELS[kind].toLowerCase()}`}>
            <RoleHeader />
            <tbody>
              {MENU_ORDER.filter((module) =>
                LOCATION_ROLES.some((role) => MODULE_PERMISSIONS[module][kind][role] !== "none"),
              ).map((module) => (
                <tr key={module} className="border-b border-border last:border-0">
                  <th scope="row" className="px-2 py-1.5 text-left font-normal text-foreground">
                    {MODULE_LABELS[module]}
                  </th>
                  {LOCATION_ROLES.map((role) => (
                    <AccessCell key={role} access={MODULE_PERMISSIONS[module][kind][role]} />
                  ))}
                </tr>
              ))}
            </tbody>
          </Frame>
          {kind === "branch" && (
            <p className="text-xs text-muted-foreground">
              Lo que no aparece aquí (compras, inventario de la bodega, asignaciones, proveedores,
              pagos) es sólo de la bodega principal.
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * Quién entra a las pantallas de una página de la guía, en la principal y en los puntos. Una fila
 * por pantalla y lugar; un lugar donde nadie entra no se pinta.
 */
export function ModuleAccessTable({ modules }: { modules: string[] }) {
  const rows = modules
    .filter(isAppModule)
    .flatMap((module) =>
      (["main", "branch"] as const)
        .filter((kind) =>
          LOCATION_ROLES.some((role) => MODULE_PERMISSIONS[module][kind][role] !== "none"),
        )
        .map((kind) => ({ module, kind })),
    );
  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-foreground">Quién entra</h2>
      <Frame caption="Quién entra a estas pantallas según su rol">
        <RoleHeader />
        <tbody>
          {rows.map(({ module, kind }) => (
            <tr key={`${module}-${kind}`} className="border-b border-border last:border-0">
              <th scope="row" className="px-2 py-1.5 text-left font-normal text-foreground">
                {MODULE_LABELS[module]}
                <span className="block text-xs text-muted-foreground">{KIND_LABELS[kind]}</span>
              </th>
              {LOCATION_ROLES.map((role) => (
                <AccessCell key={role} access={MODULE_PERMISSIONS[module][kind][role]} />
              ))}
            </tr>
          ))}
        </tbody>
      </Frame>
    </section>
  );
}
