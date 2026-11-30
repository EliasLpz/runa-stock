/**
 * Reloj de las funciones de servidor que mueven inventario y dinero (compras, recepción,
 * asignaciones, ventas, cotizaciones, cuenta corriente, reparaciones). En la app es siempre
 * `Date.now()`: nadie fija nada.
 *
 * Sólo la siembra (`scripts/seed`) lo fija, para sembrar una historia con fechas pasadas (compras
 * de hace dos meses, ventas repartidas en el mes) con **las mismas funciones** que usan las rutas,
 * en vez de reescribir fechas a mano después y dejar movimientos, capas y cargos desfasados. No se
 * toca `Date.now` global: el SDK de Firebase lo usa para sus plazos y sus tokens.
 *
 * Cada lectura con el reloj fijo avanza un milisegundo, para que dos escrituras seguidas no
 * empaten al ordenar.
 */
let fixedAt: number | null = null;
let ticks = 0;

export function serverNow(): number {
  if (fixedAt === null) return Date.now();
  ticks += 1;
  return fixedAt + ticks;
}

/** Fija el reloj (`null` lo regresa a la hora real). Sólo para la siembra. */
export function setServerClock(at: number | null): void {
  fixedAt = at;
  ticks = 0;
}
