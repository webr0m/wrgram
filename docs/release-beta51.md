# WRGram beta51 · animaciones y selector de WR IA

Versión `1.0.0-beta51`, código Android **79**, paquete `cc.webrom.wrgram`.
PWA, Worker, API Node y contenedor Windows se versionan conjuntamente.

## Cambios

- Emojis TGS repetidos comparten descarga y reproductor canvas.
- Presupuesto global de ocho animaciones entre TGS, GIF/WebP y vídeo en bucle;
  pausa fuera de pantalla y conservación de fotogramas.
- Selector WR IA con iconos, capacidades y límites, también en Windows.
- Principal y conjunto gratuito comprobados disponibles; Qoder y configuración
  privada se conservan. Consentimiento renovado al cambiar de agente.

[Detalles, mediciones y límites](animated-media-and-wria-2026-12-13.md).

## Estado

- PR #26 integrado después de pasar
  [Validation 49115458548](https://github.com/webr0m/wrgram/actions/runs/49115458548).
- Versionado beta51 en preparación; despliegue y firma pendientes de validar.
- Google Play permanece en **beta50/código78**, Prueba cerrada - Alpha.
  No se afirma que beta51 esté en Play ni se modifica Producción.
- Se conservan artefactos beta50 y anteriores, claves, configuración y sesiones.

## Validación previa del cambio

6.018 Vitest, 11 typechecks, builds web/PWA, 605 JVM, tres pruebas instrumentadas
en Android; Windows/WebView2: 13 comprobaciones, política 43 y puente 11.
La validación de la versión final se registra al completar el despliegue.
