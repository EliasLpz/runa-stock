# FIX 2026-12-02 · Runa Stock nunca ofrece instalar la app

## Reporte

> Al entrar a Runa Stock no me salió el aviso para instalar la PWA; la instalé desde el menú de
> Chrome o Safari porque sé dónde está, pero los demás no lo sabrán y para ellos es una página más.
> En Runa Forge y Runa Ledger sí sale. — Elias

## Análisis

La app **sí es instalable** desde 1.0: `src/app/manifest.ts` (en el dominio propio, el manifiesto de
la bodega por `src/proxy.ts`, 1.2.0), `public/sw.js` con `fetch` y `PwaRegister` que lo registra en
producción. Lo que faltaba es **ofrecerla**:

- **Chrome/Edge/Samsung en Android y escritorio**: el navegador dispara `beforeinstallprompt` pero
  nadie lo escuchaba. Chrome ya casi no enseña su barrita propia (y en escritorio sólo pone un
  ícono discreto en la barra de direcciones), así que la invitación tiene que venir de la app. Runa
  Forge tiene `features/pwa-install/PwaInstallPrompt`; aquí nunca se copió.
- **Safari en iPhone/iPad**: no existe ese evento ni ningún aviso nativo. La única forma es
  Compartir → Agregar a inicio, y hay que explicarla. (El de Runa Forge tampoco lo hace.)

## Corrección

- [x] `features/pwa-install`: `listenForInstallPrompt` guarda `beforeinstallprompt` desde la primera
      carga (se llama en `PwaRegister`, layout raíz): Chrome lo dispara una vez por carga y casi
      siempre en `/login`, antes de entrar al panel.
- [x] `PwaInstallPrompt` en el armazón del panel (`AppLayout`), no en la tienda (la app abre en
      `/login`). Tarjeta flotante a los 7 s (después de la invitación a avisos push), arriba de la
      barra inferior y del botón de venta rápida, respetando el área segura de iOS.
  - Chrome y compañía: **Instalar** abre el diálogo nativo.
  - iPhone/iPad (también el iPad que se presenta como Mac): pasos de Compartir → Agregar a inicio
    (en iOS 26 Compartir está dentro de ···). Nada dentro de Instagram, Facebook, TikTok, etc.,
    donde no se puede.
  - Nombre e ícono salen del manifiesto que enlaza la página: en el dominio de una bodega con app
    propia dice "Instala {su app}" con su ícono.
  - **Ahora no** o ✕: no vuelve en 14 días en ese dispositivo. **Instalar** aceptado, el evento
    `appinstalled` o **Ya la tengo** (iOS, porque Safari no avisa al instalar): no vuelve.
  - Ya instalada (`display-mode: standalone` o `navigator.standalone`): nunca sale.
- [x] Pruebas: `model/install.test.ts` (plataforma y descarte). Revisado en Chromium con iPhone
      emulado y en escritorio con `beforeinstallprompt` simulado.

## Pendiente

- Prueba real en Android (Chrome) e iPhone (Safari), en la lista de `docs/PRUEBAS-MANUALES.md`.
