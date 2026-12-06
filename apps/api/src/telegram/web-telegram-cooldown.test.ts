import { describe, expect, it } from 'vitest';
import { TelegramCooldowns } from './web-telegram-cooldown';
describe('esperas de Telegram por método y chat',()=>{
  it('no vuelve a llamar al método bloqueado antes del vencimiento',()=>{
    const waits=new TelegramCooldowns(),query={_:'getForumTopics',chat_id:1};
    expect(waits.record(query,new Error('FLOOD_WAIT_60'),1000)).toBe(60);
    expect(waits.remaining(query,2000)).toBe(59);expect(waits.remaining({_:'getChat'},2000)).toBe(0);expect(waits.remaining(query,61000)).toBe(0);
  });
  it('slow mode bloquea solo los envíos al chat afectado y no su historial',()=>{
    const waits=new TelegramCooldowns();waits.record({_:'sendMessage',chat_id:1},new Error('SLOWMODE_WAIT_30'),0);
    expect(waits.remaining({_:'sendMessageAlbum',chat_id:1},1000)).toBe(29);expect(waits.remaining({_:'sendMessage',chat_id:2},1000)).toBe(0);expect(waits.remaining({_:'getChatHistory',chat_id:1},1000)).toBe(0);
  });
  it('un fallo distinto no se transforma en un bloqueo ni se reintenta',()=>{
    const waits=new TelegramCooldowns();expect(waits.record({_:'sendMessage'},new Error('Sin conexión'),0)).toBe(0);expect(waits.remaining({_:'sendMessage'},1)).toBe(0);
  });
});
