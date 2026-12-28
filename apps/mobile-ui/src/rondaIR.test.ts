import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

/**
 * La PWA empaquetable para el Microsoft Store, congelada sobre el árbol.
 *
 * El análisis de PWABuilder sobre `https://wrgram.webrom.cc/app/` del 25 de diciembre midió **54** chequeos:
 * **21** Pasados, **20** Fallados y **13** Saltados (estos últimos porque el campo padre no existe). Once de los
 * veinte fallados son funciones que la aplicación no implementa —`shortcuts`, `file_handlers`, `protocol_handlers`,
 * `widgets`, `edge_side_panel`, `window_controls_overlay`, `tabbed_display`, `note_taking`, `iarc_rating_id`, `launch_handler`,
 * `scope_extensions`— y declararlas sería mentirle a la tienda: un manifiesto no hace que exista el manejador, la
 * tarjeta adaptativa ni el certificado de edad. Este archivo fija las dos mitades de la decisión: los ocho campos
 * que sí corresponden a algo real del cliente, y la ausencia expresa de los once que no, para que una ronda futura no los
 * añada de relleno sin escribir antes el código que los respalde.
 *
 * Desplegado el manifiesto, el re-análisis `analysis:wrgram.webrom.cc:899917` sube de 21/20/13 a 34 Pasados,
 * 12 Fallados y 8 Saltados, y los doce que siguen caídos son exactamente los once no implementados más
 * `HasServiceWorker`. La última prueba fija que esa medición quede escrita en la ficha: sin ella, la
 * documentación volvería a afirmar que el manifiesto no está servido.
 *
 * Las dos capturas no son maqueta: se dibujaron en el navegador contra la PWA desplegada, con el formulario de
 * número de teléfono en pantalla. Se eligió esa pantalla y no la del QR porque el QR codifica un token de acceso
 * vivo del gateway, y una captura de tienda es un archivo público. Los tamaños declarados se comprueban contra el
 * IHDR del PNG, que es exactamente lo que miden `ScreenshotSizesAreValid` y `ScreenshotTypesAreValid`.
 *
 * La sexta prueba hace lo mismo con la segunda mitad de la ronda, la que toca la cuenta del titular: la reserva de
 * Partner Center y el `.msixbundle` generado. Los binarios viven en `artifacts/` y no se versionan, así que lo
 * congelado es el registro —la identidad asignada y el cuerpo exacto de la llamada a la API de empaquetado—, que
 * es lo que permite repetir la generación sin volver a abrir la consola.
 *
 * La séptima prueba congela la tercera escritura del titular, la del 25 de diciembre por la tarde: el paquete ya
 * dentro del envío `1152921505702838870`, con su estado `Validated`, el aviso de la capacidad restringida
 * `runFullTrust` y la ficha en español con las dos capturas de la IR. Sirve para dos cosas: que nadie borre del
 * registro que la subida ocurrió, y que nadie escriba que ya fue enviada a certificación, porque no lo fue.
 *
 * La octava congela la cuarta escritura, la de la misma noche: la aprobación de `runFullTrust` **pedida** —que en
 * Partner Center no es un ticket de soporte sino un `textarea` obligatorio de 500 caracteres dentro de
 * *Submission options*— y los cuatro pasos que faltaban cerrados. La prueba mide los dos textos tal como se
 * escribieron (**480** y **1.659** caracteres, guardados literales en la ficha), comprueba que no contienen
 * credenciales, y verifica contra el árbol las dos frases que sostienen las respuestas del cuestionario de edad:
 * `desktopScope.ts` con los bloqueos, los reportes y los pagos con Stars, y `ads.ts:8` con el host de anuncios
 * limitado a Android. Su frase de cierre es acotada a esa ronda: *Submit for certification* no se pulsó **al
 * cerrar la IU**, que es distinto de no haberse pulsado nunca.
 *
 * La novena congela la quinta escritura, la del 26 de diciembre: el envío saliendo a certificación, y el cierre
 * del Windows App Certification Kit con lo que midió la máquina en vez de con lo que dice la guía. Fija las cuatro
 * barreras (kit ausente, bootstrapper verificado que responde `Acceso denegado`, sin licencia de desarrollador y
 * `Add-AppxPackage` rechazando un lote sin firmar), la verificación de integridad del `AppxBlockMap` con la cuenta
 * que cierra contra el zip, las huellas del `.classic.appxbundle` y de su lanzador x86 sin firmar —la prueba de por
 * qué ese paquete no sube—, y el estado «In certification» con la espera manual intacta.
 */
const manifiesto = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));

/** Un PNG del árbol, nombrado desde `public/`: firma, dimensiones reales del IHDR y tamaño en bytes. */
function png(ruta: string) {
  const absoluta = new URL(`../public/${ruta}`, import.meta.url);
  if (!existsSync(absoluta)) return null;
  const bytes = readFileSync(absoluta);
  return {
    esPng: bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    profundidad: bytes.readUInt8(24),
    ancho: bytes.readUInt32BE(16),
    alto: bytes.readUInt32BE(20),
    bytes: bytes.length,
  };
}

describe('ronda IR · la manifest de la PWA para el Microsoft Store', () => {
  it('lo que ya pasaba el análisis sigue intacto', () => {
    expect(manifiesto.name).toBe('WRGram');
    expect(manifiesto.short_name).toBe('WRGram');
    expect(manifiesto.id).toBe('/app/');
    expect(manifiesto.start_url).toBe('./');
    expect(manifiesto.scope).toBe('./');
    expect(manifiesto.display).toBe('standalone');
    expect(manifiesto.theme_color).toBe('#101113');
    expect(manifiesto.background_color).toBe('#101113');
    expect(manifiesto.share_target.action).toBe('share-target');
    expect(manifiesto.icons).toHaveLength(3);
    expect(manifiesto.icons[0]).toEqual({ src: './brand/wrgram-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' });
    for (const icono of manifiesto.icons.slice(1)) {
      const archivo = png(icono.src.replace('./', ''));
      expect(archivo, icono.src).not.toBeNull();
      expect(archivo!.esPng).toBe(true);
      expect(`${archivo!.ancho}x${archivo!.alto}`).toBe(icono.sizes);
      expect(archivo!.ancho).toBe(archivo!.alto);
    }
  });

  it('las dos capturas existen, son PNG reales y miden lo que declaran', () => {
    expect(manifiesto.screenshots).toHaveLength(2);
    for (const captura of manifiesto.screenshots) {
      expect(captura.type).toBe('image/png');
      expect(typeof captura.label).toBe('string');
      expect(captura.label.length).toBeGreaterThan(8);
      const archivo = png(captura.src.replace('./', ''));
      expect(archivo, `${captura.src} no está en el árbol`).not.toBeNull();
      expect(archivo!.esPng, `${captura.src} no es un PNG`).toBe(true);
      expect(archivo!.profundidad, `${captura.src} no es de 8 bits`).toBe(8);
      expect(`${archivo!.ancho}x${archivo!.alto}`, `${captura.src} no mide ${captura.sizes}`).toBe(captura.sizes);
      expect(captura.src.startsWith('./brand/screenshots/'), `${captura.src} no está bajo la carpeta de marca`).toBe(true);
    }
    const factores = manifiesto.screenshots.map((c: { form_factor: string }) => c.form_factor).sort();
    expect(factores, 'el Store pide una ancha y una estrecha').toEqual(['narrow', 'wide']);
    const lado = (c: { form_factor: string; sizes: string }) => c.sizes.split('x').map(Number);
    const ancha = manifiesto.screenshots.find((c: { form_factor: string }) => c.form_factor === 'wide');
    const estrecha = manifiesto.screenshots.find((c: { form_factor: string }) => c.form_factor === 'narrow');
    expect(lado(ancha)[0]).toBeGreaterThan(lado(ancha)[1]);
    expect(lado(estrecha)[1]).toBeGreaterThan(lado(estrecha)[0]);
    // El Store pide capturas de escritorio de 1366×768 o más grandes; el lado corto de las dos lo cumple.
    for (const captura of manifiesto.screenshots) {
      const [w, h] = lado(captura);
      expect(Math.min(w, h), `${captura.src} no llega al lado corto 768 que exige la ficha`).toBeGreaterThanOrEqual(768);
      expect(Math.max(w, h)).toBeGreaterThanOrEqual(1366);
    }
  });

  it('los nueve campos nuevos dicen cosas que el cliente sí cumple', () => {
    expect(manifiesto.lang).toBe('es');
    expect(manifiesto.dir).toBe('ltr');
    expect(manifiesto.orientation).toBe('any');
    expect(Array.isArray(manifiesto.categories)).toBe(true);
    expect(manifiesto.categories.length).toBeGreaterThan(0);
    expect(manifiesto.categories.every((c: string) => typeof c === 'string' && c === c.toLowerCase())).toBe(true);
    expect(manifiesto.display_override[0]).toBe(manifiesto.display);
    const modos = ['fullscreen', 'standalone', 'minimal-ui', 'browser', 'window-controls-overlay', 'tabbed'];
    expect(manifiesto.display_override.every((m: string) => modos.includes(m))).toBe(true);
    // `window-controls-overlay` queda fuera de la lista porque la interfaz no dibuja su barra de título.
    expect(manifiesto.display_override).not.toContain('window-controls-overlay');
    expect(manifiesto.prefer_related_applications).toBe(false);
    expect(manifiesto.related_applications).toHaveLength(1);
    const relacionada = manifiesto.related_applications[0];
    expect(relacionada.platform).toBe('play');
    expect(relacionada.id).toBe('cc.webrom.wrgram');
    expect(relacionada.url).toBe('https://play.google.com/store/apps/details?id=cc.webrom.wrgram');
    // El identificador empaquetado de Android es el mismo que firma Gradle: si algún día se separan, esto revienta.
    expect(readFileSync(new URL('../../mobile/android/app/build.gradle', import.meta.url), 'utf8'))
      .toContain("applicationId 'cc.webrom.wrgram'");
  });

  it('lo que no se implementa no se declara, y queda escrito', () => {
    for (const clave of ['shortcuts', 'file_handlers', 'protocol_handlers', 'widgets', 'edge_side_panel',
      'window_controls_overlay', 'tabbed_display', 'note_taking', 'iarc_rating_id', 'launch_handler', 'scope_extensions']) {
      expect(manifiesto[clave], `la manifest declara ${clave} sin que el código lo soporte`).toBeUndefined();
    }
  });

  it('la ficha guarda el re-análisis posterior al despliegue, con sus números', () => {
    const ficha = readFileSync(new URL('../../../docs/microsoft-store.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(ficha).toContain('analysis:wrgram.webrom.cc:735652');
    expect(ficha).toContain('analysis:wrgram.webrom.cc:899917');
    expect(ficha).toContain('**34** Pasados, **12** Fallados');
    expect(ficha).toContain('**8** Saltados');
    for (const chequeo of ['ScreenshotsAreFetchable', 'ScreenshotSizesAreValid', 'ScreenshotTypesAreValid',
      'HasWideScreenshot', 'HasNarrowScreenshot']) {
      expect(ficha, `la ficha deja de nombrar ${chequeo}`).toContain(chequeo);
    }
    expect(ficha).toContain('9ea4a48c464a93be');
    // Y aquí la prueba de que `HasServiceWorker` falla por el rastreo: el documento de entrada no lo nombra.
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(/serviceworker|sw\.js/i.test(html), 'el HTML ya menciona el worker: el parseo de PWABuilder podría verlo').toBe(false);
    expect((html.match(/<script[^>]*>/gi) || []), 'el documento dejó de ser un único módulo').toHaveLength(1);
    expect(Buffer.byteLength(html, 'utf8'), 'el HTML de entrada cambió de tamaño').toBe(822);
  });

  it('la reserva y el paquete quedan escritos, y el cuerpo de la API es repetible', () => {
    const ficha = readFileSync(new URL('../../../docs/microsoft-store.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    // Lo que devolvió Partner Center el 25 de diciembre: no es un plan, es un nombre reservado con reloj de tres meses.
    expect(ficha).toContain('9N9H5KRF7MM6');
    expect(ficha).toContain('Webrom.WRGram');
    expect(ficha).toContain('Webrom.WRGram_5mzw3mc0t64ge');
    expect(ficha).toContain('CN=6902747F-5C76-4219-9BA1-E017F3453491');
    expect(ficha).toContain('tres meses');
    // La huella del `.msixbundle` medido en la máquina, junto con su tamaño.
    expect(ficha).toContain('**2.384.013**');
    expect(ficha).toContain('6431824d77f2cd9c1bf1e384de41a844e59aaa0c82080db3566557011304be0d');
    expect(ficha).toContain('pwabuilder-windows-docker.azurewebsites.net/msix/generatezip');
    expect(ficha).toContain('Version="1.0.1.0"');

    // El cuerpo de la llamada vive versionado dentro de la ficha, no en un directorio ignorado.
    const bloque = ficha.match(/```json\n([\s\S]*?)\n```/);
    expect(bloque, 'la ficha dejó de guardar el cuerpo exacto de la generación').not.toBeNull();
    const cuerpo = JSON.parse(bloque![1]);
    expect(cuerpo.packageId).toBe('Webrom.WRGram');
    expect(cuerpo.publisher).toEqual({ displayName: 'Webrom', commonName: 'CN=6902747F-5C76-4219-9BA1-E017F3453491' });
    // Los dos campos que costaron un HTTP 500 cada uno: la familia va en nombre corto y `extensions` no admite el handler de compartir.
    expect(cuerpo.targetDeviceFamilies).toEqual(['desktop']);
    expect(cuerpo.extensions).toBe('appurihandler');
    expect(cuerpo.generateModernPackage).toBe(true);
    expect(cuerpo.classicPackage).toEqual({ generate: true, version: '1.0.0' });
    expect(cuerpo.edgeHtmlPackage).toEqual({ generate: false });
    expect(cuerpo.enableWebAppWidgets).toBe(false);
    expect(cuerpo.allowSigning).toBe(true);
    expect(cuerpo.version).toBe('1.0.1');
    expect(cuerpo.url).toBe(cuerpo.startUrl);
    // El idioma empaquetado sale del manifiesto, y el manifiesto pedido es el desplegado que midió PWABuilder.
    expect(cuerpo.resourceLanguage).toBe(manifiesto.lang);
    expect(cuerpo.manifestUrl).toBe('https://wrgram.webrom.cc/app/manifest.webmanifest');
    const base = cuerpo.images.baseImage.replace('https://wrgram.webrom.cc/app/', '');
    const icono = png(base);
    expect(icono, `${cuerpo.images.baseImage} no corresponde a un PNG del árbol`).not.toBeNull();
    expect(icono!.esPng).toBe(true);
    expect(icono!.ancho).toBe(icono!.alto);

    // Los binarios no se versionan: por eso la ficha es el registro, y el `.gitignore` lo confirma.
    expect(readFileSync(new URL('../../../.gitignore', import.meta.url), 'utf8')).toContain('/artifacts/*');

    // El README no puede seguir negando la reserva que ya existe.
    const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
    expect(readme).toContain('9N9H5KRF7MM6');
    expect(readme).not.toContain('No hay reserva en Partner');
  });

  it('el paquete está dentro del envío y la ficha tiene las dos capturas', () => {
    const ficha = readFileSync(new URL('../../../docs/microsoft-store.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    // El envío, su id y el estado que devolvió la consola.
    expect(ficha).toContain('1152921505702838870');
    expect(ficha).toContain('**Validated**');
    expect(ficha).toContain('v1.0.1.0, Neutral');
    // El aviso que hoy rechazaría el envío: hay que pedir la aprobación, no enviar a ciegas.
    expect(ficha).toContain('restricted capabilities require approval');
    expect(ficha).toContain('runFullTrust');
    expect(ficha).toContain('Not started');
    // La ficha, con las dos capturas y la descripción del manifiesto.
    expect(ficha).toContain('Desktop (2)');
    expect(ficha).toContain('**96** caracteres');
    expect(ficha).toContain('Windows App Certification Kit');

    // Las dos capturas que vieron el envío son estas dos del árbol, medidas por su IHDR.
    const ancha = png('brand/screenshots/wrgram-escritorio-1920x1080.png');
    const estecha = png('brand/screenshots/wrgram-estrecho-768x1366.png');
    expect(ancha, 'la captura ancha dejó de estar en el árbol').not.toBeNull();
    expect(estecha, 'la captura estrecha dejó de estar en el árbol').not.toBeNull();
    expect([ancha!.ancho, ancha!.alto]).toEqual([1920, 1080]);
    expect([estecha!.ancho, estecha!.alto]).toEqual([768, 1366]);
    // Lo que la ficha congeló como descripción escrita en Partner Center es literalmente el manifiesto.
    expect(manifiesto.description).toHaveLength(96);

    const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
    expect(readme).toContain('1152921505702838870');
    expect(readme).not.toMatch(/No hay\s+envío/);
  });

  it('la aprobación quedó pedida y los seis pasos cerraron al cerrar la IU', () => {
    const ficha = readFileSync(new URL('../../../docs/microsoft-store.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const bloques = ficha.split('\n```text\n').slice(1).map((b) => b.split('\n```')[0]);

    // La justificación no es un paráfrasis: son los mismos caracteres que entraron al `textarea` de 500.
    const justificacion = bloques.find((b) => b.startsWith('This package is a PWABuilder-generated PWA'));
    expect(justificacion, 'la ficha dejó de guardar literal la justificación del runFullTrust').toBeDefined();
    expect(justificacion).toHaveLength(480);
    expect(justificacion!.length).toBeLessThanOrEqual(500);
    for (const frase of ['Application Id="App"', 'uap10:HostId="PWA"', 'Microsoft.MicrosoftEdge.Stable',
      'no custom Win32 binary', '--app mode', 'https://wrgram.webrom.cc/app/', 'share target',
      'wrgram.webrom.cc URI handler', 'No elevated code or services.']) {
      expect(justificacion!, `la justificación dejó de sostener ${frase}`).toContain(frase);
    }

    // Las notas de certificación, también literales: cinco párrafos y ni una credencial.
    const notas = bloques.find((b) => b.startsWith('WRGram is the packaged PWA of'));
    expect(notas, 'la ficha dejó de guardar literales las notas para certificación').toBeDefined();
    const parrafos = notas!.split('\n\n');
    expect(parrafos).toHaveLength(5);
    expect(parrafos.map((p) => p.length)).toEqual([288, 342, 413, 316, 292]);
    expect(notas).toHaveLength(1659);
    expect(notas).toContain('there is no demo or test account');
    expect(notas).toContain('Access codes are never shared with support');
    expect(notas).toContain('advertising is not loaded in the web/PWA client');
    expect(/api_hash|sk-[A-Za-z0-9]|Bearer |-----BEGIN|ghp_[A-Za-z0-9]/.test(notas!), 'las notas filtrarían un secreto').toBe(false);

    // Las dos frases que hacen honestas las respuestas del cuestionario, medidas en el árbol.
    const alcance = readFileSync(new URL('./desktopScope.ts', import.meta.url), 'utf8');
    for (const metodo of ['profile.block', 'privacy.unblock', 'chat.report', 'message.report',
      'payments.stars.confirm', 'premium.features', 'location.live.start']) {
      expect(alcance, `el alcance dejó de listar ${metodo} y la respuesta del IARC se queda sin base`).toContain(metodo);
    }
    expect(readFileSync(new URL('./ads.ts', import.meta.url), 'utf8'))
      .toContain("platform === 'android' && native");

    // El estado del envío, tal como lo devolvió la consola el 25 de diciembre.
    for (const hecho of ['**480**', '#radioReleaseDate_manual=true', 'CLP - Chile', '**240** países/regiones',
      'ridrogo@gmail.com', 'https://wrgram.webrom.cc/android/privacy/', '**Global 12+**', 'IARC **10.4**',
      '**1.659** caracteres', '2.382.248', '4.153', '**84** entradas', '**80** PNG',
      'los **seis** pasos **Complete**', '**In draft**']) {
      expect(ficha, `la ficha dejó de escribir ${hecho}`).toContain(hecho);
    }
    expect(ficha).toContain('no se pulsó *Submit for certification*');
    expect(ficha).toContain('Windows App Certification Kit');
    expect(ficha).not.toContain('no se pidió la aprobación');
    expect(ficha).not.toMatch(/no autorizadas en este lote/);

    const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
    expect(readme).toContain('justificación del `runFullTrust`');
    expect(readme).toContain('**480** caracteres de los 500 que admite el campo');
    expect(readme).toContain('Global 12+');
    // La octava prueba se escribió cuando el envío aún era borrador: esa frase ya no puede seguir viva.
    expect(readme).not.toContain('Sigue **en borrador**');
    expect(readme).not.toContain('no se pidió la');
  });

  it('el envío está en certificación, el kit se cerró midiendo y el paquete clásico no sube', () => {
    const ficha = readFileSync(new URL('../../../docs/microsoft-store.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

    // Las cuatro barreras del WACK, cada una con su medición y no con una excusa.
    for (const hecho of ['App Certification Kit', '**1.451.232**',
      '6fa0fa27db77a909f5ecb35183cb26a969a6775936780936fe239e4f9c66b458', '`Acceso denegado`',
      'No existe ninguna licencia de desarrollador', '0x80073CF0', '0x800B0100', 'uap10:HostId="PWA"',
      'MaxVersionTested="10.0.19041.0"']) {
      expect(ficha, `la ficha dejó de escribir la barrera ${hecho}`).toContain(hecho);
    }

    // El sustituto que sí corrió: el blockmap verificado bloque por bloque, con la cuenta cerrando contra el zip.
    for (const hecho of ['AppxBlockMap', '**2.382.295**', '2.373.123', 'discrepancias', '**13.480**',
      '**409**', '2.387.012', '**4.205**', 'AppxSignature.p7x', '65.536', '96/98']) {
      expect(ficha, `la ficha dejó de escribir el blockmap: ${hecho}`).toContain(hecho);
    }
    // El `Hash` es del contenido descomprimido y el `Size` del bloque, del comprimido: si alguien lo "corrige", esto revienta.
    expect(ficha).toContain('**descomprimido**');
    expect(ficha).toContain('**comprimido**');
    expect(ficha).toContain('1.978');

    // El clásico caracterizado por primera vez, y la razón medida de dejarlo fuera.
    for (const hecho of ['**2.427.133**', '4150c799', '**3.079**', 'ProcessorArchitecture="x86"',
      'MaxVersionTested="10.0.18362.0"', 'Microsoft.VCLibs.140.00.UWPDesktop',
      'ClassicPackage.Launcher.exe', '**156.160**', '8fa57f85', 'NotSigned', 'internetClient']) {
      expect(ficha, `la ficha dejó de escribir el paquete clásico: ${hecho}`).toContain(hecho);
    }

    // El estado real del envío después del clic, con la espera manual viva.
    for (const hecho of ['**In certification**', '*Cancel certification*', 'Pre-processing',
      'locator(\'he-button\'', 'hasta **3** días', 'Publish now', '1152921505702838870']) {
      expect(ficha, `la ficha dejó de escribir el envío: ${hecho}`).toContain(hecho);
    }

    // El bullet versionado de la ronda, primero en `## Ejecutado` y con sus números.
    const validacion = readFileSync(new URL('../../../docs/validation.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const filas = validacion.split('\n');
    let i = filas.indexOf('## Ejecutado') + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el bullet de la ronda IV no abre `## Ejecutado`').toContain('(ronda IX)'); // IW: la IW abre la lista; el bullet de la IV queda segundo. // IX: la IX abre la lista; el bullet de la IV queda tercero.
    for (const hecho of ['Corre el Windows App Certification Kit sobre el paquete y manda el envío a certificación',
      '2.373.123', '0x800B0100', '**In certification**', '156.160', '27.164', '2.281.240']) {
      expect(filas[i + 2], `al bullet de la IV le falta: ${hecho}`).toContain(hecho); // IW: y las siete agujas del bullet de la IV se leen una fila más abajo. // IX: y sus siete agujas se leen dos filas más abajo.
    }

    // El README ya no puede decir que el envío sigue en borrador, ni negar la certificación pedida.
    const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
    for (const hecho of ['**In certification**', '*Cancel certification*', 'AppxBlockMap', '2.373.123', '0x800B0100']) {
      expect(readme, `el README dejó de escribir ${hecho}`).toContain(hecho);
    }
    expect(readme).not.toMatch(/no se pulsó \*Submit for\s+certification\*/);
  });
});
