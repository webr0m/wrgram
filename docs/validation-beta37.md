# WRGram 1.0.0-beta37 (código 65)

Validación del 1 de diciembre de 2026 sobre una copia aislada del código de esta entrega.

## Cambios

- La navegación Android tiene Chats, Llamadas, Apps, WR IA y Ajustes.
- El perfil personal y los ajustes generales permanecen separados.
- Llamadas permite buscar contactos de Telegram e iniciar una llamada de voz, o volver a llamar desde una fila privada del historial. No abre la conversación ni descarga sus mensajes. Las filas de llamadas de grupo no ofrecen una llamada privada.
- El puente resuelve el usuario o chat solicitado y utiliza el motor y la actividad de voz existentes, con sus permisos de micrófono y controles de audio. Rechaza la cuenta propia, usuarios que no sean personas y una segunda llamada a otro interlocutor.
- WR IA utiliza Groq a través del Worker. La clave se guarda como secreto del servidor y no se añade al APK. Se conserva el consentimiento explícito y solo se envían las instrucciones y el historial acotado del asistente.
- Se corrigieron el contexto de `fetch` en el runtime del Worker y la consulta de disponibilidad de modelos con una barra en su nombre. La política pública describe la IA habilitada y el tratamiento de datos del proveedor.

## Comprobaciones

- Vitest: **7.412 pruebas en 347 archivos**, todas correctas.
- Android JUnit: **564 pruebas**, sin fallos ni errores.
- Lint release: **0 errores, 9 avisos**.
- TypeScript de mobile-ui, web, ai-providers y edge correcto; builds de la interfaz y controles de assets públicos correctos.
- Producción: `/api/v1/assistant/status` devolvió HTTP 200, proveedor `groq`, modelo `openai/gpt-oss-20b` y estado `ready`. Una consulta sintética al endpoint público de conversación devolvió HTTP 200 y «WR IA lista.», sin adjuntar datos de Telegram.

La validación de llamadas comprueba el flujo y las restricciones mediante pruebas y compilación nativa. No se realizó una llamada real a otra persona durante esta entrega.

El AAB y el APK están firmados con el mismo certificado de subida que beta36. Se validaron el manifiesto (código 65), el bundle, la firma, la alineación del APK a 16 KB y las 20 bibliotecas nativas despojadas de cada paquete.

Los paquetes firmados y sus sumas se guardan localmente en `artifacts/android/`. SHA-256 del AAB: `290d91b118391e0570ccbc6732dae2ca51ac9fd4d1e70a1c00a3501a5044b40c`; APK: `3fadc1db891c5c4c684a56518cc70cfd3ac81bd0734b9aceb8baf53011b5b40d`. El envío a revisión y la disponibilidad en Google Play son estados externos separados de estas comprobaciones.
