import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';

const file=(id:number)=>({_: 'file',id,size:400,local:{is_downloading_completed:false}});
const avatar=(id:number)=>({small:file(id),big:file(id+1000)});
function fixture(withPhotos=true){
  const invoke=vi.fn(async(query:Record<string,any>):Promise<Record<string,any>>=>{
    if(query._==='getChat'&&String(query.chat_id)==='100')return {id:'100',message_sender_id:{_: 'messageSenderChat',chat_id:'70'}};
    if(query._==='getChatAvailableMessageSenders')return {senders:[{sender:{_: 'messageSenderUser',user_id:'9'},needs_premium:false},{sender:{_: 'messageSenderChat',chat_id:'70'},needs_premium:true}]};
    if(query._==='getUser')return {id:'9',first_name:'Persona',...(withPhotos?{profile_photo:avatar(9)}:{})};
    if(query._==='getChat')return {id:'70',title:'Canal propio',...(withPhotos?{photo:avatar(70)}:{})};
    throw new Error('Unexpected request: '+query._);
  });
  const publishImages=vi.fn();
  const context={invoke,activeId:()=> '100',selfId:()=> '9',publishImages} as unknown as WebOperationContext;
  return {context,invoke,publishImages};
}
describe('miniaturas de las identidades del compositor',()=>{
  it('proyecta solo las fotos pequeñas a partir de las lecturas que ya resolvían los nombres',async()=>{
    const {context,invoke,publishImages}=fixture();
    const result=await executeWebOperation(context,'chat.senders.get',{id:'100'}) as any;
    expect(result.senders.map((row:any)=>[row.name,row.photo.id,row.premium])).toEqual([['Persona',9,false],['Canal propio',70,true]]);
    expect(result.current.photo.id).toBe(70);
    expect(publishImages.mock.calls.map(([images])=>images[0].id)).toEqual([9,70]);
    expect(invoke.mock.calls.map(([query])=>query._)).toEqual(['getChat','getChatAvailableMessageSenders','getUser','getChat']);
    expect(JSON.stringify(result)).not.toMatch(/1009|1070/);
  });
  it('conserva la identidad y el bloqueo Premium cuando no hay foto',async()=>{
    const {context,publishImages}=fixture(false);
    const result=await executeWebOperation(context,'chat.senders.get',{id:'100'}) as any;
    expect(result.current).toEqual({kind:'chat',id:'70',name:'Canal propio',premium:true});
    expect(result.senders).toHaveLength(2);expect(publishImages).not.toHaveBeenCalled();
  });
});
