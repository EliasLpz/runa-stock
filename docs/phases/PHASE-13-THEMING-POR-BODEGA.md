# Fase 13 · Theming por bodega

> Estado: cerrada (29-nov-2026) · Depende de: Fase 1 · Plan: §8

## Decisiones de la fase

- **D-13.1** `workspaces.theme: { primary, secondary, accent, colorScheme, logoUrl }`, copiado al
  storefront público.
- **D-13.2** Se inyecta como variables CSS que alimentan los tokens existentes; ningún componente
  conoce colores de cliente; `check-color-literals` sigue vigente.
- **D-13.3** Contraste WCAG AA calculado; avisa y no bloquea.
- **D-13.4** Puntos heredan el tema; `settings.labels` opcional para que el dueño diga "sucursal".

## Tareas atómicas

- [x] Esquema + reglas (solo dueño/admin `main`).
- [x] `shared/lib/contrast.ts` + pruebas; generador de escala desde un hex.
- [x] Logo en `workspaces/{wid}/branding/` con `storage.rules`.
- [x] Pantalla de marca con vista previa en vivo (panel y tienda).
- [x] build · lint · format · test · test:rules · commit `feat(fase-13): …`.

## Notas de ejecución (29-nov-2026)

- **D-13.5 · La tienda lee la marca de la bodega, sin copia.** D-13.1 pedía copiarla al
  storefront para que un cliente la leyera; la tienda pública se pinta en el servidor con el Admin
  SDK (FIX-2018), así que `resolvePublicStore` la lee directo de `workspaces/{wid}.theme`. Sin
  copia no hay nada que se desfase al cambiar colores.
- **D-13.6 · `theme` sólo por servidor.** `POST /api/workspace/theme` (dueño o admin de la
  principal, con `isMainAdmin`). La regla del dueño no incluye `theme`: así el logo siempre se
  valida (tiene que ser un archivo de `workspaces/{wid}/branding/` en Storage; la tienda no carga
  imágenes de otro sitio) y el admin de la principal que no es dueño también puede cambiarla.
- **D-13.7 · Tokens, no componentes.** `entities/workspace/model/theme.ts` traduce los tres
  colores a variables (`--primary`, `--primary-foreground`, `--primary-text`, `--ring`,
  `--secondary*`, `--accent*`, `--chart-1..3`, `--sidebar-*`) por esquema. Primario: tal cual en
  claro; en oscuro se aclara hasta 3:1 contra la tarjeta. `--primary-text` siempre se ajusta a
  4.5:1 (mismo tono). Secundario y acento son superficies tenues de su tono. `<BrandStyle>` las
  inyecta en `html:root:not(.dark)` / `html.dark` (más específicas que `globals.css`, alcanzan
  diálogos y avisos montados en `body`) y `<BrandFrame>` en `.runa-brand.light|dark` para la
  tienda, que fuerza el esquema que elija la bodega. El panel respeta el esquema de cada persona.
- **D-13.8 · Avisos.** `themeWarnings`: primario que casi no se ve sobre el fondo claro o texto de
  botón bajo AA (aviso), tonos ajustados para leerse (info). Nunca bloquea guardar.
- **Etiquetas (D-13.4)**: `settings.labels.branchSingular/branchPlural`; por ahora renombran
  "Puntos" en la navegación y la vista previa. El resto de textos sigue diciendo "punto".
- Pantalla `/{slug}/marca` (módulo `settings`, sólo en la principal, nav "Marca"). Logo con
  `ImageGalleryField` (máx. 1, comprimido); el anterior se borra después de guardar.
- Pruebas: `contrast.test.ts`, `theme.test.ts`, `tests/server-routes/theme.test.ts`, storage
  `branding` y la regla de `workspaces` sin `theme`.
