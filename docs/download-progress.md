# Progreso de descargas manuales

La interfaz compartida de Android, PWA y Windows/WebView2 muestra un anillo y una
barra con progreso real en las tarjetas de archivos pendientes de descarga.
Documentos, audio, vídeo, imágenes y stickers conservan sus rutas de carga,
reproducción, vista previa y reintento.

## Configuración

- Modos: porcentaje, tamaño descargado, o ambos (predeterminado).
- Android/PWA: Ajustes → Datos y almacenamiento → Progreso de descarga.
- Rama de escritorio: Ajustes y apariencia → Apariencia → Indicador de descarga.
- La elección se guarda en IndexedDB, por dispositivo. También se aplica a la
  cola de descargas y no modifica las reglas de descarga automática.

## Datos y estados

- `mediaProgress` contiene únicamente `{id, downloaded, total}` de archivos
  autorizados en curso. No contiene rutas locales ni objetos crudos de TDLib.
- Android lee `local.downloadedSize` de TDLib en sus snapshots existentes.
- El gateway registra las actualizaciones `updateFile` y agrupa los eventos de
  estado con su ventana existente de 250 ms. El registro está acotado.
- En PWA/Windows estos bytes corresponden a la descarga de Telegram al gateway,
  que prepara el archivo antes de servirlo. No son una medición adicional del
  diálogo «Guardar» ni de las transferencias administradas por el navegador/SO.
- Un total desconocido produce un indicador indeterminado y conserva el contador
  de bytes. No se estima progreso a partir del tiempo transcurrido.
- Al recibir todos los bytes sin disponibilidad confirmada se muestra
  «Preparando archivo…», no un falso 100 % terminado.
- El indicador desaparece cuando el archivo está listo o falla; el fallo permite
  reintentar incluso si queda una marca de carga antigua.
- La cola conserva su sondeo existente, condicionado a actividad y visibilidad.

## Validación local

- Vitest: 5869 pruebas en 298 archivos; se mantienen las 83 exclusiones
  históricas inventariadas, sin añadir exclusiones.
- Android: 581 pruebas en 72 suites.
- Typecheck del monorepo y build web con controles de publicación: correctos.
- Inspección visual del componente en navegador con datos sintéticos:
  actualización de bytes, total desconocido y selección persistente del formato.

La publicación de beta43 se registra en [release-beta43.md](release-beta43.md).
No sustituye una comprobación de descarga real en dispositivos físicos.
