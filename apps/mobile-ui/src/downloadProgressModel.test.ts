import { describe, expect, it } from 'vitest';
import { downloadProgress, downloadProgressText } from './downloadProgressModel';

describe('download byte progress',()=>{
  it('uses actual bytes, floors percentages and reserves 100% for completion',()=>{
    expect(downloadProgress(375,1000)).toMatchObject({downloaded:375,total:1000,percent:37,preparing:false});
    expect(downloadProgress(999,1000).percent).toBe(99);
    expect(downloadProgress(1000,1000)).toMatchObject({percent:99,preparing:true});
    expect(downloadProgress(1000,1000,true).percent).toBe(100);
  });
  it('does not invent percentages for an unknown total',()=>{
    expect(downloadProgress(1048576,0)).toMatchObject({downloaded:1048576,total:0,percent:undefined});
    expect(downloadProgressText(1048576,0,'both')).toMatchObject({primary:'Calculando…',secondary:'1.0 MB descargados'});
  });
  it('clamps corrupt counters and overflows',()=>{
    expect(downloadProgress(-1,-20)).toMatchObject({downloaded:0,total:0,percent:undefined});
    expect(downloadProgress(NaN,Infinity).percent).toBeUndefined();
    expect(downloadProgress(200,100)).toMatchObject({downloaded:100,total:100,percent:99,preparing:true});
    expect(downloadProgress(4*1024**3,8*1024**3).percent).toBe(50);
  });
  it('renders the three selectable formats without losing accessible byte detail',()=>{
    expect(downloadProgressText(1024,4096,'percent')).toMatchObject({primary:'25%',secondary:undefined});
    expect(downloadProgressText(1024,4096,'bytes')).toMatchObject({primary:'1 KB de 4 KB',secondary:undefined});
    expect(downloadProgressText(1024,4096,'both')).toMatchObject({primary:'25%',secondary:'1 KB de 4 KB'});
    expect(downloadProgressText(1024,4096,'percent').description).toContain('1 KB de 4 KB');
  });
  it('does not show a false completed state while a file is being prepared',()=>{
    expect(downloadProgressText(4096,4096,'percent')).toMatchObject({primary:'Preparando archivo…',preparing:true});
  });
});
