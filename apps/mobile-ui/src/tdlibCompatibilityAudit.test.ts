import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichMessage } from './RichMessage';
import type { RichMessageInfo } from './contract';
import { richMessage, richSummary } from '../../api/src/telegram/web-rich';
import { giftReceivedItem, giftUpgradeResult } from '../../api/src/telegram/web-gifts';
import { serviceInfo } from '../../api/src/telegram/web-service';

const text = (value: string) => ({ _: 'richTextText', text: value });
const render = (rich: RichMessageInfo) => renderToStaticMarkup(createElement(RichMessage, { rich }));

describe('auditoría funcional de compatibilidad TDLib', () => {
  it.each([0, 1_700_000_000, 1_900_000_000])('preserva mint_date=%i y mantiene compatibilidad con export_date', date => {
    for (const project of [giftUpgradeResult, (gift: Record<string, any>) => giftReceivedItem(gift, '')]) {
      expect(project({ mint_date: date, export_date: 123 }).exportDate).toBe(date);
      expect(project({ export_date: date }).exportDate).toBe(date);
      expect(project({}).exportDate).toBe(0);
    }
  });

  it('preserva bloques, formato y enlaces dentro de citas expandibles hasta el renderer', () => {
    const content = { _: 'messageRichMessage', message: { is_full: true, blocks: [{
      _: 'pageBlockExpandableBlockQuote', credit: text('Fuente'), blocks: [
        { _: 'pageBlockParagraph', text: { _: 'richTextBold', text: text('Cita') } },
        { _: 'pageBlockExpandableBlockQuote', blocks: [
          { _: 'pageBlockParagraph', text: { _: 'richTextUrl', text: text('Abrir'), url: 'https://example.org' } },
          { _: 'pageBlockDivider' },
        ] },
      ],
    }] } };
    const rich = richMessage(content)!;
    expect(rich.blocks[0]).toMatchObject({ type: 'expandableBlockquote', credit: 'Fuente', blocks: [
      { type: 'paragraph', text: 'Cita', entities: [{ type: 'bold', offset: 0, length: 4 }] },
      { type: 'expandableBlockquote', blocks: [{ type: 'paragraph', text: 'Abrir' }, { type: 'divider' }] },
    ] });
    expect(richSummary(content)).toBe('Cita Abrir');
    const html = render(rich as RichMessageInfo);
    expect(html).toContain('Cita');
    expect(html).toContain('https://example.org');
    expect(html).toContain('rich-divider');
    expect(html).toContain('Fuente');
    expect(html.match(/<details/g)).toHaveLength(2);
  });

  it('renderiza también los hijos de citas normales y conserva el formato antiguo', () => {
    const html = render({ full: true, rtl: false, blocks: [
      { type: 'blockquote', blocks: [{ type: 'paragraph', text: 'Cita normal' }] },
      { type: 'expandableBlockquote', text: 'Cita anterior', entities: [{ type: 'bold', offset: 0, length: 13 }] },
    ] });
    expect(html).toContain('Cita normal');
    expect(html).toContain('Cita anterior');
  });

  it.each([
    ['Pending', 'pendiente'], ['Settled', 'en transferencia'], ['Accepted', 'aceptada'],
    ['Canceling', 'cancelándose'], ['Declined', 'rechazada'], ['Canceled', 'cancelada'],
    ['Expired', 'caducada'], ['Future', 'estado desconocido'],
  ])('distingue el estado on-chain %s y no redondea el id de mensaje', (state, label) => {
    const content = { _: 'messageUpgradedGiftOnChainPurchaseOffer', is_buyer: true, gram_amount: '1000000000',
      fee_basis_points: 250, state: { _: `giftOnChainPurchaseOfferState${state}` }, offer_message_id: '9007199254740993' };
    const dto = serviceInfo({ content })!;
    expect(dto.text.endsWith(label)).toBe(true);
    expect(dto.text).toContain('1.0 TON');
    expect(dto.text).toContain('2.5%');
    expect(dto.messageId).toBe('9007199254740993');
    expect(serviceInfo({ content: { ...content, offer_message_id: 0 } })).not.toHaveProperty('messageId');
  });

  it('el widget no proyecta HTML, consultas ni scripts y conserva solo el caption como texto', () => {
    const caption = '<img src=x onerror=alert(1)>';
    const dto = serviceInfo({ content: { _: 'messageWidget', caption: { text: caption },
      html: '<script>unsafe()</script>', queries: [{ id: 'secret' }] } })!;
    expect(dto).toEqual({ kind: 'widget', text: `${caption} · Widget HTML no compatible.` });
    expect(serviceInfo({ content: { _: 'messageWidget' } })?.text).toBe('Widget HTML no compatible.');
  });

  it.each(['pageBlockExpandableBlockQuote', 'pageBlockCover'])('limita el anidamiento de %s y avisa del contenido parcial', kind => {
    let block: Record<string, any> = { _: 'pageBlockParagraph', text: text('Demasiado profundo') };
    for (let depth = 0; depth < 100; depth++) block = kind === 'pageBlockCover' ? { _: kind, cover: block } : { _: kind, blocks: [block] };
    const content = { _: 'messageRichMessage', message: { is_full: true, blocks: [block] } };
    const rich = richMessage(content)!;
    expect(rich.full).toBe(false);
    expect(richSummary(content)).toBe('');
    expect(render(rich as RichMessageInfo)).toContain('Contenido recortado');
  });
});
