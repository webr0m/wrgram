# Identidad y comandos integrados en el compositor

Fecha: 2026-12-05. Incorporado en la preparación de beta39 junto al ajuste de calidad de miniaturas. Los artefactos de beta38 no incluyen esta modificación.

## Interfaz

- El antiguo botón «Tú» situado sobre el editor pasa a ser una miniatura circular con flecha dentro de la barra de escritura. Abre el selector de cuenta y canales disponibles para ese chat.
- El selector muestra las fotos pequeñas de las identidades. Conserva las iniciales cuando no hay foto, la identidad actual, los requisitos Premium y los estados de guardado/error.
- «Comandos» pasa a ser un icono dentro del editor. Su panel se despliega encima, admite navegación con teclado y se cierra con Atrás/Escape. Seleccionar un comando prepara el borrador, sin enviarlo.
- El acceso a la Mini App del bot también queda dentro del compositor. Se conserva el consentimiento y la apertura nativa existentes.
- Se descartan respuestas tardías del selector cuando cambia el chat o la cuenta. Abrir identidades, emojis u opciones cierra el panel de comandos.

## Coste de las miniaturas

Android utiliza las fotos pequeñas del caché de TDLib. La API web añade las fotos a las lecturas de usuario/canal que ya resolvían sus nombres, registrándolas en el servicio de imágenes existente. No se añade sondeo ni consultas de historial.

## Validación

- Typecheck de todos los paquetes y compilación de mobile-ui: correctos.
- Vitest: 359 archivos, 7.597 pruebas correctas. Incluye el contrato de fotos pequeñas, ausencia de consultas adicionales, aislamiento de la foto personal y controles accesibles.
- JUnit Android: 573 pruebas correctas. Lint debug: 0 errores y 22 advertencias.
- Android 16/WebView: prueba instrumentada de los componentes React reales a 320 y 390 dp y zoom de texto del 100 % y 200 %. Comprueba controles dentro de la barra, editor utilizable, miniatura, apertura/cierre de comandos y preparación del borrador; una lectura de comandos y ninguna escritura.
- La prueba instrumentada usa datos sintéticos y un puerto local sin conexión a Telegram. No valida cambios de identidad con una cuenta real ni un teléfono físico.
- La generación de fixtures se limita a androidTest. Se corrigieron sus dependencias de Gradle y la coherencia entre los runtimes JSX/React de producción.

## Referencias oficiales

- [Telegram: publicar con la identidad de un canal desde la foto junto al editor](https://telegram.org/blog/protected-content-delete-by-date-and-more).
- [Telegram: botón del menú de bots junto a la caja de texto](https://core.telegram.org/api/bots/menu).
