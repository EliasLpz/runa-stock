# Runbook de producción · Runa Stock

> Esqueleto de la Fase 0. Cada sección se llena en la fase que la necesite. Lo ejecuta Elias.

## 1. Proyecto y backend

- Proyecto de Firebase: `runa-stock` (número 5360005604). Backend de App Hosting: `runa-stock`.
- Variables de entorno: lista completa en `.env.example`; las `NEXT_PUBLIC_*` con BUILD + RUNTIME
  en `apphosting.yaml` o en la consola.

## 2. Release

Ver `CLAUDE.md` § Flujo de ramas: validar en local → `npm version` en `develop` → PR a `main` →
tag → deploy desde `main`.

## 3. Reglas e índices

`firebase deploy --only firestore:rules,firestore:indexes,storage` cuando un release cambie
`firestore.rules`, `firestore.indexes.json` o `storage.rules`.

## 4. App Check

_(Pendiente: Fase 1.)_ Orden obligatorio: registrar la app con reCAPTCHA v3, desplegar con
`NEXT_PUBLIC_ENABLE_APP_CHECK=true` en **monitor**, revisar la métrica de peticiones verificadas,
y sólo después pasar a **enforce**. Cada dominio propio de bodega va en la clave de reCAPTCHA.

## 5. Super admin

1. En la consola de App Hosting (o `apphosting.yaml`), `INITIAL_ADMIN_EMAIL` con tu correo, sólo
   RUNTIME. En local va en `.env.local`.
2. Firebase Console → Authentication → Sign-in method: activar **Google** y **Correo/contraseña**.
   En Settings → Authorized domains, agregar el dominio de App Hosting.
3. Entrar con ese correo (Google, o correo/contraseña **ya verificado**). El primer login crea tu
   perfil y tu bodega, y `POST /api/account/bootstrap` te da el rol `admin` y aprueba tu bodega.
4. En `/admin` → Bodegas: las nuevas aparecen "En revisión". Aprobar, suspender (con motivo) o
   reactivar. Suspender no borra nada y corta el acceso en reglas y en `/api`.
5. `/admin` → Módulos: `requireWorkspaceApproval` apagado deja que las bodegas nuevas nazcan
   activas. Déjalo encendido mientras no se abra el alta al público.

## 6. Dominios propios

_(Pendiente: Fase 14.)_ Alta del dominio en App Hosting, `domains/{hostname}`, dominio autorizado
en Auth y en la clave de App Check.

## 7. Incidentes

_(Pendiente.)_ Dónde ver logs (Cloud Logging del backend), cómo suspender una bodega, cómo revertir
un release.
