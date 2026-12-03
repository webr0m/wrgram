import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda CY: el panel de historias compartido habla el idioma de Android en las tres capas.
 *
 * **Qué faltaba.** `NativeBridge.java:366-379` y `:429-433` resuelven cada orden de historia sobre dos mitades —el
 * chat del autor (`id`) y el número dentro de ese chat (`storyId`)—, escriben contra `story.posterChatId` y cierran
 * con las siete negativas del puente. El puente web leía `id` como número de historia, devolvía el cuerpo crudo de
 * TDLib donde `contract.ts:59` declara un `OpenStory` en camelCase, confundía las dos órdenes de lista (`GetChatActiveStories`
 * con `GetChatPostedToChatPageStories`) y respondía a `story.close` sin la marca de vista que Android guarda en
 * `openStoryViews` (`NativeBridge.java:64`, `:430`).
 *
 * **Qué se prueba aquí.** Las frases se leen del archivo java y no se copian en la prueba: si alguien cambia la
 * palabra en `NativeBridge.java`, esto se rompe en lugar de dejar la web contestando con la frase vieja. Lo mismo con
 * el orden de las claves del cuerpo abierto y con las cuatro palabras con las que `TdSession.java:1310-1317` nombra
 * al autor de una interacción.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const lineas = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const bridge = text(`${javaDir}NativeBridge.java`);
const sesion = text(`${javaDir}TdSession.java`);
const politica = text('../../api/src/telegram/web-extras.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const pantalla = text('./App.tsx');
const borde = text('../../edge/src/index.ts');

const count = (needle: string, hay: string): number => hay.split(needle).length - 1;
/** La frase con la que el puente despide una orden de historia, leída de su propia línea java. */
const negativa = (marker: string): string => {
  const fila = bridge.split(/\r?\n/).find(linea => linea.includes(marker) && /fail\("[^"]+"\)|IllegalArgumentException\("[^"]+"\)/.test(linea));
  if (!fila) throw new Error(`ninguna negativa del puente menciona ${marker}`);
  return /(?:fail|IllegalArgumentException)\("?([^"]*)"?\)/.exec(fila)![1];
};

describe('ronda CY · las siete negativas de historia son las del puente', () => {
  it('cada frase escrita en la política existe literalmente en su línea de Android', () => {
    const parejas: [string, string][] = [
      ['STORY_SECRET', 'chats secretos'],
      ['STORY_FORMAT', 'formato de historia todavía'],
      ['STORY_EDIT', 'no permite editar esta historia'],
      ['STORY_DELETE', 'no permite eliminar esta historia'],
      ['STORY_VISIBILITY', 'visibilidad de esta historia después de caducar'],
      ['STORY_REACTION_NONE', 'Elige una reacción'],
    ];
    for (const [nombre, marcador] of parejas) {
      const frase = negativa(marcador);
      expect(politica, `${nombre} cambió de palabra`).toContain(`export const ${nombre} = '${frase}';`);
    }
  });

  it('las cuatro restricciones salen de la misma línea java y en su orden', () => {
    const fila = bridge.split(/\r?\n/).find(linea => linea.includes('result.put("restriction"'))!;
    const frases = [...fila.matchAll(/"([^"]+)"/g)].map(cita => cita[1]).filter(frase => frase.endsWith('.'));
    expect(frases).toHaveLength(4);
    const bloque = politica.slice(indiceDe(politica, 'export const STORY_RESTRICTIONS'));
    let anterior = -1;
    for (const frase of frases) {
      const posicion = bloque.indexOf(`: '${frase}'`);
      expect(posicion, `la frase «${frase}» no está en la tabla`).toBeGreaterThan(anterior);
      anterior = posicion;
    }
  });

  it('el identificador de emoji personalizado se corta donde lo corta Android', () => {
    expect(politica).toContain('if (custom.length > 20 || !/^[0-9]{1,19}$/.test(custom)) return { error: STORY_BAD_EMOJI_ID };');
    expect(bridge).toContain('if(!custom.matches("[0-9]{1,19}"))throw new IllegalArgumentException();');
    expect(bridge).toContain('BridgePolicy.text(p,"customEmojiId",20)');
  });
});

describe('ronda CY · el cuerpo abierto y las dos mitades', () => {
  const orden = (() => {
    const fila = bridge.split(/\r?\n/).find(linea => linea.includes('openStoryViews.add(storyKey(chatId,storyId))'))!;
    return [...fila.matchAll(/"([a-z][A-Za-z]*)",(?:storyId|Long\.toString|caption|file|story\.)/g)].map(cita => cita[1]);
  })();

  it('Android abre la historia con diez claves', () => {
    expect(orden).toEqual(['id', 'chatId', 'posterChatId', 'caption', 'media', 'canEdit', 'canDelete', 'canToggleProfile', 'isPostedToChatPage', 'canArchive']);
  });

  it('la interfaz de la pantalla declara esas diez, en ese orden', () => {
    const fila = lineas('./contract.ts').find(linea => linea.startsWith('export interface OpenStory'))!;
    expect([...fila.matchAll(/([A-Za-z][A-Za-z0-9]*)\s*:/g)].map(cita => cita[1])).toEqual(orden);
  });

  it('el puente las escribe con esos mismos nombres y en esa fila', () => {
    const inicio = indiceDe(politica, 'export function storyOpenDto');
    const bloque = politica.slice(indiceDe(politica, 'return {', inicio), indiceDe(politica, '\n}', inicio, 'cierre'));
    const posiciones = orden.map(clave => bloque.search(new RegExp(`\\b${clave}\\b`)));
    for (const [indice, clave] of orden.entries()) {
      expect(posiciones[indice], `storyOpenDto no escribe ${clave}`).toBeGreaterThanOrEqual(0);
      if (indice > 0) expect(posiciones[indice] > posiciones[indice - 1], `${clave} fuera de orden`).toBe(true);
    }
  });

  it('la pantalla manda las dos mitades, y la escritura va contra el autor', () => {
    expect(pantalla).toContain("run<OpenStory>('story.open',{id:chat.id,storyId})");
    expect(pantalla).toContain("run<OpenStory>('message.story.open',{id:sharedMessageId})");
    expect(pantalla).toContain("run('story.close',{id:story.chatId,storyId:story.id})");
    expect(pantalla).toContain("run<boolean>('story.delete',{id:story.chatId,storyId:story.id})");
    expect(pantalla).toContain("run<StoryInteractions>('story.interactions',{id:story.chatId,storyId:story.id})");
    expect(pantalla).toContain("run<ActiveStory[]>('chat.stories',{id:chat.id,posted})");
    for (const brazo of ['story.delete', 'story.react', 'story.edit.caption', 'story.profile.toggle']) {
      const bloque = brazos.slice(indiceDe(brazos, `case '${brazo}':`), indiceDe(brazos, "case '", indiceDe(brazos, `case '${brazo}':`) + 1, 'cierre'));
      expect(bloque, `${brazo} escribe contra el chat pedido`).toContain('story.poster_chat_id ?? pair.chat');
    }
  });

  it('la historia compartida entra por el autor que escribió el mensaje', () => {
    // `NativeBridge.java:391`: `openStory(story.storyPosterChatId, story.storyId, answer)` — la fila del mensaje sólo
    // presta las dos cifras; el chat abierto queda fuera de la orden.
    expect(bridge).toContain('openStory(story.storyPosterChatId,story.storyId,answer);');
    expect(brazos).toContain('return openStoryValue(context, shared.chat, shared.story);');
  });
});

describe('ronda CY · la lista, la vista y el nombre del autor', () => {
  it('las dos listas de chat son las dos órdenes de TDLib, no una', () => {
    const bloque = brazos.slice(indiceDe(brazos, "case 'chat.stories':"), indiceDe(brazos, "case 'chat.boost.status':", 0, 'cierre'));
    expect(bloque).toContain("_: 'getChatPostedToChatPageStories', chat_id: Number(target), from_story_id: 0, limit: 30");
    expect(bloque).toContain("_: 'getChatActiveStories', chat_id: target");
    expect(bloque).toContain('invalid(STORY_SECRET)');
    expect(bridge).toContain('perform(new TdApi.GetChatPostedToChatPageStories(chat.id,0,30),answer,value->{');
  });

  it('cerrar sin la marca de vista no escribe nada', () => {
    expect(bridge).toContain('if(!openStoryViews.remove(key)){answer.ok(false);return;}');
    const bloque = brazos.slice(indiceDe(brazos, "case 'story.close':"), indiceDe(brazos, "case 'story.react':", 0, 'cierre'));
    expect(bloque).toContain('if (!context.storyViews?.delete(storyKey(pair.chat, pair.story))) return false;');
    expect(mapa).toContain('private readonly webStoryViews = new Set<string>();');
    expect(mapa).toContain('storyViews: this.webStoryViews,');
  });

  it('interacciones: cincuenta y sin preferir reenvíos, como pregunta Android', () => {
    expect(bridge).toContain('perform(new TdApi.GetStoryInteractions(storyId,query,contacts,false,reactions,offset,50),a,result->{');
    expect(brazos).toContain('prefer_forwards: false, prefer_with_reaction: boolean(params.reactions, false), offset, limit: 50');
    expect(bridge).toContain('perform(new TdApi.GetStoryAvailableReactions(20),a,available->{');
    expect(brazos).toContain("_: 'getStoryAvailableReactions', row_size: 20");
  });

  it('las cuatro palabras del autor son las de `TdSession.senderName`', () => {
    const cuerpo = sesion.slice(indiceDe(sesion, 'String senderName(TdApi.MessageSender sender)'));
    const palabras = [
      /if \(id == selfId\) return "([^"]+)";/,
      /return name == null \? "([^"]+)" : name;/,
      /return chat == null \? "([^"]+)" : chat\.title;/,
      /return "([^"]+)";\r?\n    \}/,
    ].map(expresion => expresion.exec(cuerpo)![1]);
    expect(politica).toContain(`self: '${palabras[0]}',`);
    expect(politica).toContain(`missingUser: '${palabras[1]}',`);
    expect(politica).toContain(`missingChat: '${palabras[2]}',`);
    expect(politica).toContain(`other: '${palabras[3]}',`);
    // El nombre ya no se rellena en la proyección: lo decide quien resuelve el autor, como en Android.
    expect(politica).toContain('name: nameOf(item?.actor_id),');
    expect(brazos).toContain('return (user ? storyUserName(user) : \'\') || STORY_ACTOR.missingUser;');
  });
});

describe('ronda CY · el registro de métodos', () => {
  const brazosStory = ['chat.stories', 'story.open', 'message.story.open', 'story.close', 'story.react', 'story.reactions', 'story.interactions', 'story.edit.caption', 'story.profile.toggle'];

  it('los nueve brazos entran por su nombre y una sola vez cada uno', () => {
    for (const method of brazosStory) {
      expect(count(`case '${method}':`, brazos), method).toBe(1);
      expect(count(`case '${method}': return session.webOperation(method, params);`, despacho), method).toBe(1);
    }
  });

  it('la cuenta que promete el borde es la lista real del puente', () => {
    const inicio = indiceDe(despacho, 'export const WEB_METHODS = [', 0, 'arranque'); // GD: la cota nacía de un `indexOf` sin guarda y el bloque podía empezar en el último carácter.
    const bloque = despacho.slice(inicio, indiceDe(despacho, '] as const;', inicio, 'cierre'));
    const metodos = [...bloque.matchAll(/'([^']+)'/g)].length;
    expect(borde).toContain(`const TG_METODOS = ${metodos};`);
    expect(metodos).toBeGreaterThanOrEqual(278);
  });
});
