# WRGram 1.0.0-beta40 — código 68

Preparada el 5 de diciembre de 2026. Retira el formulario de fecha de nacimiento y residencia en Android, Windows y web. La autenticación entra directamente en Telegram; los términos y la edad mínima que Telegram comunique al registrar una cuenta se conservan. Público declarado: 17 años o más.

## Validación

- Vitest: 359 archivos y 7.579 pruebas correctas; typecheck completo, build público y ensayo de Wrangler correctos.
- Android: 573 pruebas JUnit, lint release con 0 errores y 24 advertencias. Bundle y APK firmados, certificados coincidentes, bundletool, zipalign 16 KB y 20 bibliotecas nativas comprobadas.
- Android 16: 3 pruebas instrumentadas correctas. Comprueban retirada del recibo antiguo sin tocar sesiones, ausencia de persistencia de residencia/fecha y llegada al inicio de sesión real del shell sin formulario de edad. La primera ejecución falló únicamente por serializar un número como cadena en la aserción del test; se corrigió la aserción y pasaron las tres.
- Windows: publicación win-x64 correcta; sondas C# con 59 y 61 casos, sin fallos.
- No se validó con una cuenta real ni un teléfono físico en esta entrega.

## Artefactos

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/android/WRGram-1.0.0-beta40.aab` | 82997694 | `c1013eec1f4a8e2620f918e0213077aaeeaf97137d19b0101d7215686b2e0312` |
| `artifacts/android/WRGram-1.0.0-beta40.apk` | 182346796 | `0a4314620d9d457f5c27d348f85fb75c590aa1c92ec9cb1389ff4973751c418a` |
| `artifacts/desktop/win-x64/WRGram.Desktop.exe` | 74486986 | `6abdcca9bdc993d60bbb39e15de576ffec93910398b3cb8639103c94295ef06f` |

Certificado Android SHA-256: `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`. Los binarios y el mapping se conservan fuera de Git.

## Publicación

Pendiente registrar los resultados de Git, miniPC, Worker y Alpha después de completarlos. En Play Console se guardó el público objetivo 16–17 y mayores de 18, retirando 13–15: Play no ofrece una banda exclusiva de 17. El nuevo cuestionario IARC está pendiente de aceptar sus condiciones; la clasificación se obtiene de respuestas veraces y puede variar según la región.

### Código y despliegue completados

- Código `cfc79fa60b0237a98ba64b86df8fe61e8479a80c` subido a `origin/main` en GitHub; es el único remoto configurado.
- MiniPC: 48 archivos sincronizados y verificados con SHA-256; copia anterior en `C:\Users\ridro\wrgram-web\.deploy\beta40-cfc79fa\backup`. Gateway reiniciado, `/health` local 200; `.env` y sesiones preservadas.
- Worker `wrgram`: versión `71a94826-17cf-4acf-9627-68473b63a493` publicada. `/api/health`, `/app/` y `/android/privacy/` respondieron 200; la política pública contiene beta40 y público 17+.
- Windows: ejecutable local actualizado en `artifacts/desktop/win-x64/WRGram.Desktop.exe`; no se ha afirmado una distribución remota del instalador.
- Google Play: creada la entrega Alpha `54`, carga del AAB iniciada. Falta registrar la aceptación del paquete, los metadatos y el envío a revisión.

### Google Play: envío observado

Entrega `54`: Google aceptó `68 (1.0.0-beta40)` y el mapping. Se guardó el lanzamiento completo al 100 % en **Prueba cerrada - Alpha**. La única advertencia del AAB fue la recomendación de símbolos de depuración nativos.

Se guardó la descripción es-419 sustituyendo exclusivamente la autodeclaración de edad/país por público de 17 años o más y acceso directo a Telegram. Se conservaron los restantes textos de la ficha actual; no se usó como sustitución el borrador histórico de beta16. Las instrucciones existentes para revisores no contenían un paso de edad y no se modificaron.

Se enviaron los tres cambios (Alpha, descripción y público objetivo) y Play mostró **Cambios en la etapa de revisión** para código 68. Seguían ejecutándose las verificaciones rápidas automáticas, hasta 15 minutos restantes; Google indica que pasarán a revisión cuando estas terminen correctamente. No se confirmó aprobación ni distribución de beta40. Antes de crear beta40, beta39/código67 ya figuraba disponible para verificadores.

La actualización adicional del cuestionario IARC no se envió: solicita aceptar sus Condiciones de Uso y está pendiente de la confirmación del propietario. La audiencia de Play agrupa 16–17 y mayores de18; el texto público precisa 17+. No se ha afirmado que IARC haya asignado una nueva clasificación17+.

### IARC completado y enviado a revisión

El 5 de diciembre de 2026, tras la autorización expresa del propietario, se aceptaron las Condiciones de Uso de IARC y se completó el cuestionario como **app social o de comunicación**, subtipo **social**. WRGram permite canales y grupos numerosos y no es una app centrada en citas ni en desnudos. Se declararon contenido público que puede incluir desnudos y violencia gráfica, ubicación compartida por decisión del usuario, compras digitales y regalos con mejoras de atributos aleatorios; bloqueo, denuncias y moderación disponibles. No se declaró una limitación global de las interacciones exclusivamente a amigos invitados.

Las respuestas se contrastaron con las funciones nativas de bloqueo, denuncia, administración de grupos, ubicación, pagos Stars y regalos. Para contenido público se consultó la ayuda oficial de Google: https://support.google.com/googleplay/android-developer/answer/6160452?hl=en y los términos vigentes de Telegram: https://telegram.org/tos?setln=en. La prohibición de contenido ilegal o promoción de violencia no equivale a excluir toda desnudez o representación de violencia del contenido público.

Clasificación calculada y guardada:

| Autoridad / región | Resultado |
| --- | --- |
| ESRB | Para mayores de 17 años |
| PEGI | PEGI 18 |
| ClassInd, Brasil | 18 años |
| USK, Alemania | 18 años |
| IARC Generic, resto del mundo | 18 años |
| Google Play, Rusia | 18 años |
| Google Play, Corea del Sur | 19 años |

Se guardó el cuestionario y se envió el cambio a revisión. Play exigió reiniciar la revisión en curso para añadirlo; se confirmó el reinicio. La consola mostró **Se envió 1 cambio a revisión** y **Cambios en la etapa de revisión**, incluyendo el nuevo cuestionario, Alpha beta40/código68, descripción es-419 y público objetivo. No quedaron cambios IARC pendientes de envío. Al terminar seguían las verificaciones rápidas automáticas, hasta15minutos; no se confirmó aprobación ni distribución.

Esto resuelve la aceptación y el cuestionario pendientes indicados arriba. La edad final varía por región y no es17+ universal. No requirió cambiar binarios ni desplegar nuevamente la web.
