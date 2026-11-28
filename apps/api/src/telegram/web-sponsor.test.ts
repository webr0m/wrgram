import { describe, expect, it } from 'vitest';
import {
  REPORT_FLOWS, REPORT_OPTIONS, REPORT_TTL, SPONSORED_ACCOUNT, SPONSORED_FAILED, SPONSORED_GONE, SPONSORED_NOT_ACTIVE,
  SPONSORED_NO_LINK, SPONSORED_OPTION_STALE, SPONSORED_PREMIUM_HIDE, SPONSORED_PREMIUM_SETTING, SPONSORED_STEP,
  SPONSORED_UNAVAILABLE, projectSponsored, rememberReport, sameReport, sponsorLink, sponsoredOptions,
  sponsoredSettingsDto, sponsoredStep, supportsSponsored,
} from './web-sponsor';

const ad = (over: Record<string, any> = {}) => ({
  _: 'sponsoredMessage', message_id: 41, is_recommended: false, can_be_reported: true, accent_color_id: 2,
  title: 'Gatos de raza', button_text: 'Ver más', additional_info: 'Publicidad',
  background_custom_emoji_id: '0',
  content: { _: 'messageText', text: { text: 'Adopta un gato', entities: [] } },
  sponsor: { _: 'advertisementSponsor', url: 'https://webrom.cc/gatos', info: 'Webrom SL' },
  ...over,
});

describe('dónde puede haber anuncios', () => {
  it('solo canales y chats con bots, que es lo que pregunta Android al abrir', () => {
    expect(supportsSponsored({ type: { _: 'chatTypePrivate', user_id: '9' } }, true)).toBe(true);
    expect(supportsSponsored({ type: { _: 'chatTypePrivate', user_id: '9' } }, false)).toBe(false);
    expect(supportsSponsored({ type: { _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: true } }, false)).toBe(true);
    expect(supportsSponsored({ type: { _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: false } }, false)).toBe(false);
    expect(supportsSponsored({ type: { _: 'chatTypeBasicGroup', basic_group_id: '3' } }, false)).toBe(false);
    expect(supportsSponsored({ type: { _: 'chatTypeSecret', user_id: '9' } }, true)).toBe(false);
    expect(supportsSponsored(undefined, true)).toBe(false);
    expect(supportsSponsored({ _: 'chat' }, true)).toBe(false);
  });
});

describe('la tarjeta que ve la interfaz', () => {
  it('traduce el texto, la etiqueta y el patrocinador del anuncio', () => {
    expect(projectSponsored('100', [ad()])).toEqual([{
      id: '41', chatId: '100', title: 'Gatos de raza', text: 'Adopta un gato', label: 'Patrocinado',
      button: 'Ver más', info: 'Publicidad', canReport: true, sponsor: 'Webrom SL',
    }]);
    // «Recomendado» es lo que Telegram manda para los chats recomendados, no un filtro local.
    expect(projectSponsored('100', [ad({ is_recommended: true, can_be_reported: false })])[0]).toMatchObject({ label: 'Recomendado', canReport: false });
    expect(projectSponsored('100', [ad({ sponsor: null })])[0].sponsor).toBeUndefined();
    expect(projectSponsored('100', [])).toEqual([]);
  });

  it('el pie de una foto o de un vídeo también es el texto del anuncio', () => {
    expect(projectSponsored('100', [ad({ content: { _: 'messagePhoto', caption: { text: { text: 'Pie' } }, photo: null } })])[0].text).toBe('Pie');
    expect(projectSponsored('100', [ad({ content: { _: 'messageVideo', caption: { text: { text: '' } } } })])[0].text).toBe('');
    // La forma que TDLib manda de verdad: `FormattedText.text` es la cadena pelada, no otro objeto.
    expect(projectSponsored('100', [ad({ content: { _: 'messagePhoto', caption: { _: 'formattedText', text: 'Pie pelado' }, photo: null } })])[0].text).toBe('Pie pelado');
    expect(projectSponsored('100', [ad({ content: null })])[0].text).toBe('');
  });

  it('solo la foto y las portadas navegables salen como medio', () => {
    const photo = { sizes: [{ width: 320, height: 240, photo: { _: 'file', id: 77, local: { is_downloading_completed: true } } }] };
    expect(projectSponsored('100', [ad({ content: { _: 'messagePhoto', photo } })])[0].media).toMatchObject({ id: 77, ready: true, kind: 'image', name: 'Foto patrocinada' });
    const poster = { thumbnail: { _: 'thumbnail', format: { _: 'thumbnailFormatJpeg' }, file: { _: 'file', id: 78 }, width: 400, height: 225 } };
    expect(projectSponsored('100', [ad({ content: { _: 'messageVideo', video: poster } })])[0].media).toMatchObject({ id: 78, name: 'Anuncio de Telegram' });
    expect(projectSponsored('100', [ad({ content: { _: 'messageAnimation', animation: poster } })])[0].media).toMatchObject({ id: 78 });
    // Un audio o un documento patrocinado no tiene nada que pintar en la web: se lista sin medio, no inventado.
    expect(projectSponsored('100', [ad({ content: { _: 'messageAudio', audio: { _: 'file', id: 79 } } })])[0].media).toBeUndefined();
    expect(projectSponsored('100', [ad({ content: { _: 'messagePhoto', photo: { sizes: [] } } })])[0].media).toBeUndefined();
  });
});

describe('la dirección del patrocinador', () => {
  it('acepta lo que el navegador puede abrir y rechaza lo demás', () => {
    expect(sponsorLink(ad())).toBe('https://webrom.cc/gatos');
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'tg://resolve?domain=x',
      'https://usuario:clave@webrom.cc', '', '   ', 'no-hay-url', `https://webrom.cc/${'x'.repeat(2100)}`]) {
      expect(sponsorLink({ sponsor: { _: 'advertisementSponsor', url } }), url).toBe('');
    }
    expect(sponsorLink(undefined)).toBe('');
    expect(sponsorLink({ sponsor: null })).toBe('');
  });
});

describe('los pasos de la denuncia', () => {
  it('nombra los cinco que Telegram publica y rechaza cualquier otro', () => {
    expect(sponsoredStep({ _: 'reportSponsoredResultOk' })).toBe('reported');
    expect(sponsoredStep({ _: 'reportSponsoredResultAdsHidden' })).toBe('hidden');
    expect(sponsoredStep({ _: 'reportSponsoredResultPremiumRequired' })).toBe('premium');
    expect(sponsoredStep({ _: 'reportSponsoredResultFailed' })).toBe('failed');
    expect(sponsoredStep({ _: 'reportSponsoredResultOptionRequired', options: [] })).toBe('options');
    expect(() => sponsoredStep({ _: 'reportChatResultOk' })).toThrow(SPONSORED_STEP);
    expect(() => sponsoredStep(undefined as never)).toThrow(SPONSORED_STEP);
  });

  it('descarta las opciones sin texto o sin identificador', () => {
    const step = sponsoredOptions({
      title: 'Motivo', options: [
        { _: 'reportOption', id: 'YW51bmM=', text: ' Es engañoso ' },
        { _: 'reportOption', id: '', text: 'Sin identificador' },
        { _: 'reportOption', id: 'YW51bmM=', text: '   ' },
        null,
        { _: 'reportOption', id: 'e'.repeat(4097), text: 'Identificador larguísimo' },
      ],
    });
    expect(step.options).toEqual([{ index: 0, text: 'Es engañoso' }]);
    expect(step.ids).toEqual(['YW51bmM=']);
    expect(step.title).toBe('Motivo');
    expect(sponsoredOptions({ title: null, options: null }).options).toEqual([]);
    // Cien es el techo que Android verifica antes de mostrar la lista.
    const wide = sponsoredOptions({ options: Array.from({ length: REPORT_OPTIONS + 20 }, (_, index) => ({ id: `id${index}`, text: `Opción ${index}` })) });
    expect(wide.options).toHaveLength(REPORT_OPTIONS);
    expect(wide.options.at(-1)?.index).toBe(REPORT_OPTIONS - 1);
  });
});

describe('el paso en curso', () => {
  it('solo vale mientras sea la misma cuenta, el mismo chat y el mismo anuncio', () => {
    const flow = { owner: '9', chat: '100', id: '41', ids: ['YW51bmM='], expiresAt: Date.now() + REPORT_TTL };
    expect(sameReport(flow, '9', '100', '41')).toBe(true);
    expect(sameReport(flow, '12', '100', '41')).toBe(false);
    expect(sameReport(flow, '9', '300', '41')).toBe(false);
    expect(sameReport(flow, '9', '100', '42')).toBe(false);
    expect(sameReport({ ...flow, expiresAt: Date.now() - 1 }, '9', '100', '41')).toBe(false);
  });

  it('la tabla no crece sola: el flujo más viejo sale cuando pasan de ocho', () => {
    const cache = new Map<string, unknown>();
    for (let index = 0; index < REPORT_FLOWS + 4; index += 1) rememberReport(cache, `paso${index}`, index);
    expect(cache.size).toBe(REPORT_FLOWS);
    expect(cache.has('paso0')).toBe(false);
    expect(cache.has(`paso${REPORT_FLOWS + 3}`)).toBe(true);
  });
});

describe('el ajuste de la cuenta', () => {
  it('sin Premium no hay botón que activar y el estado cuenta como anunciado', () => {
    expect(sponsoredSettingsDto(false, false)).toEqual({ premium: false, canDisable: false, enabled: true });
    expect(sponsoredSettingsDto(true, true)).toEqual({ premium: true, canDisable: true, enabled: true });
    expect(sponsoredSettingsDto(true, false)).toEqual({ premium: true, canDisable: true, enabled: false });
  });

  it('los avisos que lee la pantalla están dichos en español', () => {
    for (const message of [SPONSORED_ACCOUNT, SPONSORED_FAILED, SPONSORED_GONE, SPONSORED_NOT_ACTIVE, SPONSORED_NO_LINK,
      SPONSORED_OPTION_STALE, SPONSORED_PREMIUM_HIDE, SPONSORED_PREMIUM_SETTING, SPONSORED_UNAVAILABLE]) {
      expect(message).toMatch(/[a-záéíóúñ]/);
    }
  });
});
