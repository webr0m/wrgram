# Menús concisos de WRGram

Cambios de interfaz preparados después de beta47, sin publicación ni modificación del AAB ya enviado a revisión.

- **Ajustes:** se conservan controles, valores, estados, errores y confirmaciones. Las explicaciones de cuentas, bloqueo, privacidad, apariencia, agenda, notificaciones, Business, Stars, Premium, descargas y caché se reúnen en `apps/web/public/android/privacy/index.html#ajustes`.
- **Mini Apps:** el diálogo deja título, abrir chat, abrir con mi cuenta, cerrar y acceso a `#mini-apps`. No se suprimen confirmaciones nativas de permisos, compartir datos, publicar o pagar.
- **WRIA:** los nombres visibles no identifican proveedores; la política sí los declara. El conjunto gratuito permanece restringido y separado de Groq, sin inferencia, modelos de pago ni respaldo automático. Véase `docs/ai.md`.
- Los enlaces a la política aparecen también en el índice de Ajustes, en sus categorías y en las pantallas nativas de privacidad. Los avisos extensos se retiraron del renderizado, no se ocultaron con CSS.
- Las pruebas de interfaz comprueban acciones, errores y enlaces; las de API comprueban que el conjunto restringido no transmite consultas al motor principal.

La política modificada es una fuente local pendiente de despliegue. No sustituye retroactivamente el documento que acompañó a beta47.

## Validación local

- Typecheck de los once proyectos TypeScript correcto.
- Vitest: **5.901 pruebas correctas**, informe `artifacts/wria-settings-vitest.json`.
- Android: compilación debug y **593 pruebas correctas / 74 suites**, con `:app:testDebugUnitTest -x :app:syncMobileUiAssets`; no se regeneraron assets empaquetados ni el bundle de release.
- Build de la interfaz en `artifacts/wria-settings-ui`, validado con los controles de build público y UI Android: 34 archivos, sin fixtures ni credenciales locales conocidas. Avisos de tamaño de chunks y de importación dinámica preexistentes.
- Revisión en navegador local de diseño: índice de Ajustes, Privacidad y seguridad y Acceso; controles y enlace de política visibles, sin los párrafos retirados. No se hicieron cambios de una cuenta real.
- `git diff --check` correcto. El AAB beta47 conserva SHA-256 `99b7ffe8479232cdee1038caac6760ec6fd4bd6059e3abf2def0a0728b950d35`.
