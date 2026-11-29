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

Una bodega puede servirse en su propio dominio (`cdr.com.mx`): `/` es su tienda, `/p/{punto}` la
de un punto y `/login` su login con marca, que sólo deja entrar a su gente. El ruteo lo hace
`src/proxy.ts` leyendo `domains/{hostname}` (caché de un minuto por instancia). No es frontera de
seguridad: las reglas siguen mandando. El panel sigue en `/{slug}/…` dentro del mismo dominio.

**Alta (en este orden):**

1. `/admin` → Dominios → "Dar de alta": dominio y bodega. Nace **Configurando** (el ruteo lo ignora).
2. **App Hosting**: consola → App Hosting → backend → Settings → "Add custom domain". Poner en el DNS
   del cliente los registros que pida el asistente (A, CNAME `_acme-challenge…`, TXT opcional) y
   quitar A/AAAA/CNAME que apunten a otro proveedor. La propagación puede tardar hasta 24 h y el
   certificado unas horas más. No borrar nunca el CNAME `_acme-challenge`: renueva el certificado.
   Si se queda en "Pending", revisar registros CAA (deben permitir `letsencrypt.org` y `pki.goog`).
   Si el cliente quiere `www`, darlo de alta también (el ruteo cae de `www.x` a `x` solo).
3. **Auth**: consola → Authentication → Settings → Authorized domains → agregar el dominio (sin
   esto Google y el correo fallan con `auth/unauthorized-domain`).
4. **App Check**: Google Cloud → reCAPTCHA → la clave de `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` → agregar el
   dominio a su lista (sin esto, con enforce, toda lectura falla en ese dominio).
5. Marcar las tres casillas en `/admin` y "Encender". En un minuto el dominio sirve la bodega.

**Verificar:** abrir `https://dominio/` (tienda), `https://dominio/login` (login con marca), entrar
con una cuenta de la bodega (llega a `/{slug}/inicio`) y con una ajena (la saca con "Esta cuenta
no pertenece a …").

**Revertir:** "Apagar" en `/admin` (el dominio deja de rutear en un minuto; la bodega sigue en
`runastock.app/{slug}`). Para soltarlo del todo, quitarlo después en App Hosting, Auth y reCAPTCHA.

**[VERIFICAR, titular]** La documentación de App Hosting (nov-2026) no dice cuántos dominios admite
un backend ni si acepta comodines (`*.cdr.com`); sus ejemplos son sólo dominios y subdominios
concretos. Confirmarlo en la consola antes de prometer subdominios por punto.

## 7. Incidentes

_(Pendiente.)_ Dónde ver logs (Cloud Logging del backend), cómo suspender una bodega, cómo revertir
un release.
