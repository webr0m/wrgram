# WRGram 1.0.0-beta39 — código 67

Entrega preparada el 5 de diciembre de 2026. Código: `702ca3c892c7804409876bc40b66d47dd7eb0120`. Incluye [menús integrados en el compositor](validation-composer-menus.md) y [calidad de miniaturas](validation-thumbnails.md).

## Estado de publicación

- GitHub: commit de código subido a `origin/main`, `webr0m/wrgram`.
- Worker `wrgram`: versión `ee09af0c-1011-4ffa-9f00-77d3abeba9f6`, publicada en `wrgram.webrom.cc`. `/api/health`, `/app/` y `/android/privacy/` devolvieron HTTP 200. La política pública identifica beta39/código 67.
- MiniPC: 68 archivos del commit sincronizados con hashes comprobados y respaldo en `C:\Users\ridro\wrgram-web\.deploy\beta39-702ca3c\backup`. Se reinició el gateway porque cambian la serialización de fotos y las identidades web; `/health` local devolvió 200. No se modificaron `.env`, credenciales ni archivos de sesión. El primer intento del script encontró un proceso en salida con `CommandLine` nulo; se restauró el gateway, se corrigió la guarda y el segundo intento completó la actualización.
- Google Play: AAB aceptado como `67 (1.0.0-beta39)` en **Prueba cerrada - Alpha**, entrega `53`, el 5 de diciembre de 2026. Se cargaron las notas `es-419` y el lanzamiento completo quedó enviado: Play Console muestra **Cambios en la etapa de revisión** para beta39. Al terminar esta observación seguían en curso las verificaciones rápidas automáticas; Google indica que los cambios pasarán a revisión cuando finalicen correctamente. No se ha confirmado la aprobación ni la disponibilidad para verificadores. La entrega anterior, beta38/código 66, figuraba disponible para verificadores antes de crear beta39.

## Artefactos firmados

Conservados en `artifacts/android/`, fuera de Git. El mapeo está en `mapping-1.0.0-beta39.txt`.

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `WRGram-1.0.0-beta39.aab` | 83.011.227 | `e967070df63ddd6f76dea652e16d062729bde738869a5a0c3532afb296df56f8` |
| `WRGram-1.0.0-beta39.apk` | 182.350.020 | `cc830455e9a32775209c90129169ee3b6f309c7fd336c76715e6389b9f14b02b` |

Certificado SHA-256: `f6165d203d50c88a3c6bcd0e41fa1aa463a4b75b209d4727b1dde75d63ca8332`, idéntico al de beta38. Pasaron `bundletool validate`, verificación criptográfica de los payloads, firma del APK, alineación de 16 KB y comprobación de las veinte bibliotecas nativas de ambos paquetes.

## Validación

- Vitest: 359 archivos, 7.598 pruebas correctas.
- Typecheck de todos los paquetes, build público y ensayo de Wrangler correctos.
- Android JUnit: 573 pruebas correctas. Lint release: 0 errores y 22 advertencias.
- Tres pruebas instrumentadas correctas en Android 16: calidad/decodificación de imágenes con caché, metadatos de avatares sin descargas y menú del compositor a 320/390 dp y texto al 100/200 %.
- Pruebas instrumentadas con datos sintéticos. No se probó esta entrega con una cuenta real ni en un teléfono físico.
