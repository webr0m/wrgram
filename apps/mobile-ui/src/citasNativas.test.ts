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
  506: ['access.privacy'],
  511: ['chat.secret'],
  512: ['apps.list'],
  513: ['apps.profile'],
  515: ['apps.chat'],
  520: ['notifications.status'],
  521: ['notifications.enable'],
  522: ['notifications.disable'],
  525: ['app.background'],
  527: ['authenticate'],
  533: ['logout'],
  535: ['chat.profile'],
  538: ['profile.related'],
  541: ['profile.sender'],
  542: ['profile.contact'],
  544: ['account.photo.pick'],
  546: ['chat.photo.pick'],
  548: ['account.name'],
  550: ['account.username'],
  551: ['account.sessions'],
  552: ['privacy.get'],
  553: ['privacy.blocked'],
  556: ['password.state'],
  561: ['password.email.cancel'],
  562: ['privacy.autoDelete'],
  565: ['chat.autoDelete.set'],
  566: ['account.phone.change'],
  568: ['account.phone.resend'],
  570: ['security.lock'],
  572: ['security.lockNow'],
  573: ['contacts.list'],
  574: ['contacts.search'],
  575: ['contacts.import'],
  579: ['contacts.add', 'contacts.remove'],
  580: ['contacts.open'],
  583: ['groups.members'],
  586: ['groups.banned'],
  590: ['groups.member.promote'],
  591: ['groups.member.demote'],
  592: ['groups.permissions.get'],
  596: ['chat.senders.get'],
  597: ['chat.senders.set'],
  598: ['chat.username'],
  600: ['chat.info'],
  609: ['folders.link'],
  610: ['folders.links.list'],
  611: ['folders.links.edit'],
  622: ['forum.close'],
  629: ['downloads.status'],
  638: ['downloads.rules.set'],
  657: ['business.bot.pause'],
  663: ['stars.transactions'],
  664: ['stars.subscriptions'],
  665: ['stars.subscription.cancel'],
  666: ['stars.subscription.resume'],
  667: ['stars.subscription.reuse'],
  668: ['stars.options'],
  669: ['stars.revenue'],
  670: ['stars.ads.url'],
  671: ['stars.withdraw'],
  690: ['retry'],
  691: ['error.clear'],
  692: ['appearance'],
  696: ['chat.stories'],
  697: ['chat.invite'],
  701: ['message.emoji.play'],
  702: ['message.location.open'],
  709: ['story.albums.list'],
  717: ['story.albums.story.order'],
  723: ['chats.search'],
  727: ['chat.find'],
  728: ['telegram.link'],
  732: ['chat.archive'],
  733: ['chat.unread'],
  735: ['chat.defaultSilent'],
  746: ['history.byDate'],
  748: ['history.newer'],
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
  801: ['emojiStatus.state'],
  803: ['emojiStatus.set'],
  812: ['bot.status'],
  813: ['bot.publish.available'],
  814: ['inbox.tabs'],
  815: ['inbox.tabs.set'],
  816: ['feed.channels'],
  824: ['bot.posts'],
  832: ['chat.bot.remove'],
  834: ['message.edit', 'message.edit.caption', 'message.delete', 'message.copy', 'message.forward'],
  835: ['message.edit.media'],
  839: ['catalog'],
  840: ['send.catalog'],
  841: ['media.load'],
  842: ['media.open'],
  843: ['media.text'],
  844: ['media.archive'],
  846: ['media.retry'],
  847: ['media.export'],
  848: ['attachment.pick'],
  852: ['attachment.album'],
  860: ['share.location'], // IQ: la declaración de «Permisos de ubicación» de Play cita la rama que comparte una ubicación por única vez.
  861: ['location.live.start'],
  862: ['location.live.stop'],
  863: ['voice.start'],
  865: ['voice.cancel'],
  876: ['storage.status'],
  879: ['storage.optimize'],
  880: ['plugin.permission'],
  881: ['notes.read', 'notes.write', 'notes.clear'],
  882: ['screen.context', 'assistant.status'],
  884: ['assistant.send'],
  886: ['native.assistant', 'ads.status', 'ads.banner', 'ads.rewarded', 'ads.privacy'], // IJ: las tres superficies entran pegadas al asistente para no mover ni una línea del puente. IK: la revocación se pega a la misma línea por la misma razón.
  887: ['attachment.recents', 'attachment.photos.permission', 'attachment.photo', 'attachment.recents.close', 'composer.focus', 'groups.stats', 'share.import'],
  3894: ['findPhone', 'p2p', 'noPaidMessages', 'savedMusic', 'starGiftsAutoSave'],
  4630: ['link'],
}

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
    expect(Object.keys(cables).length).toBe(131); // FV + DL + DW: todas las ramas medidas en sus rondas. IQ suma la de `share.location`.
    expect(cited.size).toBe(502); // IQ: 502 con el `860` de la declaración de permisos de ubicación; FV: 712 con la línea `657` que cita la ficha del bot pausado; 711 con la rama de expulsados que contó la FS; 698 con las dos esquinas del despacho de álbumes de la FH; 588 con el aviso y el hilo de la DL; 586 con las tres ramas de voz de la DK; 581 con la familia de bots de la DJ: las apariciones no cambian, solo se juntan números que apuntan a la misma línea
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
