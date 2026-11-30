# Fase 14 · Dominios propios por bodega

> Estado: cerrada (29-nov-2026), salvo el alta del primer dominio real (titular) · Depende de: Fase 13 · Plan: §6

## Decisiones de la fase

- **D-14.1** `domains/{hostname}` → `{ workspaceId, status }`, solo super admin.
- **D-14.2** `src/proxy.ts` lee `Host`; dominio de cliente → reescritura a `/b/[slug]/…`. Leer la guía
  `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` antes de escribirlo.
- **D-14.3** Login acotado: sin membresía activa en esa bodega → `signOut` + mensaje. Es experiencia,
  no seguridad; la seguridad son las reglas.
- **D-14.4** Google solo por popup.

## Tareas atómicas

- [x] [VERIFICAR] tope de dominios por backend de App Hosting y soporte de comodín. (La doc no lo dice; queda como verificación del titular en el runbook.)
- [x] Colección + reglas + panel en `/admin` (alta, estado, checklist de las tres altas manuales).
- [x] `proxy.ts` con caché corta del mapa de dominios (Admin SDK vía ruta interna).
- [x] Login de dominio con marca de la bodega y verificación de membresía.
- [x] `docs/RUNBOOK-PRODUCCION.md`: alta de dominio (App Hosting, Auth authorized domains,
      clave reCAPTCHA) y cómo revertir.
- [x] Pruebas del ruteo por host (unitarias de la función de resolución).
- [x] build · lint · format · test · commit `feat(fase-14): …`.
- [ ] Queda abierto y es del titular: dar de alta el primer dominio real.

## Notas de ejecución (29-nov-2026)

- **D-14.5 · Sin prefijo `/b/`.** El plan hablaba de reescribir a `/b/[slug]`; las rutas de la
  bodega ya son `/{slug}/…` (tienda en `/{slug}`, panel en `/{slug}/inicio`), así que en el dominio
  propio se reescribe a eso mismo. Lo que ya empieza con `/{slug}` pasa tal cual, de modo que los
  enlaces internos del panel funcionan en los dos dominios sin tocar ningún `href`. Globales que
  nunca se reescriben: `/_next`, `/api`, `/admin`, `/legal`, `/reset-password` y archivos sueltos.
  `/login` → `/{slug}/acceso` (login con marca, también accesible sin dominio).
- **D-14.6 · Admin SDK directo en el proxy.** En Next 16 el proxy corre en Node, así que lee
  `domains/{host}` y la bodega con el Admin SDK (`entities/domain/server.ts`) sin la "ruta
  interna" del plan, que habría sido un `fetch` a sí mismo por petición. Caché en memoria de 60 s
  por host, también para lo que no es dominio de nadie; un error de lectura no se guarda y deja
  pasar la petición. Los hosts de la plataforma (localhost, `*.hosted.app`, `*.web.app`,
  `*.firebaseapp.com`, `*.run.app` y el de `NEXT_PUBLIC_APP_URL`) ni se buscan. Host de
  `x-forwarded-host` si viene (balanceador de App Hosting).
- **D-14.7 · `domains` lo escribe el super admin desde el cliente**, como las banderas: forma
  validada en reglas (hostname = id, bodega existente, estados conocidos, la bodega no se cambia,
  no se borra: se apaga). Nace `pending`; el panel sólo deja encender con las tres altas marcadas.
- **D-14.3 aplicado:** con el login acotado, el alta no crea bodega propia en revisión
  (`setLoginScope`); tras autenticar, `belongsToWorkspace` (dueño, miembro activo o super admin) o
  `signOut` + "Esta cuenta no pertenece a {bodega}". Google sigue por popup (D-14.4).
- Pruebas: `entities/domain/lib/rewrite.test.ts`, `features/auth/model/scope.test.ts`,
  `tests/server-routes/domains.test.ts` (resolución y caché), `tests/firestore-rules/domains.test.ts`.
