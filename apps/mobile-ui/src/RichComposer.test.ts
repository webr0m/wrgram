import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichComposer } from './RichComposer';

function render(text: string) {
  return renderToStaticMarkup(createElement(RichComposer, {
    text, entities: [], label: 'Mensaje', placeholder: 'Escribe un mensaje…', enterSends: false,
    onEdit: () => {}, onSend: () => {}, onSelection: () => {}, onBlur: () => {},
  }));
}

describe('composer placeholder after deleting the draft', () => {
  it('shows the hint for the empty line break left by Android without changing the model', () => {
    for (const text of ['', '\n', ' \n ']) expect(render(text)).toContain('data-empty="true"');
    expect(render('q')).toContain('data-empty="false"');
  });
});

it('renders read-only, disabled composers when sending is forbidden',()=>{
  const html=renderToStaticMarkup(createElement(RichComposer,{text:'borrador',entities:[],label:'Mensaje',placeholder:'Escribe',enterSends:false,disabled:true,onEdit:()=>{},onSend:()=>{},onSelection:()=>{},onBlur:()=>{}}));
  expect(html).toContain('contentEditable="false"');expect(html).toContain('aria-disabled="true"');expect(html).toContain('data-placeholder="Sin permiso para escribir en esta conversación"');
});
