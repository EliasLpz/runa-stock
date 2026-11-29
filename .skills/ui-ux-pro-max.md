---
name: UI UX Pro Max Guidelines
description: Patrones de interfaz estrictos para estética industrial, animaciones y uso de tipografías técnicas en Runa Forge.
---

# UI/UX PRO MAX + IMPECCABLE (Forge & Precision)

## 1. El Tema Oscuro como Norma

- La interfaz no tiene toggle a modo claro. Está pensada para reducir la fatiga visual de operadores en entornos industriales.
- Usa escalas `zinc` para profundidad: `bg-zinc-950` para el fondo base, `bg-zinc-900` para tarjetas flotantes, `bg-zinc-800` para estados hover.
- El texto debe tener jerarquía clara: `text-zinc-50` para títulos principales, `text-zinc-400` para texto secundario.

## 2. Tipografía Dual Inteligente

- **Fuente Sans:** Todo lo semántico (nombres, descripciones, etiquetas).
- **Fuente Mono:** Estrictamente todo lo numérico y técnico.
  _Ejemplo:_ `Precio Final: <span className="font-mono text-emerald-400">$2,450.00</span>`

## 3. Homogeneización de Destrucción de Entidades

- Prohibido borrar un registro al hacer clic directo en un botón de basura.
- Siempre encapsular botones de borrado en un `AlertDialog` de Shadcn UI.
- Personalizar el diálogo: Título de advertencia claro, fondo oscurecido (`backdrop-blur`).

## 4. Feedback Visual de Calidad

- **Estados de Carga:** Uso intensivo de `Skeleton` components que mimetizan la estructura que va a cargar, en color `bg-zinc-800 animate-pulse`.
- **Acciones Exitosas:** Uso de `sonner` toasts sutiles en la esquina inferior derecha.

## 5. Formularios Limpios y Técnicos

- Los `Input` no llevan fondo blanco. Son oscuros (`bg-zinc-950/50`) con bordes finos.
- Al hacer foco, resaltar sutilmente (`ring-1 ring-orange-500/50`).
- Usar iconos de `lucide-react` en labels de manera sutil si aportan contexto.

## 6. Microinteracciones (Framer Motion)

- Toda transición de modales debe ser elástica y premium (ej. `type: "spring", bounce: 0.25`).
- Todo cambio numérico en los Dashboard KPIs debe tener un contador en vivo.
