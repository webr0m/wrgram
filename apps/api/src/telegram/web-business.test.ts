import { describe, expect, it } from 'vitest';
import {
  BUSINESS_INTERVALS, BUSINESS_TEXT, INACTIVITY_DAYS, RIGHT_KEYS, awaySchedule, botRights, businessBotDto,
  businessLinkDto, businessProfileDto, businessText, inactivityDays, openingHours, quickAddText,
  quickMessagesDto, quickName, quickRepliesDto, quickTextEditable, recipientsDto, recipientsInput, requiredText,
  rightsDto, shortcutDto,
} from './web-business';
import { TelegramGatewayError } from './tdlib';

describe('los textos que pone la persona', () => {
  it('un campo ausente se lee vacío y uno que se pasa se rechaza nombrándolo', () => {
    expect(businessText(undefined, 64, 'El título')).toBe('');
    expect(businessText(null, 64, 'El título')).toBe('');
    expect(businessText('Hola', 64, 'El título')).toBe('Hola');
    expect(() => businessText('x'.repeat(65), 64, 'El título')).toThrow('El título no puede superar 64 caracteres.');
    expect(() => businessText(42, 64, 'El título')).toThrow(TelegramGatewayError);
  });
  it('el texto obligatorio no admite ausencia ni exceso', () => {
    expect(requiredText('', 256)).toBe('');
    expect(() => requiredText(undefined, 256)).toThrow('Invalid text');
    expect(() => requiredText('x'.repeat(BUSINESS_TEXT + 1), BUSINESS_TEXT)).toThrow('Invalid text');
    expect(() => requiredText(7, 256)).toThrow('Invalid text');
  });
  it('el nombre del atajo va entre uno y treinta y dos, sin espacios de sobra', () => {
    expect(quickName('  Precio  ')).toBe('Precio');
    for (const bad of ['', '   ', undefined, 12, 'x'.repeat(33)]) expect(() => quickName(bad)).toThrow(/entre 1 y 32/);
  });
  it('el texto del primer mensaje no puede llegar vacío', () => {
    expect(quickAddText('Hola')).toBe('Hola');
    expect(() => quickAddText('   ')).toThrow('La respuesta rápida necesita un texto.');
    expect(() => quickAddText(undefined)).toThrow('Invalid text');
  });
});

describe('los destinatarios y el horario', () => {
  it('las cuatro casillas viajan con las demás apagadas', () => {
    expect(recipientsInput({ existing: true })).toMatchObject({
      _: 'businessRecipients', select_existing_chats: true, select_new_chats: false,
      select_contacts: false, select_non_contacts: false, exclude_selected: false,
    });
    expect(recipientsInput(undefined).select_contacts).toBe(false);
    expect(recipientsInput({ contacts: 'sí' }).select_contacts).toBe(false);
  });
  it('la vuelta dice lo mismo con el nombre de la interfaz', () => {
    expect(recipientsDto(undefined)).toEqual({});
    const on = { select_existing_chats: true, select_new_chats: false, select_contacts: true, select_non_contacts: false };
    expect(recipientsDto(on)).toEqual({ existing: true, newChats: false, contacts: true, nonContacts: false });
    expect(recipientsDto({})['existing']).toBe(false);
  });
  it('la ausencia siempre tiene un horario, aunque nadie lo elija', () => {
    expect(awaySchedule({})).toEqual({ _: 'businessAwayMessageScheduleAlways' });
    expect(awaySchedule({ schedule: 'outside' })).toEqual({ _: 'businessAwayMessageScheduleOutsideOfOpeningHours' });
    expect(awaySchedule({ schedule: 'nonsense' })).toEqual({ _: 'businessAwayMessageScheduleAlways' });
    expect(awaySchedule({ schedule: 'custom', startDate: 100, endDate: 200 })).toEqual({ _: 'businessAwayMessageScheduleCustom', start_date: 100, end_date: 200 });
  });
  it('un periodo personalizado necesita sus dos fechas en orden', () => {
    for (const bad of [{}, { startDate: 100 }, { startDate: 100, endDate: 100 }, { startDate: 100, endDate: 50 }, { startDate: -1, endDate: 5 }]) {
      expect(() => awaySchedule({ schedule: 'custom', ...bad })).toThrow('La fecha de fin debe ser posterior a la de inicio.');
    }
  });
  it('los tramos del horario caben dentro de la semana', () => {
    expect(openingHours([{ startMinute: 0, endMinute: 60 }])).toEqual([{ _: 'businessOpeningHoursInterval', start_minute: 0, end_minute: 60 }]);
    expect(openingHours([])).toEqual([]);
    expect(() => openingHours(undefined)).toThrow('Falta la lista de horarios.');
    expect(() => openingHours([{ startMinute: 0, endMinute: 0 }])).toThrow(/dentro de la semana/);
    expect(() => openingHours([{ startMinute: 10, endMinute: 5 }])).toThrow(/dentro de la semana/);
    expect(() => openingHours([{ startMinute: 0, endMinute: 10_081 }])).toThrow(/dentro de la semana/);
    expect(() => openingHours([{ startMinute: -1, endMinute: 5 }])).toThrow(/dentro de la semana/);
    expect(() => openingHours('no')).toThrow('Falta la lista de horarios.');
    expect(() => openingHours(Array.from({ length: BUSINESS_INTERVALS + 1 }, () => ({ startMinute: 0, endMinute: 60 })))).toThrow('Demasiados tramos de horario.');
  });
  it('Telegram solo admite cuatro plazos de inactividad', () => {
    for (const days of INACTIVITY_DAYS) expect(inactivityDays(days)).toBe(days);
    expect(inactivityDays('14')).toBe(14);
    for (const bad of [undefined, 0, 5, 30, '7.5']) expect(() => inactivityDays(bad)).toThrow(/solo acepta 7, 14, 21, 28/);
  });
});

describe('los derechos que se le dan a un bot', () => {
  it('son catorce casillas y todas empiezan apagadas', () => {
    expect(RIGHT_KEYS).toHaveLength(14);
    const off = botRights(undefined) as Record<string, any>;
    expect(Object.keys(off).sort()).toEqual([
      'can_change_gift_settings', 'can_delete_all_messages', 'can_delete_sent_messages', 'can_edit_bio',
      'can_edit_name', 'can_edit_profile_photo', 'can_edit_username', 'can_manage_stories', 'can_read_messages',
      'can_reply', 'can_sell_gifts', 'can_transfer_and_upgrade_gifts', 'can_transfer_stars', 'can_view_gifts_and_stars', '_',
    ].sort());
    expect(Object.values(off).filter(value => value === true)).toEqual([]);
    expect(botRights({ canReply: true, canManageStories: 'sí' })).toMatchObject({ can_reply: true, can_manage_stories: false });
  });
  it('la vuelta usa el nombre que lee la pantalla', () => {
    expect(Object.keys(rightsDto(undefined))).toEqual(RIGHT_KEYS);
    expect(rightsDto({ can_reply: true })['canReply']).toBe(true);
    expect(rightsDto({ can_reply: true })['canEditBio']).toBe(false);
  });
});

describe('lo que la interfaz puede dar por cierto', () => {
  it('el enlace de chat llega recortado y con sus vistas', () => {
    expect(businessLinkDto({ link: 'https://t.me/+x', title: 'Citas', text: { text: 'Hola' }, view_count: 4 }))
      .toEqual({ link: 'https://t.me/+x', title: 'Citas', text: 'Hola', views: 4 });
    expect(businessLinkDto({ title: 'x'.repeat(100), text: { text: 'y'.repeat(5000) } })).toMatchObject({
      link: '', title: `${'x'.repeat(64)}…`, text: `${'y'.repeat(BUSINESS_TEXT)}…`, views: 0, // HH: `NativeBridge.java:4255` y `:4275` cierran con punto título y pie.
    });
    expect(businessLinkDto({})).toEqual({ link: '', title: '', text: '', views: 0 });
  });

  it('sin bot conectado la ficha dice lo que hay y nada más', () => {
    expect(businessBotDto({})).toEqual({ configured: false, connectionDate: 0, deviceModel: '', location: '' });
  });

  it('con bot conectado trae nombre, destinatarios y derechos', () => {
    const info = {
      bot: { bot_user_id: 77, recipients: { select_existing_chats: true }, rights: { can_reply: true } },
      connection_date: 1_700_000_000, device_model: 'Pixel 8', location: 'Madrid',
    };
    const value = businessBotDto(info, 'Soporte') as Record<string, any>;
    expect(value).toMatchObject({ configured: true, botUserId: '77', name: 'Soporte', connectionDate: 1_700_000_000, deviceModel: 'Pixel 8', location: 'Madrid' });
    expect(value.recipients).toEqual({ existing: true, newChats: false, contacts: false, nonContacts: false });
    expect(value.rights.canReply).toBe(true);
    expect(businessBotDto({ bot: { bot_user_id: 77 } }, 'x'.repeat(120)).name).toHaveLength(97); // HH: el nombre del bot conectado es texto de pantalla.
  });

  it('el perfil de la cuenta proyecta lo que Telegram ya configuró', () => {
    expect(businessProfileDto({})).toEqual({ nextOpenIn: 0, nextCloseIn: 0, address: '' });
    const full = businessProfileDto({
      next_open_in: 60, next_close_in: 120, location: { address: 'Calle 1' },
      opening_hours: { time_zone_id: 'Europe/Madrid', opening_hours: [{ start_minute: 540, end_minute: 1080 }] },
      greeting_message_settings: { shortcut_id: 5, inactivity_days: 14, recipients: { select_contacts: true } },
      away_message_settings: { shortcut_id: 6, offline_only: true, recipients: null, schedule: { _: 'businessAwayMessageScheduleCustom', start_date: 10, end_date: 20 } },
      start_page: { title: 'Hola', message: '' },
    }) as Record<string, any>;
    expect(full).toMatchObject({
      address: 'Calle 1', timeZoneId: 'Europe/Madrid', hours: [{ startMinute: 540, endMinute: 1080 }],
      greeting: { shortcutId: '5', inactivityDays: 14, recipients: { contacts: true } },
      away: { shortcutId: '6', offlineOnly: true, schedule: { type: 'custom', startDate: 10, endDate: 20 } },
      startPage: { title: 'Hola', message: '' },
    });
    expect(businessProfileDto({ opening_hours: null, local_opening_hours: { time_zone_id: 'X', opening_hours: null } }).timeZoneId).toBe('X');
    expect(businessProfileDto({ away_message_settings: { schedule: { _: 'businessAwayMessageScheduleOutsideOfOpeningHours' } } }).away.schedule).toEqual({ type: 'outside' });
    expect(businessProfileDto({ away_message_settings: {} }).away.schedule).toEqual({ type: 'always' });
    expect(businessProfileDto({ start_page: { title: '', message: '' } }).startPage).toBeUndefined();
  });
});

describe('las respuestas rápidas', () => {
  const text = (value: string) => ({ _: 'messageText', text: { text: value, entities: [] } });

  it('la ficha del atajo dice su nombre, cuántos tiene y qué dice el primero', () => {
    expect(shortcutDto({ id: 5, name: 'Precios', message_count: 2, first_message: { content: text('Mira la lista') } }))
      .toEqual({ id: 5, name: 'Precios', count: 2, first: 'Mira la lista' });
    expect(shortcutDto({ id: 6, name: 'x'.repeat(100), message_count: 0 })).toMatchObject({ name: `${'x'.repeat(64)}…` }); // HH: `NativeSnapshot.java:249` recorta el nombre del atajo con punto.
    expect(shortcutDto({ id: 7, name: 'Vacío', message_count: 0 }).first).toBeUndefined();
  });

  it('la lista respeta el orden de Telegram y añade los que llegaron sueltos', () => {
    const shortcuts = new Map<number, any>([[5, { id: 5, name: 'Cinco', message_count: 1 }], [6, { id: 6, name: 'Seis', message_count: 1 }]]);
    const messages = new Map<number, any[]>([[5, [{ content: text('hola') }]], [9, [{ content: text('otro') }]]]);
    const value = quickRepliesDto([6], shortcuts, messages) as Record<string, any>;
    expect(value.shortcuts.map((item: any) => item.id)).toEqual([6, 5]);
    expect(value.messages).toEqual({ 5: ['hola'], 9: ['otro'] });
    expect(quickRepliesDto([], new Map(), new Map())).toEqual({ shortcuts: [], messages: {} });
    expect(quickRepliesDto([4], new Map(), new Map()).shortcuts).toEqual([]);
  });

  it('las mensajes del atajo dicen qué se puede reescribir desde aquí', () => {
    const list = [
      { id: 11, content: text('Bienvenido'), can_be_edited: true },
      { id: 12, content: { _: 'messageText', text: { text: 'Con enlace', entities: [], link_preview: {} } }, can_be_edited: true },
      { id: 13, content: { _: 'messageText', text: { text: 'Con entidades', entities: [{ offset: 0, length: 4, type: { _: 'textEntityTypeBold' } }] } }, can_be_edited: true },
      { id: 14, content: text('No se puede'), can_be_edited: false },
      { id: 15, content: { _: 'messagePhoto', caption: text('pie') } , can_be_edited: true },
    ];
    const rows = quickMessagesDto(list).messages as Record<string, any>[];
    expect(rows.map(row => row.editable)).toEqual([true, false, false, false, false]);
    expect(rows[0]).toEqual({ id: '11', text: 'Bienvenido', editable: true });
    expect(rows[4].text).toBe('Contenido no textual');
    expect(quickMessagesDto(undefined)).toEqual({ messages: [] });
    expect(quickTextEditable({})).toBe(false);
  });
});
