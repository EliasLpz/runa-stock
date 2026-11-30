# Design System · Runa Stock

> Versión inicial (Fase 0, 29-nov-2026). Crece con cada componente que se agregue a `shared/ui`.

## Principios

- **Operativo antes que decorativo**: se usa de pie, con el teléfono en una mano y la pistola en
  la otra. Objetivos táctiles de 44 px, contraste AA, lectura rápida de números.
- **Tokens, nunca literales**: cada bodega pondrá sus colores (Fase 13). Toda superficie se pinta
  con tokens; `npm run lint` falla con un `zinc-*`/`slate-*` fuera de `/`, `/login` y `/legal/**`.
- **Números en Geist Mono**: precios, cantidades, folios, códigos.
- **Movimiento con resorte** (`--ease-spring`, framer-motion `type: "spring"`), nunca duraciones
  rígidas largas. Respeta `prefers-reduced-motion`.

## Esquemas

Claro (`:root`, `.light`) y oscuro (`.dark`), resueltos por `next-themes` (default: sistema). Los
valores viven en `src/app/globals.css`.

| Token                | Claro                           | Oscuro            | Uso                                        |
| -------------------- | ------------------------------- | ----------------- | ------------------------------------------ |
| `background`         | `#fafafa`                       | `#09090b`         | Fondo de página                            |
| `foreground`         | `#18181b`                       | `#fafafa`         | Texto principal                            |
| `card` / `popover`   | `#ffffff`                       | `#121215`         | Superficies elevadas                       |
| `muted`              | `#f4f4f5`                       | `#18181b`         | Superficies secundarias                    |
| `muted-foreground`   | `#52525b`                       | `#a1a1aa`         | Texto secundario                           |
| `primary`            | `#0f766e`                       | `#14b8a6`         | Botón principal, foco                      |
| `primary-foreground` | `#ffffff`                       | `#042f2e`         | Texto sobre `primary`                      |
| `primary-text`       | `#0f766e`                       | `#2dd4bf`         | Texto/ícono de acento sobre la página (AA) |
| `destructive`        | `#dc2626`                       | `#ef4444`         | Acciones destructivas, errores             |
| `border` / `input`   | negro 10 % / 14 %               | blanco 8 % / 12 % | Bordes                                     |
| `chart-1..5`         | teal, azul, ámbar, morado, rojo | variantes claras  | Series de reportes                         |

`primary-text` existe aparte de `primary` porque un mismo tono no puede ser a la vez fondo de botón
y texto AA sobre el fondo de la página.

## Tipografía

Geist (sans) para la interfaz y Geist Mono para datos, cargadas con `next/font` en
`src/app/layout.tsx`.

## Componentes base (`src/shared/ui`)

button, input, label, card, dialog, alert-dialog, dropdown-menu, sonner (toasts), skeleton, badge,
select, tabs, sheet. Se agregan más con `npx shadcn@latest add` sólo cuando una fase los use.

## Estados obligatorios

Cada pantalla de datos resuelve: cargando (skeleton), vacío (con la acción que lo llena), error
(mensaje en español, sin códigos crudos), sin conexión (botones de venta y recepción
deshabilitados) y sin permiso (no se pide lo que el rol no puede leer).
