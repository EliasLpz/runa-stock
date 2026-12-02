# Fase 19 · Módulos por cuenta

> Estado: cerrada (2-dic-2026) · Depende de: Fase 15 · Rama: `develop` · Análisis:
> `docs/ANALISIS-MODULOS-POR-CUENTA.md`

## Por qué

Elias administra con su cuenta personal y no usa el sistema como cliente: quiere que su menú sólo
tenga Super admin. Y, para soporte o mantenimiento, apagar un módulo a una cuenta concreta sin
tocar a nadie más. En Runa Forge el bloqueo funcionaba pero el menú seguía enseñando el módulo
(FIX-2029): aquí la decisión es una sola para menú, pantalla, servidor y reglas.

## Decisiones de la fase

- **D-19.1** Por cuenta y en todas sus bodegas: `users/{uid}.blockedModules`. El dueño no tiene
  documento en `members` y `users/{uid}` ya se lee en reglas, servidor y cliente (cero lecturas
  nuevas).
- **D-19.2** La cuenta ve "<módulo> está en mantenimiento para tu cuenta" y el motivo opcional.
- **D-19.3** Reglas: escrituras de cliente del módulo + lecturas de colecciones de un solo módulo
  (`tickets`, `branchRequests`). Las lecturas compartidas (ventas, cuenta corriente, inventario,
  catálogo) no se cierran: apagar Ventas no rompe Reportes.
- **D-19.4** El dueño de una bodega no apaga módulos a su gente (para eso está el rol por
  ubicación). Fuera de alcance.
- **D-19.5** Precedencia, todas sólo apagan: bandera global → bandera de la bodega (D-15.4) →
  cuenta → rol. En servidor la bandera responde 404 y la cuenta 403 (`code: "module-blocked"`).
- **D-19.6** "Super admin" no es un módulo: se puede "Apagar todo" a uno mismo sin quedarse fuera.
  Inicio decide el aterrizaje: si está cerrado, manda al primer módulo visible o a Super admin.

## Tareas atómicas

### 19.1 · Una sola decisión

- [x] `entities/module-access`: `MODULE_FLAG`, `MODULE_GROUPS`, `resolveModuleBlock`,
      `useModuleAccess` + pruebas de precedencia y de cobertura de módulos.
- [x] Menú (`useNavItems`, también barra inferior) espera a perfil y banderas; `NavItem.flag` se
      fue a `MODULE_FLAG`.
- [x] `ModuleGuard` con las cuatro capas (arregla `/ventas` abierto con su bandera apagada).
- [x] Pestañas de Ajustes, tarjetas de Inicio y venta rápida con la misma función.
- [x] `HomeGuard` en `/inicio`: primer módulo visible o Super admin.

### 19.2 · Super admin

- [x] `POST /api/admin/users/{uid}/modules` (sólo super admin; sella `UpdatedAt/By`).
- [x] Cuentas → "Módulos": grupos del menú, Apagar todo / Abrir todo, motivo; insignia "N
      apagados" en la tabla.
- [x] Pruebas de ruta y de reglas (nadie se devuelve los módulos desde el cliente).

### 19.3 · Servidor

- [x] `blockedModules` en `RequestUser` (misma lectura) y en `WorkspaceActor`.
- [x] `guardInventory` con `module` obligatorio (37 llamadas); `assertModuleOpen` en códigos de
      catálogo, marca, estado de puntos y equipo.
- [x] Avisos push: no llegan a quien tiene el módulo apagado.
- [x] Pruebas: 403 a la cuenta, 200 a otra de la bodega, la bandera manda primero.

### 19.4 · Reglas

- [x] `moduleOpen(m)` en `firestore.rules` y `tests/firestore-rules/module-blocks.test.ts`.
- [x] `ARCHITECTURE.md` §5 y `docs/PRUEBAS-MANUALES.md`.
- [ ] Deploy de reglas en el release (`firebase deploy --only firestore`) — lo hace Elias.

### Cierre

- [x] build · lint · format:check · test · test:rules.
