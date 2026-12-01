import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TdlibSession, mapTdChat, type TdChatLookup } from './tdlib';
import type { LiveChat } from '@wrgram/telegram';
import type { TelegramWebConfig } from './config';

/**
 * Ronda III · los avisos de grupo. `mapTdChat` no lleva el supergrupo dentro de la fila: lo busca en la caché de
 * la sesión (`tdlib.ts:372`) y de ahí saca el tipo de chat, el puesto propio, si es foro y los permisos. Antes de
 * esta ronda, `updateSupergroup` escribía la caché y se quedaba tan ancho: la bandeja seguía pintando un canal
 * como grupo —y el cuadro de texto creyéndose habilitado— hasta que otro aviso del chat la tocaba. Aquí se mide
 * el repintado en las dos capas que lo consumen (la fila de la lista y el `canSend` del chat abierto) y se dejan
 * escritas las dos cosas que la ronda decidió no copiar de Android.
 */
const config: TelegramWebConfig = {
  apiId: 1, apiHash: 'a'.repeat(32), dataDir: '/tmp/wrgram-sin-apertura',
  secureCookies: false, sessionTtlMs: 60_000, authTtlMs: 10_000, maxSessions: 4, maxSessionsPerIp: 4,
  persist: false, dbKey: null,
};

const puente = readFileSync(fileURLToPath(new URL('./tdlib.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const renglon = (n: number) => puente.split('\n')[n - 1];

type Sombra = {
  meId: string;
  chats: Map<string, Record<string, unknown>>;
  supergroups: Map<string, Record<string, unknown>>;
  basicGroups: Map<string, Record<string, unknown>>;
  store: { upsertChat(chat: unknown): void; setActive(id: string): void };
  lookup(): TdChatLookup;
  onUpdate(update: Record<string, unknown>): void;
};

type Evento = { type: string; chatId?: string; messageIds?: number[] };
type Fila = { id: string; type: string; bot: boolean; isForum?: boolean; title: string };

const fila = (session: TdlibSession, id: string): Fila =>
  session.stateSnapshot().chats.find(chat => chat.id === id) as unknown as Fila;

function sesion(conChats: Record<string, unknown>[], activo?: string) {
  const session = new TdlibSession(config, 'hash');
  const sombra = session as unknown as Sombra;
  sombra.meId = '9';
  for (const chat of conChats) {
    sombra.chats.set(String(chat.id), chat);
    sombra.store.upsertChat(mapTdChat(chat, '9', sombra.lookup()));
  }
  sombra.store.setActive(activo ?? String(conChats[0]?.id ?? ''));
  const eventos: Evento[] = [];
  session.subscribe(event => eventos.push(event as unknown as Evento));
  /** La proyección completa, con las claves que no viajan en la fila (`canSendText`, `readOnlyReason`, `members`). */
  const live = (id: string) => mapTdChat(sombra.chats.get(id) as never, '9', sombra.lookup()) as LiveChat;
  return { session, sombra, eventos, live, canSend: () => session.stateSnapshot().canSend };
}

const superChat = (overrides: Record<string, unknown> = {}) => ({
  _: 'chat', id: '200', title: 'Obra',
  type: { _: 'chatTypeSupergroup', supergroup_id: '5', is_channel: false },
  permissions: { _: 'chatPermissions', can_send_basic_messages: true },
  positions: [{ _: 'chatPosition', list: { _: 'chatListMain' }, order: '10', is_pinned: false }],
  unread_count: 0, last_read_inbox_message_id: '0', last_read_outbox_message_id: '0', ...overrides,
});

const basicChat = (overrides: Record<string, unknown> = {}) => ({
  _: 'chat', id: '300', title: 'Familia',
  type: { _: 'chatTypeBasicGroup', basic_group_id: '7' },
  permissions: { _: 'chatPermissions', can_send_basic_messages: true },
  positions: [{ _: 'chatPosition', list: { _: 'chatListMain' }, order: '9', is_pinned: false }],
  unread_count: 0, last_read_inbox_message_id: '0', last_read_outbox_message_id: '0', ...overrides,
});

describe('ronda III · el aviso de supergrupo repinta la fila', () => {
  it('un grupo que Telegram anuncia como canal deja de pintarse como grupo', () => {
    const { session, sombra, eventos, live, canSend } = sesion([superChat()]);
    expect(fila(session, '200').type).toBe('group');
    expect(canSend()).toBe(true);
    sombra.onUpdate({ _: 'updateSupergroup', supergroup: { _: 'supergroup', id: 5, is_channel: true, member_count: 312, status: { _: 'chatMemberStatusMember' } } });
    expect(sombra.supergroups.get('5')?.is_channel).toBe(true);
    expect(eventos.map(evento => evento.type)).toEqual(['state']); // `TdSession.java:312` re-emite la lista; aquí sale un fotograma.
    expect(fila(session, '200').type).toBe('channel');
    expect(live('200').members).toBe('Canal de Telegram · solo lectura');
    expect(live('200').readOnlyReason).toBe('Los canales son de solo lectura en esta etapa.');
    expect(canSend()).toBe(false);
  });

  it('el puesto y el foro también entran por el aviso', () => {
    const { session, sombra, live, canSend } = sesion([superChat()]);
    sombra.onUpdate({ _: 'updateSupergroup', supergroup: { _: 'supergroup', id: 5, status: { _: 'chatMemberStatusRestricted', is_member: true, permissions: { _: 'chatPermissions', can_send_basic_messages: false } } } });
    expect(live('200').canSendText).toBe(false);
    expect(live('200').readOnlyReason).toBe('Telegram no permite escribir en esta conversación.');
    expect(canSend()).toBe(false);
    sombra.onUpdate({ _: 'updateSupergroup', supergroup: { _: 'supergroup', id: 5, is_forum: true, status: { _: 'chatMemberStatusAdministrator' } } });
    expect(fila(session, '200').isForum).toBe(true); // `NativeSnapshot.java:105`: la fila del foro es la que abre el panel de temas.
    expect(canSend()).toBe(true);
  });

  it('solo se repinta la fila que mira al grupo que cambió', () => {
    const { session, sombra, eventos } = sesion([
      superChat(),
      superChat({ id: '201', title: 'Otra obra', type: { _: 'chatTypeSupergroup', supergroup_id: '6', is_channel: false } }),
    ]);
    sombra.onUpdate({ _: 'updateSupergroup', supergroup: { _: 'supergroup', id: 5, is_channel: true } });
    expect(eventos.map(evento => evento.type)).toEqual(['state']);
    expect(fila(session, '200').type).toBe('channel');
    expect(fila(session, '201').type).toBe('group');
  });

  it('un aviso sin identificador de grupo no fabrica fotograma', () => {
    const { sombra, eventos } = sesion([superChat()]);
    sombra.onUpdate({ _: 'updateSupergroup', supergroup: { _: 'supergroup' } });
    sombra.onUpdate({ _: 'updateSupergroup' });
    expect(eventos).toEqual([]);
    expect(sombra.supergroups.size).toBe(0);
  });
});

describe('ronda III · el aviso de grupo básico', () => {
  it('un grupo básico inactivo pasa a no disponible en la bandeja', () => {
    const { session, sombra, eventos, live, canSend } = sesion([basicChat()]);
    expect(live('300').readOnlyReason).toBeUndefined();
    sombra.onUpdate({ _: 'updateBasicGroup', basic_group: { _: 'basicGroup', id: 7, is_active: false, member_count: 3, status: { _: 'chatMemberStatusMember' } } });
    expect(sombra.basicGroups.get('7')?.is_active).toBe(false);
    expect(eventos.map(evento => evento.type)).toEqual(['state']);
    expect(fila(session, '300').type).toBe('group');
    expect(live('300').readOnlyReason).toBe('Esta conversación no está disponible para tu cuenta.');
    expect(canSend()).toBe(false);
  });

  it('el puesto que da el grupo básico manda sobre los permisos del chat', () => {
    const { sombra, live } = sesion([basicChat()]);
    sombra.onUpdate({ _: 'updateBasicGroup', basic_group: { _: 'basicGroup', id: 7, is_active: true, member_count: 4, status: { _: 'chatMemberStatusLeft' } } });
    expect(live('300').readOnlyReason).toBe('Esta conversación no está disponible para tu cuenta.');
    expect(live('300').canSendText).toBe(false);
  });
});

describe('ronda III · lo que se mide y no se copia', () => {
  const android = readFileSync(fileURLToPath(new URL('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java', import.meta.url)), 'utf8').split('\n');

  it('Android re-emite la lista con cada supergrupo y el puente ya hace su parte', () => {
    expect(android[311]).toContain('supergroups.put(group.id,group)');
    expect(android[311]).toContain('emit("chats")');
    expect(puente).toContain('this.repaintGroupRows');
  });

  it('Android no oye el grupo básico: esa regla del puente es propia de la web', () => {
    expect(android.join('\n')).not.toContain('UpdateBasicGroup');
    expect(puente).toContain("this.repaintGroupRows('basic'");
  });

  it('el borrado no mira `is_permanent` en el puente, y eso es decisión tomada', () => {
    // `TdSession.java:498` solo quita la fila de su ventana cuando el aviso dice que el borrado es definitivo.
    // Android puede permitírselo porque su ventana se reconstruye desde cero y un borrado temporal le llega luego
    // como `updateMessageContent`; el puente no sabe pintar una fila «borrada» —un contenido que no reconoce sale
    // como «Contenido no compatible todavía.»—, así que quitar la fila siempre es lo honesto. Se mide y se anota,
    // no se copia.
    expect(android[497]).toContain('if (value.isPermanent)');
    expect(puente).not.toContain('is_permanent');
    const { sombra, eventos } = sesion([superChat()]);
    sombra.onUpdate({ _: 'updateDeleteMessages', chat_id: '200', message_ids: ['7', '8'], is_permanent: false });
    expect(eventos[0]).toMatchObject({ type: 'deleted', chatId: '200', messageIds: [7, 8] });
  });
});

describe('ronda III · la documentación, medida contra el archivo que describe', () => {
  const torre = readFileSync(fileURLToPath(new URL('../../../../docs/web-tdlib.md', import.meta.url)), 'utf8');
  const plan = readFileSync(fileURLToPath(new URL('../../../../docs/superpowers/plans/2026-11-25-web-parity.md', import.meta.url)), 'utf8');
  const valid = readFileSync(fileURLToPath(new URL('../../../../docs/validation.md', import.meta.url)), 'utf8');

  it('la torre cuenta el repintado y le cede el turno a la ronda anterior', () => {
    expect(torre).toContain('Antes de IV, el bloque más reciente sube al gateway el repintado de la fila cuando cambia el grupo al que mira (ronda III).');
    expect(torre).toContain('Antes de II, el bloque más reciente no toca el gateway: la criba barre el árbol (ronda II).');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(valid).toContain('### Ronda III web · los avisos de grupo repintan su fila · 28 de noviembre de 2026');
    expect(valid).toContain('### Despliegue de la ronda III · el repintado sube al gateway · 28 de noviembre de 2026');
  });

  it('las dos fichas están donde se leen, sin duplicado y en su orden', () => {
    const veces = (aguja: string) => valid.split(aguja).length - 1;
    expect(veces('### Ronda III web ·'), 'la ficha de la ronda').toBe(1);
    expect(veces('### Despliegue de la ronda III ·'), 'la ficha del viaje').toBe(1);
    expect(valid.indexOf('### Ronda II web')).toBeLessThan(valid.indexOf('### Ronda III web'));
    expect(valid.indexOf('### Ronda III web')).toBeLessThan(valid.indexOf('### Despliegue de la ronda III'));
    // Importa el ` ·` del final: `### Despliegue de la ronda II` sin él también casa con el encabezado de `III`.
    expect(valid.indexOf('### Despliegue de la ronda III')).toBeLessThan(valid.indexOf('### Despliegue de la ronda II ·'));
    expect(valid.indexOf('### Despliegue de la ronda II ·')).toBeLessThan(valid.indexOf('### Despliegue de la ronda HH'));
  });

  it('la cita de `mapTdChat` cae sobre la función que hay hoy en el archivo', () => {
    const citas = [...torre.matchAll(/`mapTdChat` \(`tdlib\.ts:(\d+)-(\d+)`\)/g)];
    expect(citas).toHaveLength(1); // Una sola cita del mapa: si la ficha duplica el rango, esto deja de ser verde.
    expect(renglon(Number(citas[0][1]))).toContain('export function mapTdChat');
    expect(renglon(Number(citas[0][2]))).toBe('}');
  });

  it('los renglones del mapa que nombra la ficha son los que la ficha dice', () => {
    // La ficha cita los renglones donde `mapTdChat` mira el grupo; cada aguja es el campo nombrado junto a ella.
    for (const [n, aguja] of [[372, 'lookup.supergroup(supergroupId)'], [374, 'lookup.basicGroup(basicGroupId)'], [378, 'is_channel'],
      [382, 'supergroup?.status ?? basicGroup?.status'], [387, 'basicGroup.is_active'], [389, 'is_forum'], [390, 'is_direct_messages_group'], [391, 'supergroup.status?.permissions']] as const) {
      expect(renglon(n)).toContain(aguja);
    }
    expect(torre).toContain('el supergrupo en `:372` y el básico en `:374`');
    expect(torre).toContain('el grupo básico también se lee en `:387`');
  });

  it('el brazo y el repintado que describe la ficha siguen en su renglón', () => {
    expect(renglon(1390)).toContain("case 'updateBasicGroup'");
    expect(renglon(1392)).toContain("repaintGroupRows('basic'");
    expect(renglon(1394)).toContain("case 'updateSupergroup'");
    expect(renglon(1396)).toContain("repaintGroupRows('super'");
    expect(renglon(1464)).toContain('private repaintGroupRows');
    expect(renglon(1407)).toContain("case 'updateDeleteMessages'");
    expect(renglon(194)).toContain("'Contenido no compatible todavía.'");
    expect(torre).toContain('`repaintGroupRows` (`tdlib.ts:1464-1473`)');
    expect(torre).toContain('el `Contenido no compatible todavía.` de `tdlib.ts:194`');
    // Los dos avisos que la ficha dice que no tienen brazo: medidos en el archivo, no de memoria.
    // FR: uno de los dos ya lo tiene. El del fondo por defecto de la cuenta baja en `tdlib.ts:1434`, así que la
    // aguja deja de medir su ausencia y mide su presencia; la otra sigue midiendo lo que midió la III.
    expect(puente).toContain("case 'updateDefaultBackground': this.backgrounds().note(update);");
    expect(puente).not.toContain('updateChatMessageAutoDeleteTime');
    expect(torre).toContain('cero apariciones de los dos nombres en `tdlib.ts`'); // la frase se queda en su párrafo histórico de la III
  });
});
