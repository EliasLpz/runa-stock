# Runa Stock

Inventario multi-bodega sobre Firebase: compras por lote o por unidad, asignaciones a puntos de
venta, ventas, cotizaciones, cuenta corriente y reportes.

- Mandato y reglas del repo: [`CLAUDE.md`](CLAUDE.md)
- Plan V1 y fases: [`docs/PLAN-V1.md`](docs/PLAN-V1.md), [`docs/phases/`](docs/phases/)
- Arquitectura: [`ARCHITECTURE.md`](ARCHITECTURE.md) · Producto: [`PRD.md`](PRD.md) · Diseño:
  [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md)

## Arranque local

```bash
npm install
cp .env.example .env.local   # llena los valores de la consola de Firebase
npm run dev                  # http://localhost:3000
```

## Validación

```bash
npm run build
npm run lint          # techo de 0 warnings + guardia de colores
npm run format:check
npm run test
npm run test:rules    # emuladores de Firestore y Storage, requiere JDK 21+
```

Ramas: todo entra a `develop`; `main` sólo para releases (ver `CLAUDE.md` § Flujo de ramas).
