# FIX 2026-11-30 · Acceso a bodega ajena desde la tienda (hotfix 1.0.1)

## Reporte

> Accedí con mi cuenta de admin a mi bodega (vacía), después abrí la tienda de `seed-presentacion`,
> le di a "Acceso del equipo" y me abrió la bodega de muestra con todos sus datos. Salí de sesión,
> volví a entrar y ahora entro directo a la bodega de muestra. — Elias (super admin)

## Análisis

¿Lo puede hacer un usuario normal? **No.** Si no es dueño ni miembro:

- `firestore.rules` le niega `workspaces/{wid}` y todo lo de adentro (prueba existente:
  `tests/firestore-rules/workspaces.test.ts` › "nadie lee una bodega ajena ni lista bodegas, salvo
  el super admin").
- Las rutas `/api` resuelven su rol con `loadWorkspaceActor` y le dan `null`.
- `WorkspaceGate` le muestra "Sin acceso a esta bodega".

Al super admin, en cambio, las reglas y el servidor le dan lectura y rol de admin en todas las
bodegas a propósito, para dar soporte. El fallo estaba en la experiencia, que lo metía a una bodega
ajena sin que la eligiera:

1. `LoginSessionGate` en `/{slug}/acceso`: con una sesión ya abierta, redirigía a
   `/{slug}/inicio` sin revisar si la cuenta era de esa bodega.
2. `belongsToWorkspace` contaba al super admin como "del equipo" de cualquier bodega, así que el
   login de la tienda lo dejaba pasar.
3. `WorkspaceGate` guardaba en `localStorage` (`rs:lastWorkspace:{uid}`) **cualquier** bodega
   abierta, y `resolveHomeSlug` usaba esa última sin validarla: al volver a entrar, la bodega ajena
   quedaba como inicio.

## Corrección

- [x] `belongsToWorkspace`: sólo dueño o miembro. El super admin que entra por una tienda ajena va
      a su propia bodega con un aviso ("ábrela desde Administración").
- [x] `LoginSessionGate` recibe `target = { workspaceId, slug }` y sólo salta a la bodega de la
      tienda si está en `workspaceIds` de la sesión (la propia y las de sus membresías); si no, a
      su inicio.
- [x] `useSessionStore.workspaceIds` (lo llenan `SessionProvider` y `VerifyInviteScreen` con
      `ownWorkspaceIds`).
- [x] `WorkspaceGate` sólo recuerda bodegas propias o de membresía, y muestra una franja "Estás
      revisando X como super admin" con "Volver a mi bodega" cuando no lo es.
- [x] `resolveHomeSlug` ignora una última bodega que no sea suya (limpia el `localStorage` que ya
      quedó con `seed-presentacion`).
- [x] `/admin` usa el inicio resuelto, no el `localStorage` crudo.
- [x] Pruebas: `scope.test.ts`, `home-slug.test.ts`, `LoginSessionGate.test.tsx`.

Sin cambios en `firestore.rules` ni `storage.rules`: el despliegue es sólo App Hosting.

## Segundo síntoma: el login general sale con la marca de la muestra

> En incógnito, en `stock.runaforge.app/login`, el login salía naranja (el de Bodega Muestra) y al
> crear una cuenta decía que no pertenecía a Bodega Muestra. Se arregló borrando el almacenamiento.

No era almacenamiento ni dominios (no hay ninguno dado de alta). Con `cacheComponents`, Next
conserva hasta 3 rutas visitadas ocultas con `<Activity>`: **deja su DOM en el documento**. La marca
se inyectaba con un `<style>` en el árbol con selectores globales (`html:root:not(.dark)`), así que
al salir de la tienda o del panel de una bodega por navegación del cliente (cerrar sesión, "Inicio",
el login) ese `<style>` oculto seguía pintando todo con la marca de esa bodega. Recargar o borrar el
sitio lo quitaba.

- [x] `BrandStyle` (cliente) mete la marca global en `<head>` desde un `useLayoutEffect` y la quita
      al desmontar; `<Activity>` desmonta los efectos al ocultar la ruta.
- [x] `BrandFrame` (tienda, login de bodega, seguimiento) pinta desde el servidor sólo su
      contenedor (`[data-brand="<huella>"]`, `scopedThemeCss`), nunca `<html>`.
- [x] Cerrar sesión hace navegación completa a `/login`: no quedan rutas ocultas con datos, marca ni
      estado de módulo de la cuenta anterior.
- [x] Dominios: `stock.runaforge.app` cuenta como host de la plataforma aunque falte
      `NEXT_PUBLIC_APP_URL`, y el formulario de Dominios no deja dar de alta el host de la plataforma.
- [x] Pruebas: `BrandFrame.test.tsx`, `rewrite.test.ts`.

## 1.0.2 · con sesión abierta, el login de una tienda ajena se queda en esa tienda

> Con mi sesión abierta entré a la tienda de Bodega Muestra y le di a "Acceso del equipo": ya no
> entro a la muestra, pero me lleva a mi propia bodega. Debería mostrarme el login de esa bodega.
> — Elias

- [x] `LoginSessionGate` con `target` ya no redirige a nadie que no sea del equipo: muestra, con la
      marca de esa bodega, "Tienes la sesión abierta con {correo}, que no es del equipo de {bodega}"
      con "Cerrar sesión y entrar con otra cuenta" (cierra sesión y recarga a ese mismo login), un
      aviso en rojo de que se cierra la sesión actual, e "Ir a mi bodega".
- [x] `LoginForm` en el login de una bodega trata igual al super admin que a todos: si no es del
      equipo, cierra sesión y avisa "Esta cuenta no pertenece a …".
- [x] Pruebas: `LoginSessionGate.test.tsx`.
