import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LIVE_NOT_SHARING, LOCATION_GONE, LOCATION_PROTECTED, MAPS_BASE, STORY_ACTOR, STORY_BAD_EMOJI_ID, STORY_DELETE,
  STORY_EDIT, STORY_FORMAT, STORY_GONE, STORY_REACTION_NONE, STORY_RESTRICTIONS, STORY_SECRET, STORY_VISIBILITY,
  extrasTemporary, liveStopError, locationOpenLink, mapsUrl, messageCoordinates, messageExtra, sharedStoryTarget,
  storyCaption, storyKey, storyMedia, storyReactionType, validLocation,
} from './web-extras'; import { WEB_DOC_LIMIT, WEB_IMAGE_LIMIT } from '@wrgram/telegram'; // FI: los dos techos que la proyección del vídeo y de su carátula se llevan puestos.

/**
 * La política de las tarjetas de contenido, medida contra lo que escribe el puente de Android. Las frases se leen
 * del archivo java y no se copian aquí: si alguien cambia la palabra en `NativeBridge.java`, esta prueba se rompe
 * en lugar de dejar la web contestando con la frase vieja.
 */
const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const bridge = java('NativeBridge.java');
const extras = java('MessageExtras.java');
const policy = java('LiveLocationPolicy.java');
const session = java('TdSession.java');
const person = java('PersonName.java');

/** La fila de Telegram con la que trabajan los tres brazos. */
const live = (over: Record<string, any> = {}): Record<string, any> => ({
  _: 'message', id: 7, chat_id: '100', date: 1_700_000_000, is_outgoing: true, can_be_saved: true,
  content: { _: 'messageLiveLocation', expires_in: 120, location: { location: { latitude: 40.4168, longitude: -3.7038 }, live_period: 900 } }, ...over,
});
const chat = (over: Record<string, any> = {}): Record<string, any> => ({ _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, ...over });

describe('las cuatro frases y la dirección del mapa son las de Android', () => {
  it('cada frase existe literalmente en su archivo', () => {
    expect(bridge).toContain(`answer.fail("${LOCATION_PROTECTED}")`);
    expect(bridge).toContain(`answer.fail("${LOCATION_GONE}")`);
    expect(bridge).toContain(`answer.fail("${STORY_GONE}")`);
    expect(policy).toContain(`NOT_SHARING = "${LIVE_NOT_SHARING}"`);
    expect(bridge).toContain(`"${MAPS_BASE}"+point`);
  });

  it('el orden de la dirección es latitud,longitud, como lo arma `NativeBridge.java:424`', () => {
    expect(mapsUrl({ latitude: 40.4168, longitude: -3.7038 })).toBe(`${MAPS_BASE}40.4168,-3.7038`);
    expect(bridge).toContain('String point=location.latitude+","+location.longitude;');
  });

  it('la coordenada sale del contenido venga por venga, igual que `MessageExtras.coordinates`', () => {
    expect(messageCoordinates({ _: 'messageLocation', location: { latitude: 1, longitude: 2 } })).toEqual({ latitude: 1, longitude: 2 });
    expect(messageCoordinates({ _: 'messageVenue', venue: { location: { latitude: 3, longitude: 4 } } })).toEqual({ latitude: 3, longitude: 4 });
    expect(messageCoordinates({ _: 'messageLiveLocation', location: { location: { latitude: 5, longitude: 6 } } })).toEqual({ latitude: 5, longitude: 6 });
    expect(messageCoordinates({ _: 'messageVenue' })).toBeNull();
    expect(messageCoordinates({ _: 'messageText' })).toBeNull();
    expect(messageCoordinates(undefined)).toBeNull();
    expect(extras).toContain('static TdApi.Location coordinates(TdApi.MessageContent content)');
  });

  it('el rango admitido es el de `MessageExtras.validLocation`, con los extremos dentro', () => {
    expect(extras).toContain('Math.abs(value.latitude) <= 90 && Math.abs(value.longitude) <= 180');
    for (const point of [{ latitude: 90, longitude: 180 }, { latitude: -90, longitude: -180 }, { latitude: 0, longitude: 0 }]) expect(validLocation(point), JSON.stringify(point)).toBe(true);
    for (const point of [{ latitude: 90.1, longitude: 0 }, { latitude: 0, longitude: 181 }, { latitude: NaN, longitude: 0 }, { latitude: Infinity, longitude: 0 }, null, undefined, {}]) {
      expect(validLocation(point), JSON.stringify(point)).toBe(false);
    }
  });
});

describe('abrir la ubicación: las dos negativas en el orden de Android', () => {
  it('devuelve la dirección cuando el chat deja salir', () => {
    expect(locationOpenLink(live(), chat())).toEqual({ url: `${MAPS_BASE}40.4168,-3.7038` });
    expect(locationOpenLink({ content: { _: 'messageLocation', location: { latitude: 1, longitude: 2 } } }, chat())).toEqual({ url: `${MAPS_BASE}1,2` });
  });

  it.each([
    ['el chat está protegido', chat({ has_protected_content: true })],
    ['es una conversación secreta', chat({ type: { _: 'chatTypeSecret' } })],
  ])('cierra la salida cuando %s', (_, fila) => {
    expect(locationOpenLink(live(), fila)).toEqual({ error: LOCATION_PROTECTED });
  });

  it.each([
    ['se autodestruye', live({ self_destruct_type: {} })],
    ['es efímero', live({ ephemeral_content: {} })],
    ['Telegram niega guardarlo', live({ can_be_saved: false })],
  ])('la guarda del mensaje %s manda sobre el chat abierto', (_, mensaje) => {
    expect(locationOpenLink(mensaje, chat())).toEqual({ error: LOCATION_PROTECTED });
  });

  it('sin chat no hay con qué comprobar la protección', () => {
    expect(locationOpenLink(live(), undefined)).toEqual({ error: LOCATION_PROTECTED });
  });

  it('la coordenada imposible se niega después, no antes', () => {
    expect(locationOpenLink(live({ content: { _: 'messageLocation', location: { latitude: 200, longitude: 0 } } }), chat())).toEqual({ error: LOCATION_GONE });
    expect(locationOpenLink(live({ content: { _: 'messageText' } }), chat())).toEqual({ error: LOCATION_GONE });
    // Las dos guardas se respetan en el orden del puente: protegido y sin coordenada gana la protección.
    expect(locationOpenLink(live({ can_be_saved: false, content: { _: 'messageText' } }), chat())).toEqual({ error: LOCATION_PROTECTED });
  });

  it('lo temporal no pinta tarjeta, como `MessageExtras.temporary`', () => {
    expect(extras).toContain('return message.selfDestructType != null || message.ephemeralContent != null;');
    expect(extrasTemporary(live({ self_destruct_type: {} }))).toBe(true);
    expect(extrasTemporary(live())).toBe(false);
    expect(messageExtra(live({ ephemeral_content: {} }), chat())).toBeUndefined();
  });
});

describe('apagar la ubicación en directo', () => {
  it('solo se apaga lo propio, vivo y del chat abierto', () => {
    expect(liveStopError(live(), true)).toBe('');
  });

  it.each([
    ['no hay fila', undefined],
    ['el contenido ya no es una ubicación', live({ content: { _: 'messageText' } })],
    ['el mensaje es recibido', live({ is_outgoing: false })],
  ])('%s se responde con la frase de no estar compartiendo', (_, mensaje) => {
    expect(liveStopError(mensaje, true)).toBe(LIVE_NOT_SHARING);
  });

  it('otra conversación abierta no es la que promete el botón', () => {
    expect(liveStopError(live(), false)).toBe(LIVE_NOT_SHARING);
  });

  it('el tiempo agotado se niega aparte', () => {
    expect(liveStopError(live({ content: { _: 'messageLiveLocation', expires_in: 0, location: live().content.location } }), true)).toBe(LOCATION_GONE);
    expect(bridge).toContain('if(((TdApi.MessageLiveLocation)message.content).expiresIn<=0){a.fail("La ubicación ya no está disponible.");return;}');
  });
});

describe('la tarjeta proyectada, contenido por contenido', () => {
  it('la ubicación en vivo trae su expiry y su botón de apagar', () => {
    expect(messageExtra(live(), chat())).toEqual({
      kind: 'location', title: 'Ubicación en vivo', address: '', canOpen: true, live: true,
      latitude: 40.4168, longitude: -3.7038, expiresAt: 1_700_000_900, canStop: true,
    });
    expect(extras).toContain('long expiresAt = live.expiresIn <= 0 || live.location == null ? 0 : (long) message.date + live.location.livePeriod;');
  });

  it('lo recibido no puede apagar, y lo agotado se queda sin fecha', () => {
    expect(messageExtra(live({ is_outgoing: false }), chat())).toMatchObject({ canStop: false, expiresAt: 1_700_000_900 });
    const apagada = messageExtra(live({ content: { _: 'messageLiveLocation', expires_in: 0, location: live().content.location } }), chat());
    expect(apagada).toMatchObject({ live: true, expiresAt: 0, canStop: false });
  });

  it('la ubicación normal no es en vivo', () => {
    expect(messageExtra({ content: { _: 'messageLocation', location: { latitude: 1, longitude: 2 } } }, chat()))
      .toEqual({ kind: 'location', title: 'Ubicación', address: '', canOpen: true, latitude: 1, longitude: 2 });
  });

  it('el lugar trae su título y su dirección, y sin lugar no se abre', () => {
    expect(messageExtra({ content: { _: 'messageVenue', venue: { title: 'El taller', address: 'Gran Vía 28', location: { latitude: 3, longitude: 4 } } } }, chat()))
      .toEqual({ kind: 'location', title: 'El taller', address: 'Gran Vía 28', canOpen: true, latitude: 3, longitude: 4 });
    expect(messageExtra({ content: { _: 'messageVenue' } }, chat())).toEqual({ kind: 'location', title: 'Lugar', address: '', canOpen: false });
    // El título en blanco cae en la palabra de respaldo; el espacio suelto cuenta como vacío, como `isBlank()`.
    expect(messageExtra({ content: { _: 'messageVenue', venue: { title: '   ', address: '   ', location: { latitude: 1, longitude: 1 } } } }, chat()))
      .toMatchObject({ title: 'Lugar', address: '' });
  });

  it('una coordenada fuera de rango dibuja la tarjeta sin coordenadas', () => {
    expect(messageExtra({ content: { _: 'messageLocation', location: { latitude: 120, longitude: 0 } } }, chat()))
      .toEqual({ kind: 'location', title: 'Ubicación', address: '', canOpen: true });
  });

  it('el contacto trae nombre, teléfono y usuario, y se copia salvo protección', () => {
    expect(messageExtra({ content: { _: 'messageContact', contact: { first_name: 'Ana', last_name: 'Pérez', phone_number: '+34600000000', user_id: '9' } } }, chat()))
      .toEqual({ kind: 'contact', name: 'Ana Pérez', phone: '+34600000000', userId: '9', canCopy: true });
    expect(messageExtra({ content: { _: 'messageContact', contact: { first_name: 'Ana' } } }, chat({ has_protected_content: true })))
      .toEqual({ kind: 'contact', name: 'Ana', phone: '', userId: '', canCopy: false });
    expect(messageExtra({ content: { _: 'messageContact' } }, chat())).toMatchObject({ name: 'Contacto', canCopy: true });
  });

  it('la historia compartida solo dice si fue mención', () => {
    expect(messageExtra({ content: { _: 'messageStory', via_mention: true } }, chat())).toEqual({ kind: 'story', mention: true });
    expect(messageExtra({ content: { _: 'messageStory' } }, chat())).toEqual({ kind: 'story', mention: false });
  });

  it('el dado y el juego no se inventan sin su estado', () => {
    for (const content of [{ _: 'messageDice', emoji: '🎲', value: 3 }, { _: 'messageGame', game: { title: 'Juego' } }, { _: 'messageText' }]) {
      expect(messageExtra({ content }, chat()), content._).toBeUndefined();
    }
  });

  it('sin mensaje no hay tarjeta', () => {
    expect(messageExtra(undefined, chat())).toBeUndefined();
  });
});

describe('ronda CY · las frases y las palabras del autor, medidas en el java', () => {
  it('cada negativa de historia existe literalmente en su línea', () => {
    expect(bridge).toContain(`answer.fail("${STORY_SECRET}")`);
    expect(bridge).toContain(`answer.fail("${STORY_FORMAT}")`);
    expect(bridge).toContain(`answer.fail("${STORY_EDIT}")`);
    expect(bridge).toContain(`answer.fail("${STORY_DELETE}")`);
    expect(bridge).toContain(`answer.fail("${STORY_VISIBILITY}")`);
    expect(bridge).toContain(`throw new IllegalArgumentException("${STORY_REACTION_NONE}")`);
  });

  it('las cuatro restricciones viajan en el mismo orden de lectura', () => {
    for (const frase of Object.values(STORY_RESTRICTIONS)) expect(bridge, frase).toContain(`"${frase}"`);
    expect(bridge).toContain('ReactionUnavailabilityReasonAnonymousAdministrator?"Los administradores anónimos no pueden reaccionar.":available.unavailabilityReason instanceof TdApi.ReactionUnavailabilityReasonGuest');
  });

  it('el identificador personalizado se corta donde lo corta Android', () => {
    // `NativeBridge.java:282` tira un `IllegalArgumentException` pelado; la web presta la cadena con la que `id`
    // rechaza un identificador escrito a mano, que es lo que el visitante lee.
    expect(bridge).toContain('BridgePolicy.text(p,"customEmojiId",20)');
    expect(bridge).toContain('if(!custom.matches("[0-9]{1,19}"))throw new IllegalArgumentException();');
    expect(bridge).toContain('BridgePolicy.text(p,"emoji",32)');
    expect(storyReactionType({ customEmojiId: '123' })).toEqual({ type: { _: 'reactionTypeCustomEmoji', custom_emoji_id: '123' } });
    expect(storyReactionType({ customEmojiId: '1'.repeat(20) })).toEqual({ error: STORY_BAD_EMOJI_ID });
    expect(storyReactionType({ emoji: 'x'.repeat(40) })).toEqual({ type: { _: 'reactionTypeEmoji', emoji: 'x'.repeat(32) } });
    expect(storyReactionType({ remove: true })).toEqual({ type: null });
  });

  it('el nombre del autor sale de las cuatro palabras de `TdSession.java:1310-1317`', () => {
    expect(session).toContain('if (id == selfId) return "Tú";');
    expect(session).toContain('String name = PersonName.of(user); return name == null ? "Usuario de Telegram" : name;');
    expect(session).toContain('return chat == null ? "Conversación" : chat.title;');
    expect(session).toContain('return "Telegram";');
    expect(STORY_ACTOR).toEqual({ self: 'Tú', missingUser: 'Usuario de Telegram', missingChat: 'Conversación', other: 'Telegram' });
  });

  it('el respaldo del nombre es el usuario público, recortado a noventa', () => {
    expect(person).toContain('NativeSnapshot.limit(join(user.firstName, user.lastName), 90)');
    expect(person).toContain('return username == null ? null : NativeSnapshot.limit("@" + username, 90)');
  });

  it('la pareja de vista es chat e historia, y la lista la guarda el puente', () => {
    expect(bridge).toContain('private static String storyKey(long chatId,int storyId){return chatId+":"+storyId;}');
    expect(bridge).toContain('private final Set<String> openStoryViews=new HashSet<>();');
    expect(bridge).toContain('if(!openStoryViews.remove(key)){answer.ok(false);return;}');
    expect(storyKey('100', 41)).toBe('100:41');
  });

  it('el pie de la historia se corta en mil, como el del puente', () => {
    expect(bridge).toContain('NativeSnapshot.limit(story.caption.text,1000)');
    expect(storyCaption({ caption: { text: 'x'.repeat(1_500) } })).toHaveLength(1_001); // HH: `NativeBridge.java:429` cierra el pie con el punto de `NativeSnapshot.limit`.
    expect(storyCaption(undefined)).toBe('');
  });

  it('la pareja del mensaje compartido son el autor y el número', () => {
    expect(sharedStoryTarget({ content: { _: 'messageStory', story_poster_chat_id: '300', story_id: 41 } })).toEqual({ chat: '300', story: 41 });
    for (const mensaje of [undefined, { content: { _: 'messageText' } }, { content: { _: 'messageStory', story_id: 41 } }, { content: { _: 'messageStory', story_poster_chat_id: '300' } }]) {
      expect(sharedStoryTarget(mensaje), JSON.stringify(mensaje)).toEqual({ error: STORY_GONE });
    }
    expect(sharedStoryTarget({ self_destruct_type: 'x', content: { _: 'messageStory', story_poster_chat_id: '300', story_id: 41 } })).toEqual({ error: STORY_GONE });
  });

  it('el vídeo de una historia se proyecta como documento, con el mime que fija el puente', () => {
    // FI: `NativeSnapshot.java:426` no lee el mime que Telegram anuncia, registra el `StoryVideo` como `video/mp4` y
    // clase `video`. Anunciado así, `/media/:id` lo baja por el brazo de archivo (`tdlib.ts:2163`, `docInfo`→`stream`),
    // que es el único que no le pide a los bytes la firma de una imagen y por tanto el único que no devuelve 415.
    expect(java('NativeSnapshot.java')).toContain('else if(story.content instanceof TdApi.StoryContentVideo){TdApi.StoryVideo video=((TdApi.StoryContentVideo)story.content).video;if(video!=null&&video.video!=null)value=preview(media.register(video.video,"video/mp4","video","Video de historia"),video.thumbnail,video.minithumbnail);}');
    expect(storyMedia({ content: { _: 'storyContentVideo', video: { duration: 12, video: { _: 'file', id: 601, size: 4_000_000, local: { is_downloading_completed: true } } } } }))
      .toEqual({ id: 601, ready: true, mime: 'video/mp4', kind: 'video', name: 'Video de historia', size: 4_000_000, downloadLimit: WEB_DOC_LIMIT });
  });

  it('la carátula y el fotograma del vídeo viajan con su archivo, como `preview`', () => {
    // `NativeSnapshot.java:427` protege el id del vídeo y el de su carátula; en la web los dos los registro yo con el
    // mismo `publishImages`, que baja hasta `media.thumbnail` (`web-images.ts:415`), así que la pantalla no pide nada.
    const media = storyMedia({ content: { _: 'storyContentVideo', video: { video: { _: 'file', id: 601 }, thumbnail: { format: { _: 'thumbnailFormatJpeg' }, width: 320, height: 568, file: { _: 'file', id: 602 } }, minithumbnail: { width: 40, height: 71, data: 'AQID' } } } });
    expect(media).toMatchObject({ id: 601, thumbnail: { id: 602, kind: 'image', mime: 'image/jpeg', name: 'Miniatura', width: 320, height: 568, downloadLimit: WEB_IMAGE_LIMIT }, minithumbnail: 'data:image/jpeg;base64,AQID' });
    expect(java('NativeSnapshot.java')).toContain('if(value!=null){media.protect(value.getInt("id"));JSONObject thumb=value.optJSONObject("thumbnail");if(thumb!=null)media.protect(thumb.getInt("id"));}return value;');
  });

  it('la tercera forma de `storyContent` y el vídeo sin archivo siguen negándose', () => {
    // `NativeBridge.java:429` sigue teniendo su frase para cuando `storyMedia` sale nulo, y así llega: lo
    // incompatible y lo que aún no tiene `File` no se inventan.
    expect(bridge).toContain('JSONObject file=dto.storyMedia(story);if(file==null){answer.fail("Este formato de historia todavía no está disponible.");return;}');
    expect(storyMedia({ content: { _: 'storyContentUnsupported' } })).toBeUndefined();
    expect(storyMedia({ content: { _: 'storyContentVideo', video: { video: { _: 'file', id: 0 } } } })).toBeUndefined();
    expect(storyMedia(undefined)).toBeUndefined();
  });
});
