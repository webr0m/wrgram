import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it,vi} from 'vitest';
import {CallLogRow} from './CallLogRow';
import {CallAvatar} from './CallAvatar';
import type {CallLogEntry} from './contract';
const row:CallLogEntry={chatId:'2',messageId:'3',title:'Un contacto con un nombre completo muy largo',label:'Llamada perdida',date:1700000000,missed:true,video:false,group:false,duration:0};
describe('filas de llamadas',()=>{
  it('conserva el nombre completo y separa la acción de llamar de la fecha',()=>{
    const call=vi.fn(),html=renderToStaticMarkup(createElement(CallLogRow,{row,onCall:call}));
    expect(html).toContain(row.title);expect(html).toContain('call-log-date');expect(html).toContain('call-again-button');expect(html).toContain('call-missed');
    expect(call).not.toHaveBeenCalled();
  });
  it('una fecha inválida no rompe la lista',()=>{
    expect(renderToStaticMarkup(createElement(CallLogRow,{row:{...row,date:Number.NaN}}))).not.toContain('<time');
  });
  it('no ofrece una llamada privada para un registro de grupo',()=>{
    expect(renderToStaticMarkup(createElement(CallLogRow,{row:{...row,group:true},onCall:vi.fn()}))).not.toContain('call-again-button');
  });
  it('la alternativa de la foto conserva caracteres Unicode completos',()=>{
    expect(renderToStaticMarkup(createElement(CallAvatar,{name:'😀 López'}))).toContain('😀L');
  });
});
