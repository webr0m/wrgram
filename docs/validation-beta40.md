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
