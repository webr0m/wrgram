import { describe, expect, it, vi } from 'vitest';
import { WebImageStore } from './web-images';

async function active(){
  const invoke=vi.fn(async(query:Record<string,unknown>)=>({id:query.file_id,size:1000,expected_size:0,local:{downloaded_size:0,is_downloading_active:true,path:'/private/secret'}}));
  const store=new WebImageStore('/private',invoke);
  store.remember({id:7,ready:false,mime:'application/zip',kind:'file',name:'test.zip',size:1000});
  await store.prepare(7);
  return {store,invoke};
}
describe('authorized download progress snapshots',()=>{
  it('publishes initial and changed byte counters, not paths or raw TDLib objects',async()=>{
    const {store}=await active();
    expect(store.progressSnapshot()).toEqual([{id:7,downloaded:0,total:1000}]);
    const file={id:7,size:1000,local:{is_downloading_active:true,downloaded_size:400,path:'/secret',key:'secret'}};
    expect(store.observe(file)).toBe(true);
    expect(store.observe(file)).toBe(false);
    expect(store.progressSnapshot()).toEqual([{id:7,downloaded:400,total:1000}]);
    const rows=store.progressSnapshot();rows[0].downloaded=1;
    expect(store.progressSnapshot()[0].downloaded).toBe(400);
  });
  it('does not publish unrelated or unauthorized ids, and drops completed transfers',async()=>{
    const {store}=await active();
    store.remember({id:8,ready:false,mime:'image/jpeg',kind:'image',name:'avatar',size:100});
    expect(store.observe({id:8,size:100,local:{downloaded_size:30,is_downloading_active:true}})).toBe(false);
    expect(store.observe({id:999,local:{downloaded_size:500,is_downloading_active:true}})).toBe(false);
    expect(store.progressSnapshot()).toHaveLength(1);
    expect(store.observe({id:7,size:1000,local:{downloaded_size:1000,is_downloading_completed:true}})).toBe(true);
    expect(store.progressSnapshot()).toEqual([]);
  });
  it('keeps zero for unknown totals and clamps invalid counters',async()=>{
    const {store}=await active();
    store.observe({id:7,size:0,expected_size:0,local:{downloaded_size:60,is_downloading_active:true}});
    expect(store.progressSnapshot()).toEqual([{id:7,downloaded:60,total:0}]);
    store.observe({id:7,size:NaN,expected_size:-3,local:{downloaded_size:-1,is_downloading_active:true}});
    expect(store.progressSnapshot()).toEqual([{id:7,downloaded:0,total:0}]);
    store.observe({id:7,size:100,local:{downloaded_size:200,is_downloading_active:true}});
    expect(store.progressSnapshot()).toEqual([{id:7,downloaded:100,total:100}]);
    store.dispose();expect(store.progressSnapshot()).toEqual([]);
  });
});
