import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const bridge=readFileSync(new URL('./android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java',import.meta.url),'utf8');
function section(start:string,end:string){
  const at=bridge.indexOf(start);
  expect(at).toBeGreaterThanOrEqual(0);
  const until=bridge.indexOf(end,at+start.length);
  expect(until).toBeGreaterThan(at);
  return bridge.slice(at,until);
}

describe('Android attachment ownership at the native boundary',()=>{
  it.each([
    ['private void sendAttachment(', 'private void sendAlbum('],
    ['private void sendAlbum(', 'private void sendPaidMedia('],
    ['private void sendPaidMedia(', 'void pickedAlbum('],
    ['private void sendPoll(', 'private void answerPoll('],
    ['private void editMessageMedia(', 'private TdApi.InputMessageContent mediaContent('],
  ])('does not delete a source when TDLib merely creates the pending message: %s',(start,end)=>{
    const body=section(start,end);
    expect(body).toContain('.submitted();');
    expect(body).not.toContain('Files.delete');
    expect(body).not.toContain('.path.delete');
    expect(body).toContain('attachments.remove(');
  });

  it('makes all attachment media use the managed per-account upload path',()=>{
    expect(bridge).not.toContain('new TdApi.InputFileLocal(item.path');
    for(const type of ['photos','documents','animations','videos','music','voice','video_notes'])
      expect(bridge).toContain(`attachmentInput(item,"${type}")`);
    expect(bridge).toContain('item.prepare(activity.getNoBackupFilesDir(),session.slot,type,secret)');
    expect(bridge).toContain('if(item!=null)item.discard();');
    expect(bridge).toContain('for(Attachment item:attachments.values())item.discard();');
  });

  it('does not invalidate previous choices when selecting another poll or paid-media image',()=>{
    for(const method of ['attachment.pick','attachment.camera','attachment.album']){
      const arm=bridge.split(`case "${method}":`)[1].split('\n')[0];
      expect(arm).not.toContain('clearUnsent()');
    }
    expect(section('private void deviceGallery(', 'void galleryPermissionResult(')).not.toContain('clearUnsent()');
  });

  it('binds picker results to the original account, chat and forum topic',()=>{
    expect(bridge).toContain('owner=session.selfId;chat=session.activeChat;topic=session.activeTopic;');
    expect(bridge).toContain('session.selfId==answer.owner&&session.activeChat==answer.chat&&session.activeTopic==answer.topic');
    for(const [start,end] of [
      ['void picked(Uri uri)', 'private void shareImport('],
      ['void pickedAlbum(', 'private Attachment importPhoto('],
      ['void pickedVideoNote(', 'private void playDownloadedMedia('],
    ]){
      const body=section(start,end);
      expect(body.match(/attachmentContext\(answer\)/g)).toHaveLength(2);
      expect(body).toContain('!attachmentContext(answer)');
    }
  });

  it('rechecks async edit and paid-media confirmations after a draft is cancelled',()=>{
    expect(section('private void editMessageMedia(', 'private TdApi.InputMessageContent mediaContent('))
      .toContain('attachments.get(token)!=item');
    expect(section('private void sendPaidMedia(', 'void pickedAlbum('))
      .toContain('attachments.get(tokens[i])!=items.get(i)');
  });
});
