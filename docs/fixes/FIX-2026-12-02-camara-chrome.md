# FIX 2026-12-02 · El escaneo con cámara no lee en Chrome (en Safari sí)

## Reporte

> Charly probó el escaneo con cámara: en Chrome no funciona, en Safari sí. — Elias

Sin dato aún del equipo (Android, iPhone o computadora) ni de qué ve exactamente (error, cámara
negra o cámara que no lee).

## Análisis

`CameraScanner` tenía dos caminos:

- **Con `BarcodeDetector`** (Chrome en Android, Chrome en Mac, y Chrome en Windows/Linux donde la
  clase existe aunque no lea nada): sólo el detector nativo, sin respaldo. Si el detector falla
  (en Android depende del módulo de Google Play Services) o no soporta los formatos, los errores se
  tragaban cuadro por cuadro: la cámara se veía pero nunca leía.
- **Sin `BarcodeDetector`** (Safari, Chrome en iPhone): zxing. Es el camino que sí funciona.

Además, en los dos se pedía `facingMode: "environment"` a la resolución por omisión (640×480). En
teléfonos Android con varias cámaras traseras Chrome puede tomar la gran angular, que no enfoca de
cerca, y a 640×480 las barras finas de un EAN no se distinguen.

## Corrección

- [x] `model/camera.ts` › `openBackCamera`: trasera a 1280×720 (ideal), cambia a la principal de
      Android (`camera2 0, facing back`) si el navegador tomó otra y pide enfoque continuo donde
      existe. Si la resolución no se acepta, abre lo que haya.
- [x] El detector nativo sólo se usa si `getSupportedFormats()` incluye nuestros formatos; tras 3
      errores seguidos se deja. **zxing lee siempre** como respaldo (cada segundo cuadro mientras
      el nativo esté sano y en cada cuadro si no hay nativo), así un detector que no lee en
      silencio ya no deja la cámara inútil.
- [x] `cameraErrorMessage`: mensaje claro por causa (sin permiso → dónde darlo; cámara ocupada;
      sin cámara; navegador sin cámara, p. ej. dentro de WhatsApp → abrir en Chrome o Safari; otro
      → probar con Safari o Chrome actualizado). El aviso dura 10 s y regresa a la pistola.
- [x] Pruebas: `camera.test.ts` (elección de cámara y mensajes). Probado en Chromium con cámara
      falsa mostrando un EAN-13: lee sin detector nativo, con uno que siempre falla, con uno que
      nunca encuentra nada y con uno sin formatos.

## Pendiente

- [ ] Que Charly lo pruebe en su teléfono con Chrome (ver `PRUEBAS-MANUALES.md`).
