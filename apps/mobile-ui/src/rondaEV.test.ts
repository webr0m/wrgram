import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EV · la marca de contacto en la fila privada.
 *
 * **Qué faltaba.** `NativeSnapshot.java:104` escribe `isContact` en la fila de todo chat privado, y la interfaz
 * compartida la lee en dos sitios: el botón de la ficha (`PeerProfile.tsx:99`, que dice «Quitar de contactos» o
 * «Añadir a contactos» con esa clave) y el menú de la conversación (`App.tsx:1298`, con las dos etiquetas y su
 * confirmación). El contrato la declaraba desde hace rondas (`contract.ts:30`) y el andamio la modela (`preview.ts:3408`
 * marca a Sofía López como contacto), pero `mapTdChat` no la escribía nunca: en la pestaña publicada toda persona
 * aparecía como «no está en tu agenda», el botón ofrecía añadir siempre y el brazo de escritura respondía `false`
 * porque ya lo estaba (`web-operations.ts:1408-1409`). Un botón que se pinta para pedir lo que Telegram ya tiene.
 *
 * **Qué se prueba aquí.** Primero Android, que fija la forma del dato: booleano, siempre escrito, solo en privado.
 * Luego las dos pantallas que lo leen y el andamio que lo modela. Después las dos capas nuevas: la declaración en el
 * contrato compartido y la escritura en la proyección, con su guardia de tipo. Al final el viaje del dato: el aviso
 * `updateUser` que re-mapea la fila, que es lo que hace que la marca cambie sola después de escribir.
 *
 * **Qué se adaptó, que no es copiar.** Android puede mirar su caché de usuarios al tejer la fila porque reconstruye
 * el fotograma con cada cambio (`TdSession.java:361-364`); la web también, pero aquí la fila se re-mapea por el
 * mismo camino que la ronda ET abrió para la chapa de Premium (`tdlib.ts:1379`), así que la marca no necesita aviso
 * nuevo ni pregunta extra a Telegram. Y una diferencia real con el puente: `SafetySignals.java:86` usa
 * `isMutualContact` para su nota de seguridad, y `:104` no —la fila solo sabe de `isContact`—, así que la marca
 * recíproca sigue sin viajar, que es lo que Android enseña.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const java = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const foto = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const seña = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/SafetySignals.java');
const puente = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const tdlib = filas('../../api/src/telegram/tdlib.ts');
const brazo = filas('../../api/src/telegram/web-operations.ts');
const protocolo = filas('../../../packages/telegram/src/web-state.ts');
const contrato = filas('./contract.ts');
const app = filas('./App.tsx');
const ficha = filas('./PeerProfile.tsx');
const andamio = filas('./preview.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android escribe la marca en la fila privada', () => {
  it('el renglón del puente es un booleano, siempre', () => {
    linea(foto, 104, 'if(chat.type instanceof TdApi.ChatTypePrivate)');
    linea(foto, 104, 'data.put("isContact",privateUser!=null&&privateUser.isContact)');
  });
  it('la persona se saca del caché de la sesión, sin preguntar a Telegram', () => {
    linea(foto, 104, 'TdApi.User privateUser=session.user(((TdApi.ChatTypePrivate)chat.type).userId)');
    linea(foto, 104, 'addPremiumMark(data,privateUser,"premium","emojiStatus")');
  });
  it('la conversación secreta se decora con la chapa, pero no con la agenda', () => {
    // `:110-113`: el secreto entra por su propio bloque y solo llama a `addPremiumMark`; `isContact` queda del lado
    // del `ChatTypePrivate`, que es donde el puente lo escribe.
    linea(foto, 110, 'if(chat.type instanceof TdApi.ChatTypeSecret)');
    linea(foto, 113, 'addPremiumMark(data,session.user(peer.userId),"premium","emojiStatus")');
    expect(foto.slice(109, 115).join('\n'), 'el bloque secreto no nombra la agenda').not.toContain('isContact');
  });
  it('la nota de seguridad usa la recíproca y la fila no', () => {
    linea(seña, 86, 'if (!user.isContact && !user.isMutualContact) add(list, "notContact", "warn")');
    expect(foto[103], 'la fila mira solo `isContact`').not.toContain('isMutualContact');
  });
});

describe('La pantalla ya leía la clave antes de que existiera', () => {
  it('la ficha ofrece el quite con ella', () => {
    linea(ficha, 99, "chat.type==='private' && !chat.bot && chat.id!==ownId");
    linea(ficha, 99, 'changeContact(chat,!!chat.isContact)');
    linea(ficha, 99, "{chat.isContact?'Quitar de contactos':'Añadir a contactos'}");
  });
  it('el menú de la conversación decide la etiqueta y su confirmación', () => {
    linea(app, 1300, 'label={active.isContact?"Quitar de contactos":"Añadir a contactos"}');
    linea(app, 1300, 'onClick={()=>active.isContact?confirm("Quitar contacto"');
  });
  it('tras escribir, la ficha se remienda en memoria mientras llega el aviso', () => {
    linea(app, 782, 'showPeerProfile({...peer,isContact:!remove}');
  });
  it('el contrato del visitante la declara', () => {
    linea(contrato, 30, 'isContact?:boolean');
  });
  it('el andamio la modela en una fila y la remienda al escribir', () => {
    linea(andamio, 3408, "...(String(id)==='15'?{isContact:true}:{})");
    linea(andamio, 1382, 'if (!!chat.isContact === adding) return false;');
    linea(andamio, 1383, 'isContact: adding');
  });
});

describe('La web la proyecta', () => {
  it('el contrato compartido la declara con su renglón de Android', () => {
    linea(protocolo, 27, 'isContact?: boolean;');
    linea(protocolo, 27, 'NativeSnapshot.java:104');
  });
  it('la fila del fotograma sale del bloque web, sin lista intermedia', () => {
    linea(protocolo, 231, 'supported: true, inList: true, ...chat.web,');
  });
  it('el mapeo la escribe solo en una conversación privada', () => {
    const renglon = linea(tdlib, 465, "...(typeId === 'chatTypePrivate' ? { isContact: user?.is_contact === true } : {})");
    expect(renglon, 'la chapa de la persona sigue en el mismo renglón, antes que la marca').toContain('premium: true');
    // `user` es el perfil cacheado (`:373`); sin él la clave sale `false`, que es lo que Android pone, y no se
    // inventa una lectura de Telegram dentro del mapeo.
    linea(tdlib, 374, 'const user = userId ? lookup.user(userId) : undefined');
  });
  it('el tipo del chat es el que decide, no el número de persona', () => {
    // Un secreto también trae `user_id`, y `isPrivate` (`:375`) lo cuenta como privado: la marca va anclada al
    // `chatTypePrivate` exacto del puente, así que el secreto queda fuera como en Android.
    linea(tdlib, 371, "const userId = typeId === 'chatTypePrivate' || typeId === 'chatTypeSecret' ? idString(type.user_id) : ''");
    linea(tdlib, 376, 'const isPrivate = Boolean(userId)');
    expect(linea(tdlib, 465, "typeId === 'chatTypePrivate'")).not.toContain('isPrivate');
  });
});

describe('El viaje del dato', () => {
  it('la escritura ya existía y sabía negarse', () => {
    linea(brazo, 1424, 'const already = user.is_contact === true;');
    linea(brazo, 1425, "if (method === 'contacts.remove' ? !already : already) return false;");
    linea(puente, 1883, 'if(user.isContact){answer.ok(false);return;}');
  });
  it('el aviso de la persona re-mapea la fila, que es como cambia sola', () => {
    linea(java, 361, '} else if (object instanceof TdApi.UpdateUser) {');
    linea(java, 364, 'emit("chats"); emit("messages");');
    linea(tdlib, 1374, 'this.users.set(userId, update.user)');
    linea(tdlib, 1385, "if ((type._ === 'chatTypePrivate' || type._ === 'chatTypeSecret') && idString(type.user_id) === userId) { this.syncChat(chatId); touched = true; }");
    linea(tdlib, 1392, 'if (touched) this.pushState()');
  });
});

describe('ronda EV · las fichas', () => {
  const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda EV'), indiceDe(validacion, '### Despliegue de la ronda EU', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda EV web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda EV web · la marca de agenda en la fila privada');
    expect(cuenta(validacion, '### Despliegue de la ronda EV ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Despliegue de la ronda EV · la marca de agenda, subida al gateway');
    // Las secciones fechadas se leen de la más nueva a la más vieja, así que el viaje de EV va delante del de EU.
    expect(validacion.indexOf('### Despliegue de la ronda EV')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda EU'));
    expect(capas).toContain('la marca de agenda que la pestaña ya sabía leer (ronda EV)');
    expect(capas).toContain('Antes de EV, la ronda EU baja a la bandeja de programados');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha del viaje mide los dos archivos que subieron', () => {
    const bloques: [string, string, number, number][] = [
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 144_722],
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 284, 20_842],
    ];
    for (const [nombre, ruta, renglones, bytes] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramo = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramo, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramo, `${nombre} medido en bytes`).toContain(`**${numero(bytes)}**`);
      expect(tramo, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${bytes}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(readFileSync(new URL(ruta, import.meta.url)).length, `${nombre} conserva sus bytes`).toBeGreaterThanOrEqual(bytes);
    }
  });

  it('la ficha del viaje dice lo que no subió y por qué', () => {
    expect(viaje).toContain('{"files":55,"differences":[]}');
    expect(viaje).toContain('pre-deploy-EV-20261128-031017.zip');
    // La primera copia del contrato compartido: el comentario que obligó a subir la segunda.
    expect(viaje).toContain('**20.767**');
    expect(viaje).toContain('83184fb3de57dea90a1a6eef5fb86d89f3e4e440019f3aba89a0d360e0c31bf1');
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
  });
});
