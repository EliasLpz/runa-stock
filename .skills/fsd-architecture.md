---
name: FSD Architecture Rules
description: Reglas de acoplamiento de dependencias y organización por capas usando Feature-Sliced Design.
---

# Feature-Sliced Design (FSD) Rules - Runa Forge

## 1. Principio Fundamental

FSD organiza el código según la responsabilidad de negocio y nivel de acoplamiento. La regla de oro es **las importaciones solo pueden ir de abajo hacia arriba**. Nunca capas inferiores pueden importar de capas superiores.

## 2. Jerarquía de Capas (Bottom to Top)

### 1. `shared/` (Base absoluta)

- Todo el código agnóstico al negocio.
- **Contiene:** Botones, Inputs, Config de Firebase, Helpers de formato de moneda, Types globales.
- **Puede importar de:** Nadie (solo de `node_modules`).

### 2. `entities/` (Dominio del negocio)

- Modelos básicos y schemas de base de datos sin lógica de presentación compleja.
- **Contiene:** Schema Zod de User/Product, UI básica de una tarjeta de producto (sin botones de comprar), Stores base de Zustand.
- **Puede importar de:** `shared/`.

### 3. `features/` (Casos de uso / Acciones)

- Interacciones específicas que el usuario realiza.
- **Contiene:** Formularios (ej. `CreateBudgetForm`), Lógica de Login, Botón de Agregar al carrito.
- **Puede importar de:** `shared/`, `entities/`.

### 4. `widgets/` (Bloques Compuestos)

- Trozos grandes de UI que ensamblan múltiples features y entities.
- **Contiene:** El Header, el Sidebar, la Tabla compleja de Dashboard, el visualizador PDF.
- **Puede importar de:** `shared/`, `entities/`, `features/`.

### 5. `pages/` (Opcional, enrutado en `app/` en Next Router)

- Son las vistas completas conectadas a rutas específicas.
- **Contiene:** El Dashboard general, la vista de detalles de una cotización.
- **Puede importar de:** Todos los anteriores.

## 3. Alias y Nombres

- Siempre usa los paths absolutos: `@/shared/...`, `@/features/...`.
- Usa el patrón de Indexing (Public API): Cada módulo exporta en un `index.ts` lo que es público.

## 4. Next.js App Router Compliance

- Evita `"use client"` a menos que sea estrictamente necesario para estado o interactividad.
- Ubica Layouts y lógica de SSR estrictamente en `app/` o `pages/`. Mueve la UI densa a `widgets/`.
