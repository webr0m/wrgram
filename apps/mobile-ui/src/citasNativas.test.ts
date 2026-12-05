import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

/**
 * El cortafuegos del cable de Android, hecho a imagen de la ronda BM, que es el del host de Windows.
 *
 * El barrido del 20 de noviembre midió 519 números de `NativeBridge.java` citados en los tres documentos de registro,
 * en los comentarios de las clases del despacho Windows y en la interfaz compartida, y encontró ramas del `switch`
 * atribuidas a una línea que ya no era la suya: el número se quedó donde lo escribió la ronda de turno y las líneas
 * de encima habían crecido desde entonces. Las doce tandas de re-anclaje —`.tools/c315-fija.mjs` a
 * `.tools/c315-fija12.mjs`, ciento setenta y ocho citas contadas sobre noventa y cuatro filas— y las cuatro que se
 * midieron a mano el mismo 20, cuando el cribado de cuerpos exigió el nombre delante del rango, dejaron la tabla como
 * está hoy.
 * Este archivo congela las citas que caen sobre una línea
 * `case "clave":`, que son las únicas comprobables sin interpretar la prosa: la línea despacha esa clave o no la
 * despacha. Lo demás lo miden los dos cribados de la tanda —`.tools/c315-cables.mjs`, que empareja cada número de
 * rama con el manejador que la propia línea escribe, y `.tools/c315-cuerpos.mjs`, que cuenta cada rango de cuerpo de
 * la firma a la llave—; las que escriben las propias pruebas de ronda quedan fuera a propósito, porque cada una
 * se mide sus números.
 *
 * La tabla se reimprime con `.tools/c315-tabla.mjs` y se injerta con `.tools/c315-injerta.mjs --aplicar` después de
 * cualquier tanda que mueva líneas del puente; el injertador es el que ajusta las tres agujas de cuenta de abajo.
 *
 * El enlace con número en la etiqueta es la otra clase que ningún cribado de palabras ve: `[App.tsx:1270](#L572)`
 * dice dos cosas distintas y las dos salen bien en cualquier búsqueda. La última comprobación obliga a que la
 * etiqueta y la ancla coincidan, a que la ruta exista y a que el número quepa en el archivo apuntado.
 */
const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const java = text('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java').replace(/\r\n/g, '\n').split('\n');

/** Todo archivo que puede citar al puente: los documentos, el despacho Windows y la interfaz compartida. */
const hosts: [string, string][] = [
  ['docs/validation.md', text('../../../docs/validation.md')],
  ['docs/telegram-flow-audit-2026-11-13.md', text('../../../docs/telegram-flow-audit-2026-11-13.md')],
  ['docs/android-play.md', text('../../../docs/android-play.md')],
  ...readdirSync(new URL('../../desktop/src/WRGram.Desktop/', import.meta.url))
    .filter(name => name.endsWith('.cs'))
    .map((name): [string, string] => [`desktop/${name}`, text(`../../desktop/src/WRGram.Desktop/${name}`)]),
  ...readdirSync(new URL('.', import.meta.url))
    .filter(name => /\.(ts|tsx)$/.test(name) && !name.includes('.test.'))
    .map((name): [string, string] => [`ui/${name}`, text(`./${name}`)]),
];

/** Las claves que despacha la línea citada, medidas el 20 de noviembre de 2026, línea por línea; las filas del final
 *  las añadieron la DR (la puerta de edad), la FS (la rama de expulsados) y la FV (las dos del bot conectado). */
const cables: Record<number, string[]> = {
  499: ['access.countries'],
  500: ['access.declare'],
  505: ['access.terms'],
  506: ['access.privacy'],
  511: ['chat.secret'],
  512: ['apps.list'],
  513: ['apps.profile'],
  514: ['apps.open'],
  515: ['apps.chat'],
  520: ['notifications.status'],
  521: ['notifications.enable'],
  522: ['notifications.disable'],
  525: ['app.background'],
  527: ['authenticate'],
  533: ['logout'],
  534: ['account.profile'],
  535: ['chat.profile'],
  538: ['profile.related'],
  539: ['profile.peer'],
  541: ['profile.sender'],
  542: ['profile.contact'],
  543: ['clipboard.copy'],
  544: ['account.photo.pick'],
  545: ['account.photo.delete'],
  546: ['chat.photo.pick'],
  548: ['account.name'],
  549: ['account.bio'],
  550: ['account.username'],
  551: ['account.sessions'],
  552: ['privacy.get'],
  553: ['privacy.blocked'],
  // La familia de la contraseña de dos pasos, citada por la torre que `preview.ts` modeló en la ronda DB.
  556: ['password.state'],
  557: ['password.set'],
  558: ['password.email.set'],
  559: ['password.email.check'],
  560: ['password.email.resend'],
  561: ['password.email.cancel'],
  562: ['privacy.autoDelete'],
  565: ['chat.autoDelete.set'],
  566: ['account.phone.change'],
  567: ['account.phone.check'],
  568: ['account.phone.resend'],
  569: ['account.session.revoke'],
  573: ['contacts.list'],
  574: ['contacts.search'],
  575: ['contacts.import'],
  579: ['contacts.add', 'contacts.remove'],
  580: ['contacts.open'],
  583: ['groups.members'],
  584: ['groups.members.page'],
  587: ['groups.member.ban'],
  590: ['groups.member.promote'],
  591: ['groups.member.demote'],
  592: ['groups.permissions.get'],
  596: ['chat.senders.get'],
  597: ['chat.senders.set'],
  598: ['chat.username'],
  600: ['chat.info'],
  601: ['chat.info.set'],
  602: ['groups.events'],
  609: ['folders.link'],
  610: ['folders.links.list'],
  611: ['folders.links.edit'],
  // La rama con la que la barra del hilo sale del tema (ronda DL), medida el 26 de noviembre sobre `NativeBridge.java`.
  622: ['forum.close'],
  // Las diez ramas de la cola de descargas, medidas el 26 de noviembre al portar `DownloadsPolicy.java` (ronda DI).
  629: ['downloads.status'],
  630: ['downloads.pause'],
  631: ['downloads.queue'],
  632: ['downloads.item.pause'],
  633: ['downloads.item.cancel'],
  634: ['downloads.item.remove'],
  635: ['downloads.item.add'],
  636: ['downloads.presets'],
  637: ['downloads.rules'],
  638: ['downloads.rules.set'],
  // Las nueve ramas de la cartera de Stars: la DW cerró el bloque añadiendo las cinco que faltaban, porque un
  // `case` sin fila es una línea del puente que ningún documento puede citar.
  663: ['stars.transactions'],
  664: ['stars.subscriptions'],
  665: ['stars.subscription.cancel'],
  666: ['stars.subscription.resume'],
  667: ['stars.subscription.reuse'],
  668: ['stars.options'],
  669: ['stars.revenue'],
  670: ['stars.ads.url'],
  671: ['stars.withdraw'],
  // Los dos botones del aviso —reintentar y cerrar el mensaje—, medidos el 26 de noviembre (ronda DL).
  690: ['retry'],
  691: ['error.clear'],
  // El panel de aspecto escribe en las preferencias del aparato y lee la paleta del sistema (ronda DS).
  692: ['appearance'],
  693: ['appearance.systemPalette'],
  696: ['chat.stories'],
  697: ['chat.invite'],
  699: ['story.open'],
  700: ['message.story.open'],
  701: ['message.emoji.play'],
  702: ['message.location.open'],
  703: ['story.close'],
  // Las dos esquinas del despacho de álbumes, citadas por la ronda FH al portar los nueve brazos al gateway.
  709: ['story.albums.list'],
  717: ['story.albums.story.order'],
  723: ['chats.search'],
  727: ['chat.find'],
  728: ['telegram.link'],
  732: ['chat.archive'],
  733: ['chat.unread'],
  735: ['chat.defaultSilent'],
  744: ['groups.add.info'],
  746: ['history.byDate'],
  // Las tres ventanas de la ronda DM: la misma línea que abre el tramo es la que lo nombra.
  747: ['history.older'],
  748: ['history.newer'],
  749: ['history.refresh'],
  // Con el ajuste de aspecto apagado el puente contesta sin mover nada (`httpPort.ts`, ronda DS).
  750: ['typing'],
  751: ['send.text'],
  752: ['messages.forward'],
  756: ['calls.list'],
  757: ['backgrounds.list'],
  758: ['background.set'],
  760: ['chat.requests'],
  761: ['chat.invitelinks'],
  764: ['chat.invitelink.revoke'],
  767: ['chat.request.answer'],
  768: ['scheduled.list'],
  771: ['scheduled.delete'],
  775: ['message.album'],
  777: ['message.readDate', 'message.viewers'],
  786: ['message.properties'],
  787: ['message.link'],
  788: ['link.open'],
  789: ['message.react'],
  791: ['message.react.custom'],
  801: ['emojiStatus.state'],
  803: ['emojiStatus.set'],
  812: ['bot.status'],
  // La DJ cita las once ramas de los bots propios: las dos de la tarjeta y las nueve que firman o deshacen.
  813: ['bot.publish.available'],
  814: ['inbox.tabs'],
  815: ['inbox.tabs.set'],
  // La DE añadió la fila del feed al registro de validación, que señala la rama por la que Android la despacha.
  816: ['feed.channels'],
  820: ['bot.father'],
  821: ['bot.save'],
  822: ['bot.forget'],
  823: ['bot.publish'],
  824: ['bot.posts'],
  825: ['bot.edit'],
  826: ['bot.delete'],
  827: ['bot.pin'],
  828: ['bot.unpin'],
  832: ['chat.bot.remove'],
  834: ['message.edit', 'message.edit.caption', 'message.delete', 'message.copy', 'message.forward'],
  835: ['message.edit.media'],
  839: ['catalog'],
  // La DO cita las dos ramas del selector: la que lista y la que gasta la clave (`NativeBridge.java:839-840`).
  840: ['send.catalog'],
  // La DH cita las dos ramas del archivo: la que baja y la que reanuda lo que cayó.
  841: ['media.load'],
  // La EO devuelve `media.open` a la web, pero por su brazo de navegador: la línea sigue siendo el `Intent` de Android.
  842: ['media.open'],
  843: ['media.text'],
  844: ['media.archive'],
  846: ['media.retry'],
  847: ['media.export'],
  848: ['attachment.pick'],
  852: ['attachment.album'],
  861: ['location.live.start'],
  862: ['location.live.stop'],
  // Las tres ramas de la nota de voz, citadas por la ronda DK al portar `startVoice`/`finishVoice`/`cancelVoice` al navegador.
  863: ['voice.start'],
  864: ['voice.finish'],
  865: ['voice.cancel'],
  // Las cuatro ramas del caché, citadas por la ronda DV al portar `CachePolicy.java` y `TelegramCache.java` al gateway.
  876: ['storage.status'],
  877: ['storage.details'],
  878: ['storage.settings'],
  879: ['storage.optimize'],
  // La puerta de los complementos y sus tres notas locales, citadas por la ronda EB.
  880: ['plugin.permission'],
  881: ['notes.read', 'notes.write', 'notes.clear'],
  // Las tres ramas del asistente, citadas por la ronda EA al portar `AssistantController.java` al navegador:
  // ninguna pasa por el rpc del miniPC porque el servicio no lleva sesión de Telegram.
  882: ['screen.context', 'assistant.status'],
  883: ['assistant.consent'],
  884: ['assistant.send'],
  // La rama que la ronda EA dejó sin declarar a propósito: abre la pantalla nativa de las notas cifradas.
  886: ['native.assistant'],
  887: ['attachment.recents', 'attachment.photos.permission', 'attachment.photo', 'attachment.recents.close', 'composer.focus', 'groups.stats', 'share.import'],
  3894: ['findPhone', 'p2p', 'noPaidMessages', 'savedMusic', 'starGiftsAutoSave'],
  4281: ['canReply', 'canReadMessages', 'canDeleteSentMessages', 'canDeleteAllMessages', 'canEditName', 'canEditBio', 'canEditProfilePhoto', 'canEditUsername', 'canViewGiftsAndStars', 'canSellGifts', 'canChangeGiftSettings', 'canTransferAndUpgradeGifts', 'canTransferStars'],
  4629: ['link'],
  5017: ['installed'],
  5022: ['search'],
  5029: ['featured'],
  5587: ['bot.menu.open'],
  570: ['security.lock'],
  571: ['security.timeout'],
  572: ['security.lockNow'],
  586: ['groups.banned'], // FS: la rama que la ficha de la ronda cita por su nombre; va al final, como las tres de la DR, para no mover las agujas posicionales de las rondas que leen líneas de este archivo.
  // Las dos ramas del bot conectado, medidas el 1 de diciembre al bajar sus brazos al despacho (ronda FV).
  657: ['business.bot.pause'],
  658: ['business.bot.remove'],
};

/** Las claves que hoy abre la línea `NNN` del puente. */
function caseKeys(at: number): string[] {
  return [...(java[at - 1] ?? '').matchAll(/case "([a-z][a-zA-Z0-9._]*)"/g)].map(match => match[1]);
}

/** Todo número citado en los archivos vigilados, con cuántas veces lo cita cada uno. */
const cited = new Map<number, number>();
for (const [, body] of hosts) for (const match of body.matchAll(/NativeBridge\.java:(\d{2,6})(?:-(\d{2,6}))?/g)) {
  for (const at of [Number(match[1]), match[2] ? Number(match[2]) : 0]) {
    if (!at) continue;
    cited.set(at, (cited.get(at) ?? 0) + 1);
  }
}

/** Un enlace de documento con número en la etiqueta y ancla en el destino. */
const LINK =
  /\[([A-Za-z][\w.]*\.(?:tsx|ts|java|cs)):(\d{2,6})(?:-(\d{2,6}))?\]\((\.\.?\/[^)#]+)(?:#L(\d{2,6})(?:-(\d{2,6}))?)?\)/g;

describe('citas nativas · el despacho de Android, medido por línea', () => {
  it('cada fila de la tabla sigue abriendo las mismas claves', () => {
    for (const [at, keys] of Object.entries(cables)) {
      expect(caseKeys(Number(at)), `NativeBridge.java:${at}`).toEqual(keys);
    }
  });

  it('ninguna línea de la tabla dejó de ser una rama del `switch`', () => {
    for (const at of Object.keys(cables).map(Number)) {
      expect(java[at - 1], `NativeBridge.java:${at} no existe`).toBeDefined();
      expect(caseKeys(at).length, `NativeBridge.java:${at} ya no despacha`).toBeGreaterThan(0);
    }
  });

  it('todo número que cae sobre una rama está registrado en la tabla', () => {
    const huerfanas = [...cited.keys()]
      .filter(at => java[at - 1] !== undefined && caseKeys(at).length > 0 && cables[at] === undefined)
      .sort((a, b) => a - b);
    expect(huerfanas, 'citas nuevas sobre el despacho: re-ancla o reimprime la tabla').toEqual([]);
  });

  it('la tabla tiene sus ciento ochenta y cuatro filas medidas', () => {
    expect(Object.keys(cables).length).toBe(184); // FV: las dos ramas del bot conectado, que la ficha de la ronda cita por su número.
    expect(cited.size).toBeGreaterThanOrEqual(710); // FV: 712 con la línea `657` que cita la ficha del bot pausado; 711 con la rama de expulsados que contó la FS; 698 con las dos esquinas del despacho de álbumes de la FH; 588 con el aviso y el hilo de la DL; 586 con las tres ramas de voz de la DK; 581 con la familia de bots de la DJ: las apariciones no cambian, solo se juntan números que apuntan a la misma línea
  });

  it('ninguna cita señala fuera del archivo', () => {
    const fuera = [...cited.keys()].filter(at => at > java.length || at < 1).sort((a, b) => a - b);
    expect(fuera, `${java.length} líneas tiene hoy el puente`).toEqual([]);
  });

  it('todo enlace etiquetado con número de línea apunta a la línea que dice', () => {
    const podridas: string[] = [];
    let enlaces = 0;
    for (const [doc, body] of hosts) {
      if (!doc.startsWith('docs/')) continue;
      const base = new URL(`../../../${doc}`, import.meta.url);
      body.replace(/\r\n/g, '\n').split('\n').forEach((line, idx) => {
        for (const match of line.matchAll(LINK)) {
          enlaces++;
          const [, etiqueta, desde, hasta, ruta, ancla, anclaHasta] = match;
          const donde = `${doc}:${idx + 1}`;
          const destino = new URL(ruta, base);
          if (!existsSync(destino)) { podridas.push(`${donde} · ${etiqueta}:${desde} → ${ruta} no existe`); continue; }
          if (!ancla) { podridas.push(`${donde} · ${etiqueta}:${desde} → el enlace a ${ruta} no lleva ancla`); continue; }
          if (ancla !== desde) { podridas.push(`${donde} · la etiqueta dice ${etiqueta}:${desde} y el enlace apunta a #L${ancla}`); continue; }
          const filas = readFileSync(destino, 'utf8').replace(/\r\n/g, '\n').split('\n').length;
          if (Number(desde) > filas) { podridas.push(`${donde} · ${etiqueta}:${desde} fuera de las ${filas} líneas del archivo`); continue; }
          if (hasta && (Number(hasta) > filas || Number(hasta) < Number(desde))) podridas.push(`${donde} · ${etiqueta}:${desde}-${hasta} es un rango imposible`);
          if (anclaHasta && Number(anclaHasta) < Number(ancla)) podridas.push(`${donde} · #L${ancla}-${anclaHasta} es un rango imposible`);
        }
      });
    }
    expect(podridas).toEqual([]);
    expect(enlaces).toBeGreaterThanOrEqual(14);
  });
});
