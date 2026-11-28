import { describe, expect, it } from 'vitest';
import {
  linkArm, linkBoostUrl, linkInvite, linkInvitePreview, linkJoinOutcome, linkLimit, linkPaid, linkStickerName,
  linkTitle, linkUsername, normalizeTelegramLink,
  LINK_BOOST_TITLE, LINK_HOSTS, LINK_PATH, LINK_STICKER, LINK_TITLE, LINK_URL,
} from './web-links';

/**
 * El filtro y las medidas del router de enlaces. Todo lo de aquí se compara con lo que hace Android
 * (`TelegramLinks.java` y los `Dialogs` de `NativeBridge.java:891-1010`): si el puente empieza a aceptar otra
 * cosa, la prueba lo ve, porque un enlace que no es de Telegram no debe llegar nunca a `getInternalLinkType`.
 */
describe('normalizar el enlace antes de enseñarle nada a TDLib', () => {
  it('acepta los tres hosts de Telegram y tg://, con su consulta y sin su fragmento', () => {
    expect(normalizeTelegramLink('https://t.me/+AbCdEf')).toBe('https://t.me/+AbCdEf');
    expect(normalizeTelegramLink('  https://telegram.me/joinchat/AbC  ')).toBe('https://telegram.me/joinchat/AbC');
    expect(normalizeTelegramLink('HTTPS://Telegram.DOG/ana?start=1#final')).toBe('https://telegram.dog/ana?start=1');
    expect(normalizeTelegramLink('tg://join?invite=AbCdEf')).toBe('tg://join?invite=AbCdEf');
    expect(LINK_HOSTS).toEqual(['t.me', 'telegram.me', 'telegram.dog']);
  });

  it('devuelve vacío para todo lo que no es un enlace de Telegram', () => {
    for (const raw of [
      '', '   ', 'http://t.me/ana', 'https://example.com/ana', 't.me/ana', 'https://t.me:8443/+AbC',
      'https://usuario@t.me/+AbC', 'https://t.me/ana%zz', 'https://t.me/café', 'https:/t.me/ana', 'tg://',
    ]) expect(normalizeTelegramLink(raw), raw).toBe('');
    expect(normalizeTelegramLink(undefined)).toBe('');
    expect(normalizeTelegramLink(42)).toBe('');
  });

  it('mantiene los techos de `TelegramLinks.java`', () => {
    expect(LINK_URL).toBe(2048);
    expect(LINK_PATH).toBe(1024);
    expect(normalizeTelegramLink(`https://t.me/${'a'.repeat(2100)}`)).toBe('');
    expect(normalizeTelegramLink(`https://t.me/${'a'.repeat(1100)}`)).toBe('');
    expect(normalizeTelegramLink(`https://t.me/ana?x=${'a'.repeat(1100)}`)).toBe('');
    // La barra cuenta: `getRawPath()` de Java devuelve `/aaa…`, así que 1023 letras son el último caso válido.
    expect(normalizeTelegramLink(`https://t.me/${'a'.repeat(1023)}`)).not.toBe('');
  });

  // La ruta se conserva tal cual la escribió Telegram: `t.me/+abc` y `t.me/+ABC` no son el mismo código.
  it('no toca mayúsculas de la ruta ni los escapes válidos', () => {
    expect(normalizeTelegramLink('https://t.me/+aBcDeF')).toBe('https://t.me/+aBcDeF');
    expect(normalizeTelegramLink('https://t.me/ana%5Fperez')).toBe('https://t.me/ana%5Fperez');
  });
});

describe('lo que el enlace puede contener', () => {
  it('el nombre público es el patrón de Android, ni uno más', () => {
    expect(linkUsername('ana_p9')).toBe('ana_p9');
    expect(linkUsername('ab')).toBe('');
    expect(linkUsername('a'.repeat(33))).toBe('');
    expect(linkUsername('ana-perez')).toBe('');
    expect(linkUsername('@ana')).toBe('');
    expect(linkUsername(undefined)).toBe('');
  });

  it('el recorte de títulos es el de `NativeSnapshot.limit`', () => {
    expect(linkLimit('corto', 120)).toBe('corto');
    expect(linkLimit('a'.repeat(121), LINK_TITLE)).toBe(`${'a'.repeat(120)}…`);
    expect(LINK_TITLE).toBe(120);
    expect(LINK_BOOST_TITLE).toBe(180);
    expect(linkLimit(undefined, 10)).toBe('');
  });

  it('sin título no hay invitación que confirmar', () => {
    expect(linkTitle('')).toBe('este chat');
    expect(linkTitle('   ')).toBe('este chat');
    expect(linkTitle('  Club de lectura  ')).toBe('Club de lectura');
    expect(linkTitle('a'.repeat(140))).toBe(`${'a'.repeat(120)}…`);
    expect(linkTitle(null, 5)).toBe('este …');
  });

  it('el código de invitación y el enlace de impulso entran medidos', () => {
    expect(linkInvite(' https://t.me/+AbC ')).toBe('https://t.me/+AbC');
    expect(linkInvite('')).toBe('');
    expect(linkInvite(`+${'a'.repeat(1100)}`)).toBe('');
    expect(linkBoostUrl('https://t.me/boost/AbC')).toBe('https://t.me/boost/AbC');
    expect(linkBoostUrl('ftp://t.me/boost/AbC')).toBe('');
    expect(linkBoostUrl(`https://t.me/boost/${'a'.repeat(512)}`)).toBe('');
    expect(linkStickerName('Mi_Pack1')).toBe('Mi_Pack1');
    expect(linkStickerName('pack/../../etc')).toBe('');
    expect(linkStickerName('a'.repeat(65))).toBe('');
    expect(LINK_STICKER.test('abc')).toBe(true);
  });

  it('el aviso previo a escribir tiene las claves que lee la pantalla', () => {
    expect(linkInvitePreview({ _: 'chatInviteLinkInfo', title: 'Club de lectura', member_count: 38, creates_join_request: true }))
      .toEqual({ action: 'invite_preview', title: 'Club de lectura', members: 38, approval: true });
    expect(linkInvitePreview({ _: 'chatInviteLinkInfo' })).toEqual({ action: 'invite_preview', title: 'este chat', members: 0, approval: false });
    // Un recuento negativo no se pinta: la pantalla diría «-3 miembros».
    expect(linkInvitePreview({ member_count: -5 }).members).toBe(0);
  });

  it('un enlace de pago se niega y uno reutilizable no', () => {
    expect(linkPaid({ subscription_info: { can_reuse: false } })).toBe(true);
    expect(linkPaid({ subscription_info: {} })).toBe(true);
    expect(linkPaid({ subscription_info: { can_reuse: true } })).toBe(false);
    expect(linkPaid({})).toBe(false);
  });

  it('el recorte de títulos empieza por lo que dice Telegram', () => {
    expect(linkTitle(null)).toBe('este chat');
    expect(linkTitle('  Club de lectura  ', 120)).toBe('Club de lectura');
  });

  it('el recuento de miembros y la bandera de aprobación salen del info de Telegram', () => {
    expect(linkInvitePreview({ member_count: 1204, creates_join_request: false }))
      .toEqual({ action: 'invite_preview', title: 'este chat', members: 1204, approval: false });
  });
});

describe('lo que Telegram responde', () => {
  it('cada `internalLinkType` conocido tiene su brazo y los demás no', () => {
    for (const [name, arm] of [
      ['internalLinkTypePublicChat', 'chat'], ['internalLinkTypeBotStart', 'bot'], ['internalLinkTypeRequestManagedBot', 'managed'],
      ['internalLinkTypeChatInvite', 'invite'], ['internalLinkTypeMessage', 'message'], ['internalLinkTypeStory', 'story'],
      ['internalLinkTypeStickerSet', 'sticker'], ['internalLinkTypeSettings', 'settings'], ['internalLinkTypeSavedMessages', 'saved'],
      ['internalLinkTypeSearch', 'search'], ['internalLinkTypeChatBoost', 'boost'],
    ]) expect(linkArm({ _: name }), name).toBe(arm);
    // Regalos, fondos, temas, proxy, videollamadas, mini apps y OAuth: Android los cierra con una negativa y aquí igual.
    for (const name of ['internalLinkTypeGiftCollection', 'internalLinkTypeBackground', 'internalLinkTypeTheme',
      'internalLinkTypeProxy', 'internalLinkTypeVideoChat', 'internalLinkTypeWebApp', 'internalLinkTypeInvoice',
      'internalLinkTypeUnknownDeepLink', 'internalLinkTypeMessageDraft', 'internalLinkTypeQrCodeAuthentication']) {
      expect(linkArm({ _: name }), name).toBe('');
    }
    expect(linkArm(undefined)).toBe('');
    expect(linkArm({})).toBe('');
  });

  it('los cuatro resultados del ingreso se distinguen', () => {
    expect(linkJoinOutcome({ _: 'chatJoinResultSuccess', chat_id: 445 })).toEqual({ kind: 'joined', chat: '445' });
    expect(linkJoinOutcome({ _: 'chatJoinResultRequestSent' })).toEqual({ kind: 'request' });
    expect(linkJoinOutcome({ _: 'chatJoinResultDeclined' })).toEqual({ kind: 'declined' });
    expect(linkJoinOutcome({ _: 'chatJoinResultGuardBotApprovalRequired', bot_user_id: 71 })).toEqual({ kind: 'guard', bot: '71' });
    // Cualquier clase nueva de TDLib se declara incierta: «no se dio por hecho que entraste».
    expect(linkJoinOutcome({ _: 'chatJoinResultSuccess' })).toEqual({ kind: 'joined', chat: '0' });
    expect(linkJoinOutcome({ _: 'chatInviteLinkInfo' })).toEqual({ kind: 'unknown' });
    expect(linkJoinOutcome(undefined)).toEqual({ kind: 'unknown' });
  });
});
