# Auditoría de integración TDLib · 9 de diciembre de 2026

Base revisada: `0a4d27f` (PR #8 y actualizaciones de dependencias previas).
Se compararon las declaraciones oficiales de `td_api.tl` entre
`4c6377aa7386c39217878a9a56d581922ad37ca4` y
`13dc0eb1222c037858df722cb0141ec436bb23b2` para los tipos usados por Android.
Compilar no bastaba: había regresiones funcionales aunque la CI anterior pasara.

## Fallos reproducidos y corregidos

- **Fecha de regalos recibidos:** `ReceivedGift.mintDate` sí existe. Sustituir
  el antiguo `exportDate` por cero perdía datos. Android conserva ahora
  `mintDate` bajo la clave contractual `exportDate`; Node acepta `mint_date`
  y, para su integración TDLib anterior, también `export_date`. Un cero nuevo
  no se sustituye por una fecha antigua.
- **Citas expandibles:** la adaptación a texto plano eliminaba formato,
  enlaces, bloques y medios. Se conserva el árbol de bloques en el DTO
  Android/Node y se renderizan sus hijos en la interfaz compartida, también
  en las citas normales. Node sigue aceptando el formato anterior con `text`.
- **Anidamiento:** las proyecciones de bloques paran tras profundidad ocho
  y anuncian `full=false` al omitir contenido. El resumen Android también
  limita las portadas recursivas; no puede desbordar la pila por ese camino.
- **Estados on-chain:** una oferta cancelada no es una oferta rechazada;
  `Settled` indica transferencia en curso, no transferencia terminada.
  Los estados desconocidos no se anuncian como pendientes.
- **Herramienta nativa Windows:** `llvm-strip.exe` importa
  `libwinpthread-1.dll`. El preparador no la instalaba y dependía del PATH
  de otro NDK/Git. Ahora descarga y verifica ambas entradas del mismo NDK,
  incluso al reutilizar una caché. Hash de la DLL:
  `c9019ab753c2faa5e5da94e3fd4395f1d3d0e7d2509f5ed2d96cccff7f8b9357`.
  No cambia el NDK ni el runtime Android ni los hashes de las bibliotecas
  empaquetadas.

## Evidencia local

- Antes de corregir: ocho fallos en las pruebas funcionales web, tres
  pruebas JVM fallidas y cuatro fallos del preparador de la herramienta.
- Después: **6.001 Vitest / 315 archivos**, **605 JVM / 77 suites**, sin
  fallos; 11 typechecks; builds web/PWA; pruebas, lintDebug y assembleDebug.
- **24 pruebas nuevas:** 16 Vitest funcionales, cuatro del preparador NDK
  y cuatro JVM. Verifican también IDs sin redondeo, widgets sin proyección
  de HTML/consultas y compatibilidad con el esquema Node anterior.
- `pnpm audit`: sin vulnerabilidades conocidas.
- `prepare-tdlib.mjs`: Java, cuatro ABI, runtime y hashes verificados.
- Prueba real de la herramienta extraída en un directorio temporal limpio,
  con PATH limitado a System32: arranque y strip correctos; SHA-256 del
  resultado igual al lock. DLL coincidente con la del NDK local.
- Se actualizaron mediciones **actuales** de las auditorías de fuente,
  conservando intactos los registros históricos y sus hashes publicados.

## Límites

No es una auditoría exhaustiva de Telegram ni de cada dependencia upstream.
No se probó una sesión real con esta TDLib ni llamadas entre dispositivos.
Los widgets siguen mostrando caption y aviso, sin ejecutar HTML o queries.
La compilación usa los binarios de TGX-Android fijados, no una distribución
oficial de TDLib. Publicación y nuevas versiones se registran por separado.
