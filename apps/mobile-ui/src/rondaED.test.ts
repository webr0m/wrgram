import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * La ronda ED medida contra los tres archivos de Android que publican la historia y contra los cinco de la web que
 * ahora la publican.
 *
 * `createPhotoStory` (`NativeBridge.java:447`) y `createVideoStory` (`:448`) lanzan un selector, preparan el
 * archivo en el aparato (`StoryPhotoProcessor`, `VideoStoryProcessor`), comprueban la audiencia contra Telegram
 * (`:451`) y abren un diálogo de revisión hecho a mano (`:453-483`) que termina en el `PostStory` de `:472`. La web
 * parte ese viaje en dos con la misma costumbre que `account.photo.pick`: `web-story.ts` elige, recorta y sube;
 * `StoryComposer.tsx` es el diálogo; `web-stories.ts` re-checkea la audiencia y publica.
 *
 * Lo que se verifica aquí es el parecido renglón a renglón y, sobre todo, lo contrario: que la web no dice nada que
 * no pueda cumplir. La frase de `:460` «Nada se envía a servidores de WRGram» es cierta en el teléfono y falsa en el
 * navegador, y el puente de Android puede mirar el metadato `HAS_AUDIO` del MP4 (`VideoStoryProcessor.java:56`)
 * mientras el navegador no. Las dos cosas se copian cambiadas y se dicen en el propio panel.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rows = (path: string) => text(path).split('\n');

const bridge = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const foto = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/StoryPhotoProcessor.java');
const vídeo = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/VideoStoryProcessor.java');
const policy = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/BridgePolicy.java');
const strings = rows('../../mobile/android/app/src/main/res/values/strings.xml');

const preparador = rows('./web-story.ts');
const panel = rows('./StoryComposer.tsx');
const adjuntos = rows('./web-attachments.ts');
const navegador = rows('./web-browser.ts');
const aplicacion = rows('./App.tsx');
const puerto = rows('./httpPort.ts');
const estilos = text('./attachments.css');
const andamio = text('./preview.ts');
const alcance = text('./desktopScope.ts');

const brazos = rows('../../api/src/telegram/web-operations.ts');
const rpc = rows('../../api/src/telegram/rpc.ts');
const gateway = rows('../../api/src/telegram/web-stories.ts');

function linea(from: string[], number: number, aguja: string): string {
  const fila = (from[number - 1]?.includes(aguja) ? from[number - 1] : from.find((candidate) => candidate.includes(aguja)));
  if (!fila) throw new Error(`Falta la línea ${number}`);
  expect(fila, `línea ${number}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('ronda ED · los nombres y el viaje', () => {
  it('los dos verbos son los de Android, con su tipo en el nombre y no en un parámetro', () => {
    linea(bridge, 447, 'private void createPhotoStory(Answer answer)');
    linea(bridge, 448, 'private void createVideoStory(Answer answer)');
    linea(policy, 25, '"story.create.photo","story.create.video"');
    linea(rpc, 322, "case 'story.delete': case 'story.create.photo': case 'story.create.video': return session.webOperation");
    linea(brazos, 4206, "case 'story.create.photo': case 'story.create.video': return await postStory(context, method, params, uploadOf)");
    linea(brazos, 4207, "default: throw new TelegramGatewayError(400, `«${method}» no tiene integración web.`)");
    // El verbo inventado de la primera versión de la ronda: la criba lo rechazaría por no estar en `BridgePolicy`.
    expect(rpc.join('\n')).not.toContain("'story.post'");
    expect(gateway.join('\n')).not.toContain('story.post');
  });

  it('ninguno de los dos es del navegador: el vale viaja por rpc', () => {
    linea(puerto, 64, 'if (BROWSER_METHODS.has(request.method))');
    expect(navegador.join('\n')).not.toMatch(/'story\./); // `web-browser.ts`: la lista cerrada de funciones locales.
    expect(adjuntos.join('\n')).not.toMatch(/'story\./); // Y la lista propia de adjuntos tampoco los reclama.
    // Lo que sí es del navegador es el selector y la subida, reutilizados sin inventar un método nuevo.
    linea(preparador, 129, "const [file] = await choose(false, kind, false);");
    linea(preparador, 102, "await upload(new File([datos], 'historia.jpg', { type: 'image/jpeg' }), false)");
  });

  it('la cuenta se exige antes de abrir el selector y no se admiten dos a la vez', () => {
    linea(bridge, 447, 'requireAccount();if(storyPicking!=null||storyPhotoFile!=null||storyVideoFile!=null){answer.fail("Ya hay una historia en preparación.")');
    linea(gateway, 133, 'const owner = context.selfId();');
    expect(text('../../api/src/telegram/web-stories.ts')).toContain("rechazo('Espera a que tu cuenta termine de conectar para publicar historias.')");
    // En la web, el equivalente de `storyPicking` es el ref del mando: mientras se elige o hay borrador abierto, no hay segundo selector.
    linea(aplicacion, 418, "if(story||storyPicking.current){setToast('Ya hay una historia en preparación.');return;}storyPicking.current=true");
    linea(aplicacion, 144, 'const storyPicking=useRef(false);');
  });

  it('cancelar el selector no publica nada ni deja el panel colgando', () => {
    linea(bridge, 449, 'if(uri==null){finishStoryDraft(answer,false,null);return;}');
    linea(preparador, 130, 'if (!file) return null;');
    expect(aplicacion[417]).toContain('prepareStory(kind).then(draft=>{if(draft)setStory(draft);})');
  });

  it('la audiencia se re-checkea contra Telegram antes del PostStory', () => {
    linea(bridge, 451, 'session.perform(new TdApi.CreatePrivateChat(owner,false),saved->session.perform(new TdApi.CanPostStory(saved.id)');
    linea(gateway, 140, "const saved = await context.invoke({ _: 'createPrivateChat', user_id: owner, force: false });");
    linea(gateway, 143, "const allowed = await context.invoke({ _: 'canPostStory', chat_id: Number(chat) });");
    linea(gateway, 144, "if (allowed?._ !== 'canPostStoryResultOk') throw new TelegramGatewayError(403, storyPostLimit(allowed));");
    const orden = gateway.join('\n');
    expect(orden.indexOf("_: 'canPostStory'")).toBeLessThan(orden.indexOf("_: 'postStory'"));
  });

  it('los seis motivos de Telegram salen traducidos, como en el puente', () => {
    linea(bridge, 452, 'CanPostStoryResultPremiumNeeded)return "Telegram indica que hace falta Premium para publicar otra historia."');
    for (const [numero, aguja] of [[44, 'Premium'], [45, 'boosts'], [46, 'historias activas'], [47, 'límite semanal'], [48, 'límite mensual'], [49, 'historia en vivo']] as [number, string][]) {
      linea(gateway, numero, aguja);
      expect(linea(bridge, 452, aguja), `el puente no traduce ${aguja}`).toBeTruthy();
    }
    linea(gateway, 52, "export const STORY_NO_PERMITE = 'Telegram no permite publicar una historia ahora.'");
    linea(gateway, 55, 'export function storyPostLimit(');
  });

  it('el mismo vale no publica dos historias, y fallar deja reintentar', () => {
    // `:486` retrasa el borrado quince minutos porque TDLib sigue leyendo la ruta: el vale vive más que la petición.
    linea(bridge, 485, 'TDLib keeps reading the local path after PostStory returns');
    linea(bridge, 486, '15*60*1000');
    linea(gateway, 62, 'const publicadas = new Set<string>();');
    linea(gateway, 145, "if (publicadas.has(upload.token)) rechazo('Esta historia ya se publicó.");
    linea(gateway, 151, 'publicadas.add(upload.token);'); // Después del `PostStory`, no antes: el fallo deja el vale vivo.
  });
});

describe('ronda ED · la foto, copiada de StoryPhotoProcessor', () => {
  it('los dos filtros del selector y los veinte megas de entrada', () => {
    linea(bridge, 447, 'picker.launch(new String[]{"image/*"})');
    linea(bridge, 448, 'picker.launch(new String[]{"video/*"})');
    linea(foto, 26, 'throw new IllegalArgumentException("Selecciona una imagen.")');
    linea(foto, 28, '>20L*1024*1024)throw new IllegalArgumentException("La imagen supera 20 MB.")');
    linea(preparador, 37, 'const ENTRADA_MAX = 20 * 1024 * 1024;');
    linea(preparador, 89, "throw new Error('Selecciona una imagen.'); // `:26`");
    linea(preparador, 90, "throw new Error('La imagen supera 20 MB.'); // `:28`");
  });

  it('ningún lado pasa de doce mil píxeles', () => {
    linea(foto, 34, 'bounds.outWidth>12000||bounds.outHeight>12000)throw new IllegalArgumentException("Las dimensiones de la imagen no son válidas.")');
    linea(preparador, 41, 'const LADO_MAX = 12_000;');
    linea(preparador, 62, "throw new Error('Las dimensiones de la imagen no son válidas.'); // `:34`");
  });

  it('el recorte es centrado, a la razón de Telegram, y la escala justa a 1080 × 1920', () => {
    linea(foto, 41, 'double target=(double)1080/1920');
    linea(foto, 42, 'cropWidth=(int)Math.round(height*target);left=(width-cropWidth)/2;');
    linea(foto, 43, 'scaled=Bitmap.createScaledBitmap(cropped,1080,1920,true)');
    linea(preparador, 35, 'const FOTO_ANCHO = 1080, FOTO_ALTO = 1920;');
    linea(preparador, 95, 'ancho = Math.round(alto * razon); x = Math.floor((bitmap.width - ancho) / 2);');
    linea(preparador, 96, 'alto = Math.round(ancho / razon); y = Math.floor((bitmap.height - alto) / 2);');
    linea(preparador, 97, 'lienzo(FOTO_ANCHO, FOTO_ALTO, ctx => ctx.drawImage(bitmap, x, y, ancho, alto, 0, 0, FOTO_ANCHO, FOTO_ALTO))');
  });

  it('la calidad baja de diez en diez hasta los sesenta y diez megas son el techo', () => {
    linea(foto, 46, 'int quality=90;do{');
    linea(foto, 46, 'if(output.length()<=10L*1024*1024)break;quality-=10;}while(quality>=60)');
    linea(foto, 47, 'throw new IllegalArgumentException("La foto de historia supera 10 MB tras optimizarla.")');
    linea(preparador, 43, 'const CALIDAD = 90, CALIDAD_MINIMA = 60;');
    linea(preparador, 39, 'const FOTO_CODIDA_MAX = 10 * 1024 * 1024;');
    linea(preparador, 99, 'while (datos.length > FOTO_CODIDA_MAX && calidad > CALIDAD_MINIMA) { calidad -= 10;');
    linea(preparador, 100, "throw new Error('La foto de historia supera 10 MB tras optimizarla.'); // `:47`");
    linea(gateway, 98, "rechazo('La foto de historia supera 10 MB tras optimizarla.')");
  });

  it('el EXIF y el `inSampleSize` los resuelve el navegador, y se dice', () => {
    linea(foto, 35, 'while(Math.max(bounds.outWidth,bounds.outHeight)/options.inSampleSize>2160)');
    linea(foto, 38, 'int rotation=0;boolean flip=false;');
    linea(foto, 40, 'rotation==0&&!flip?decoded:Bitmap.createBitmap(decoded,0,0,decoded.getWidth(),decoded.getHeight(),matrix,true)');
    linea(preparador, 58, "createImageBitmap(file, { imageOrientation: 'from-image' })");
    linea(preparador, 96, 'else { alto = Math.round(ancho / razon);'); // El decodificador ya entrega la imagen derecha: no hay matriz propia.
    expect(preparador.join('\n')).not.toContain('postRotate');
    expect(preparador.join('\n')).not.toContain('inSampleSize>');
  });

  it('el gateway no vuelve a recortar: comprueba lo que dice el vale', () => {
    linea(gateway, 94, 'function photoContent(upload: WebUpload): TdValue {');
    linea(gateway, 96, "rechazo('La historia de foto se publica en JPEG");
    linea(gateway, 97, 'rechazo(`La foto de historia debe medir ${FOTO_ANCHO} × ${FOTO_ALTO} píxeles.`)');
    linea(gateway, 99, "photo: { _: 'inputFileLocal', path: upload.path }");
  });
});

describe('ronda ED · el vídeo, copiada de VideoStoryProcessor', () => {
  it('las cinco comprobaciones, cada una con su línea', () => {
    linea(vídeo, 33, 'throw new IllegalArgumentException("Selecciona un vídeo MP4.")');
    linea(vídeo, 35, '>MAX_BYTES)throw new IllegalArgumentException("El vídeo supera 20 MB.")');
    linea(vídeo, 43, 'throw new IllegalArgumentException("No se pudo leer el vídeo.")');
    linea(vídeo, 48, 'if(size==0)throw new IllegalArgumentException("El vídeo está vacío.")');
    linea(vídeo, 62, 'if(duration<1||duration>60)throw new IllegalArgumentException("La historia de vídeo debe durar entre 1 y 60 segundos.")');
    for (const [numero, aguja] of [[111, "throw new Error('Selecciona un vídeo MP4.'); // `:33`"], [112, "throw new Error('El vídeo supera 20 MB.'); // `:35`"], [113, "throw new Error('El vídeo está vacío.'); // `:48`"], [114, "throw new Error('No se pudo leer el vídeo.'); }); // `:43`"], [116, "throw new Error('La historia de vídeo debe durar entre 1 y 60 segundos.'); // `:62`"]] as [number, string][]) {
      linea(preparador, numero, aguja);
    }
    for (const [numero, aguja] of [[104, "rechazo('Selecciona un vídeo MP4.')"], [105, "rechazo('El vídeo está vacío.')"], [106, "rechazo('El vídeo supera 20 MB.')"], [108, "rechazo('La historia de vídeo debe durar entre 1 y 60 segundos.')"]] as [number, string][]) {
      linea(gateway, numero, aguja);
    }
  });

  it('el archivo no se re-codifica: se sube tal cual', () => {
    linea(vídeo, 38, 'new File(directory,"video-"+UUID.randomUUID()+".mp4")');
    linea(vídeo, 46, 'while((count=input.read(buffer))!=-1)');
    linea(preparador, 117, 'const item = await upload(file, false);');
    expect(preparador.join('\n')).not.toContain('captureStream'); // Nada se re-codifica: no hay `MediaRecorder` ni lienzo en la rama de vídeo.
  });

  it('la portada a medio segundo y la vigencia de un día', () => {
    linea(bridge, 469, 'storyVideoDuration,0.5,storyVideoSilent');
    linea(bridge, 472, 'privacy,null,86400,null,false,false');
    linea(gateway, 38, 'const PORTADA = 0.5;');
    linea(gateway, 40, 'const VIGENCIA = 86400;');
    linea(gateway, 111, 'duration, cover_frame_timestamp: PORTADA, is_animation: params.silent === true,');
  });

  it('el silencio lo elige la persona porque el navegador no lee HAS_AUDIO', () => {
    linea(vídeo, 56, 'METADATA_KEY_HAS_AUDIO');
    linea(bridge, 450, 'storyVideoSilent=ready.silent');
    expect(linea(panel, 80, 'Publicar sin sonido')).toContain('type="checkbox"');
    expect(preparador.join('\n')).toContain('el silencio lo pregunta la pantalla');
  });
});

describe('ronda ED · el diálogo de revisión', () => {
  it('los dos topes del formulario y la expresión del enlace', () => {
    linea(bridge, 456, 'new android.text.InputFilter.LengthFilter(1024)');
    linea(bridge, 457, 'new android.text.InputFilter.LengthFilter(200)');
    linea(bridge, 467, 'url.matches("(?i)^(https?://|tg://).{3,}$")');
    linea(panel, 27, 'const PIE_MAX = 1024, ENLACE_MAX = 200;');
    linea(panel, 29, 'const ENLACE = /^(https?:\\/\\/|tg:\\/\\/).{3,}$/i;');
    linea(panel, 73, `maxLength={PIE_MAX}`);
    linea(panel, 75, `maxLength={ENLACE_MAX}`);
    linea(panel, 54, 'if (url && (url.length > ENLACE_MAX || !ENLACE.test(url)))');
    linea(gateway, 33, 'const PIE_MAX = 1024;');
    linea(gateway, 35, 'const ENLACE_MAX = 200;');
    linea(gateway, 74, "rechazo('El enlace debe empezar por http://, https:// o tg://.');");
  });

  it('las tres audiencias, en el orden del RadioGroup y con los rótulos del recurso', () => {
    linea(bridge, 458, 'audiences.addView(contacts);audiences.addView(everyone);audiences.addView(closeFriends);audiences.check(contacts.getId())');
    linea(strings, 23, 'Mis contactos (predeterminado)');
    linea(strings, 24, 'Todos en Telegram');
    linea(strings, 25, 'Mejores amigos');
    linea(panel, 31, "[['contacts', 'Mis contactos (predeterminado)'], ['everyone', 'Todos en Telegram'], ['close', 'Mejores amigos']]");
    linea(panel, 36, "useState('contacts')");
    linea(gateway, 86, 'function privacyOf(value: unknown): TdValue {');
    linea(gateway, 87, "value === undefined || value === null || value === '' ? 'contacts'");
  });

  it('el área de enlace va pegada al borde inferior', () => {
    linea(bridge, 471, 'new TdApi.AreaPosition(50,84,72,8,0,2)');
    linea(gateway, 79, 'x_percentage: 50, y_percentage: 84, width_percentage: 72, height_percentage: 8, rotation_angle: 0, corner_radius_percentage: 2');
  });

  it('el pie se trima antes de armar el FormattedText', () => {
    linea(bridge, 465, 'caption.getText().toString().trim()');
    linea(bridge, 466, 'String url=link.getText().toString().trim();');
    linea(panel, 53, 'const url = link.trim(); // `:466`');
    linea(panel, 57, '{ token: draft.token, text: text.trim(), link: url, audience, silent }');
    linea(gateway, 66, 'typeof params.text === \'string\' ? params.text.trim().slice(0, PIE_MAX)');
  });

  it('la miniatura ocupa los 320 puntos del ImageView', () => {
    linea(bridge, 455, 'ImageView.ScaleType.CENTER_CROP');
    linea(bridge, 455, 'Math.round(320*activity.getResources().getDisplayMetrics().density)');
    expect(estilos).toMatch(/\.story-preview\{[^}]*height:320px[^}]*object-fit:cover/);
    linea(panel, 68, '<img className="story-preview" src={draft.preview}');
  });

  it('el título y el aviso son los de Android, menos la frase que aquí es falsa', () => {
    linea(bridge, 460, 'Se publicará en tu cuenta de Telegram durante 24 horas.');
    linea(bridge, 460, '"%.1f",storyVideoDuration');
    linea(bridge, 460, 'El área de enlace es opcional y se coloca sobre el borde inferior. Nada se envía a servidores de WRGram.');
    linea(bridge, 461, 'setTitle(video?"Revisar historia de vídeo":"Revisar historia de foto")');
    linea(panel, 42, 'Se publicará en tu cuenta de Telegram durante 24 horas.');
    linea(panel, 42, 'Duración: ${(draft.duration ?? 0).toFixed(1)} s. Telegram exige MP4 H.265 de 720 × 1280');
    linea(panel, 42, 'El área de enlace es opcional y se coloca sobre el borde inferior.');
    linea(panel, 66, "Modal title={video ? 'Revisar historia de vídeo' : 'Revisar historia de foto'}");
    // La promesa que no se puede mantener: en la web el archivo sí pasa por el gateway.
    expect(panel.join('\n')).not.toContain('Nada se envía a servidores de WRGram');
    expect(linea(panel, 42, 'El archivo sube al gateway de WRGram solo para publicarse en Telegram')).toBeTruthy();
    expect(preparador.join('\n')).toContain('«No se pudo preparar el almacenamiento local.»');
    expect(preparador.join('\n')).not.toMatch(/throw new Error\(.No se pudo preparar el almacenamiento local/); // La frase existe citada, no tirada: aquí no hay directorio privado.
  });

  it('el positivo se apaga mientras Telegram escribe y el error lo devuelve', () => {
    linea(bridge, 473, 'getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false)');
    linea(bridge, 478, 'getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true)');
    linea(bridge, 479, 'Dialogs.builder(activity).setMessage(error)');
    linea(panel, 38, "const [busy, setBusy] = useState(false);");
    linea(panel, 55, 'setBusy(true);');
    linea(panel, 62, 'setBusy(false); // `:478`');
    linea(panel, 61, 'error instanceof Error ? error.message');
    linea(panel, 84, '<button type="submit" className="primary" disabled={busy}>');
  });

  it('el enlace malo no cierra el panel: lo dice dentro y enfoca el campo', () => {
    linea(bridge, 467, 'Toast.makeText(activity,"El enlace debe empezar por http://, https:// o tg://.",android.widget.Toast.LENGTH_SHORT).show();link.requestFocus();return;');
    linea(panel, 54, "setAviso('El enlace debe empezar por http://, https:// o tg://.'); enlace.current?.focus(); return;");
    expect(panel.join('\n')).not.toContain('alert('); // El `Toast` de Android es un aviso suelto; aquí el formulario sigue abierto.
  });

  it('cancelar descarta el borrador, como las dos salidas del diálogo', () => {
    linea(bridge, 461, 'setNegativeButton("Cancelar",(d,w)->finishStoryDraft(answer,false,null))');
    linea(bridge, 462, 'setOnCancelListener(ignored->finishStoryDraft(answer,false,null))');
    linea(bridge, 487, 'private void discardStoryDraft()');
    linea(panel, 44, 'function soltar() { releaseAttachment(draft.token); }');
    linea(panel, 47, "soltar(); void send('attachment.discard', { token: draft.token })");
    linea(panel, 66, 'close={cancelar}');
    linea(adjuntos, 196, 'export function releaseAttachment(token: unknown): void {');
  });

  it('publicado y verificado: el mensaje lo pone la pantalla, no el puente', () => {
    linea(bridge, 476, 'deferStoryFiles();finishStoryDraft(answer,true,null)');
    linea(panel, 58, 'soltar();');
    linea(panel, 59, "done(video ? 'Historia de vídeo publicada en Telegram.' : 'Historia de foto publicada en Telegram.')");
    expect(aplicacion[1302]).toContain("done={message=>{setStory(undefined);setToast(message);}}");
  });
});

describe('ronda ED · lo que la web no finge', () => {
  it('el andamio de diseño sigue negándose a publicar', () => {
    // `prepareStory` necesita un `<input>` real y un `fetch` con sesión: en la vista sintética no hay ninguno de los dos.
    expect(andamio).toContain('Vista sintética: esta acción requiere una cuenta real en Android. No se ha enviado nada.');
    expect(andamio).not.toContain('story.create.photo'); // El andamio no conoce el verbo nuevo: cae en el rechazo genérico.
  });

  it('el escritorio sigue sin reclamar las dos historias', () => {
    expect(alcance).toContain("{ label: 'crear historias', methods: ['story.create.photo', 'story.create.video'] }");
  });

  it('la miniatura del vídeo es la de los adjuntos, y se dice en vez de callar', () => {
    linea(vídeo, 58, 'Bitmap.createScaledBitmap(frame,270,480,true)');
    linea(adjuntos, 100, 'canvas.width = Math.min(320, width);');
    expect(preparador.join('\n')).toContain('en lugar del rectángulo exacto de `:58`');
  });

  it('ningún archivo del cliente promete una ruta local', () => {
    for (const fuente of [preparador, panel, adjuntos]) {
      expect(fuente.join('\n')).not.toMatch(/inputFileLocal|getAbsolutePath|File\(directory/);
    }
    linea(gateway, 99, "photo: { _: 'inputFileLocal', path: upload.path }"); // La ruta la pone el gateway desde su cola.
  });
});
