// Scoped gateway rollout: patch the deployed sources, never replace them with an unrelated local tree.
// Default prepares and hashes a release; --apply installs that exact prepared payload with rollback.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assertReviewedCallUpgrade,hasCompleteCallRpc} from './deploy-web-calls-policy.mjs';
const root=path.resolve(import.meta.dirname,'..'),stage=path.join(root,'.tmp/web-calls-release');
const key=path.join(os.homedir(),'.ssh/minipc_opencode'),host='ridro@192.168.1.50',remote='C:\\Users\\ridro\\wrgram-web';
const sshArgs=['-o','BatchMode=yes','-o','ConnectTimeout=10','-i',key];
const ps=script=>execFileSync('ssh',[...sshArgs,host,'powershell','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from("$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; "+script,'utf16le').toString('base64')],{encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024}).split('\n').filter(l=>!l.startsWith('#< CLIXML')&&!l.startsWith('<Objs')).join('\n').trim();
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const callsFile='apps/api/src/telegram/web-calls.ts';
const reviewedCallsHash=process.argv.find(arg=>arg.startsWith('--expected-calls-sha256='))?.split('=')[1];
if(reviewedCallsHash!==undefined&&!/^[a-f0-9]{64}$/.test(reviewedCallsHash))throw new Error('Invalid reviewed call-engine SHA-256.');
const files=['apps/api/src/telegram/tdlib.ts','apps/api/src/telegram/rpc.ts','apps/api/src/telegram/routes.ts','packages/telegram/src/web-protocol.ts',callsFile];
function replaceOnce(source,before,after){
  const eol=source.includes('\r\n')?'\r\n':'\n';before=before.replaceAll('\n',eol);after=after.replaceAll('\n',eol);
  if(source.includes(after))return source;
  if(source.split(before).length!==2)throw new Error('Deployed source does not have exactly one expected integration point: '+before.slice(0,90));
  return source.replace(before,after);
}
if(!process.argv.includes('--apply')){
  fs.mkdirSync(stage,{recursive:true});
  const encoded=Buffer.from(JSON.stringify(files)).toString('base64');
  const output=ps(`$paths=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}'))|ConvertFrom-Json; $out=@{}; foreach($p in $paths){$f=Join-Path '${remote}' $p;if(Test-Path -LiteralPath $f){$out[$p]=[Convert]::ToBase64String([IO.File]::ReadAllBytes($f))}else{$out[$p]=$null}}; ConvertTo-Json -InputObject $out -Compress`);
  const before=JSON.parse(output),manifest={release:'.deploy-calls-'+new Date().toISOString().replace(/\D/g,'').slice(0,14),files:{}};
  const localProtocol=fs.readFileSync(path.join(root,'packages/telegram/src/web-protocol.ts'),'utf8');
  const types=localProtocol.slice(localProtocol.indexOf('export interface WebCallSummary'),localProtocol.indexOf('/** Estado de autenticación'));
  for(const file of files){
    const original=before[file]===null?null:Buffer.from(before[file],'base64');
    let text=original?.toString('utf8')??'';
    if(file===callsFile){
      const desired=fs.readFileSync(path.join(root,file),'utf8');
      assertReviewedCallUpgrade(original,Buffer.from(desired,'utf8'),reviewedCallsHash);
      text=desired;
    }else if(file.endsWith('/tdlib.ts')){
      text=replaceOnce(text,"import type { TelegramWebConfig } from './config';","import type { TelegramWebConfig } from './config';\nimport { WebCalls } from './web-calls';");
      text=replaceOnce(text,'  private disposed = false;',`  private disposed = false;
  private webCalls?:WebCalls;
  private calls():WebCalls { return this.webCalls??=new WebCalls(query=>this.invoke(query),()=>this.meId,event=>{for(const listener of this.listeners){try{listener(event);}catch{/* closed SSE */}}},peer=>displayName(this.users.get(peer))||'Contacto de Telegram'); }
  callSnapshot(){return this.webCalls?.snapshot()??null;}`);
      text=replaceOnce(text,'    switch (update._) {',`    switch (update._) {
      case 'updateCall': this.calls().update(update.call); break;
      case 'updateNewCallSignalingData': this.webCalls?.signal(update.call_id,update.data); break;`);
      text=replaceOnce(text,'  async webOperation(method: string, params: Record<string, unknown>): Promise<unknown> {\n    this.requireReady();',`  async webOperation(method: string, params: Record<string, unknown>): Promise<unknown> {
    this.requireReady();
    if(method.startsWith('call.'))return this.calls().operation(method,params);`);
      text=replaceOnce(text,'    this.disposed = true;','    await this.webCalls?.close().catch(()=>undefined);\n    this.disposed = true;');
    }else if(file.endsWith('/rpc.ts')){
      if(!hasCompleteCallRpc(text)){
      const hasOpen=text.includes("'call.open'");
      text=replaceOnce(text,'export const WEB_METHODS = [',"export const WEB_METHODS = [\n  "+(hasOpen?'':"'call.open',")+"'call.capabilities','call.accept','call.state','call.signal','call.end','call.ping',");
      const handlers="    case 'call.capabilities': case 'call.accept': case 'call.state': case 'call.signal': case 'call.end': case 'call.ping':\n    case 'call.open': return session.webOperation(method, params);";
      text=hasOpen?replaceOnce(text,"    case 'call.open': return session.webOperation(method, params);",handlers)
        :replaceOnce(text,"    case 'calls.list': return session.webOperation(method, params);",handlers+"\n    case 'calls.list': return session.webOperation(method, params);");
      }
    }else if(file.endsWith('/routes.ts')){
      text=replaceOnce(text,"    send({ type: 'state', snapshot: true, state: session.stateSnapshot() });","    send({ type: 'state', snapshot: true, state: session.stateSnapshot() });\n    send({type:'call',call:session.callSnapshot()});");
    }else{
      text=replaceOnce(text,"import type { WebState } from './web-state';","import type { WebState } from './web-state';\n"+types.trimEnd());
      text=replaceOnce(text,'export type TelegramWebEvent =','export type TelegramWebEvent =\n  | WebCallEvent');
    }
    const payload=Buffer.from(text,'utf8');
    const destination=path.join(stage,'payload',file);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,payload);
    const saved=path.join(stage,'before',file);if(original){fs.mkdirSync(path.dirname(saved),{recursive:true});fs.writeFileSync(saved,original);}
    manifest.files[file]={before:original?hash(original):null,after:hash(payload)};
  }
  fs.writeFileSync(path.join(stage,'manifest.json'),JSON.stringify(manifest,null,2));
  console.log(JSON.stringify(manifest,null,2));console.log('Prepared only; no remote writes.');
}else{
  const manifest=JSON.parse(fs.readFileSync(path.join(stage,'manifest.json'),'utf8'));
  for(const [file,entry]of Object.entries(manifest.files))if(hash(fs.readFileSync(path.join(stage,'payload',file)))!==entry.after)throw new Error('Prepared source changed: '+file);
  const release=manifest.release;
  ps(`New-Item -ItemType Directory -Path '${remote}\\${release}' -Force | Out-Null`);
  execFileSync('tar',['-cf',path.join(stage,'payload.tar'),'-C',path.join(stage,'payload'),...files],{stdio:'inherit'});
  execFileSync('scp',[...sshArgs,path.join(stage,'payload.tar'),`${host}:C:/Users/ridro/wrgram-web/${release}/payload.tar`],{stdio:'inherit',timeout:30000});
  const manifest64=Buffer.from(JSON.stringify(manifest.files)).toString('base64');
  const script=`$ErrorActionPreference='Stop'
$root='${remote}'; $stage=Join-Path $root '${release}'; $backup=Join-Path $stage 'backup'
$files=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${manifest64}'))|ConvertFrom-Json
foreach($p in $files.PSObject.Properties){$f=Join-Path $root $p.Name;if($null -eq $p.Value.before){if(Test-Path -LiteralPath $f){throw ('New source already exists: '+$p.Name)}}elseif((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower() -ne $p.Value.before){throw ('Source changed since preparation: '+$p.Name)}}
& tar -xf (Join-Path $stage 'payload.tar') -C $stage
if($LASTEXITCODE -ne 0){throw 'Unpack failed'}
foreach($p in $files.PSObject.Properties){$f=Join-Path $root $p.Name;if($null -ne $p.Value.before){$saved=Join-Path $backup $p.Name;New-Item -ItemType Directory -Path (Split-Path $saved) -Force|Out-Null;Copy-Item -LiteralPath $f -Destination $saved}}
function Restart-Api {
 $ids=@(Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue|Select-Object -ExpandProperty OwningProcess -Unique)
 foreach($id2 in $ids){$p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$id2);if($p.Name -ne 'node.exe' -or $p.CommandLine -notlike '*wrgram-web*'){throw 'Unexpected API port owner'}}
 Stop-ScheduledTask -TaskName 'wrgram-web-api' -ErrorAction SilentlyContinue
 Start-Sleep -Seconds 1
 foreach($id2 in $ids){Stop-Process -Id $id2 -Force -ErrorAction SilentlyContinue}
 $left=@(Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('cmd.exe','node.exe') -and $_.CommandLine -and $_.CommandLine -like '*wrgram-web*' -and ($_.CommandLine -like '*run-api.cmd*' -or $_.CommandLine -like '*src\index.ts*' -or $_.CommandLine -like '*src/index.ts*') })
 foreach($p in $left){Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue}
 Start-ScheduledTask -TaskName 'wrgram-web-api'
 for($n=0;$n -lt 12;$n++){Start-Sleep -Seconds 2;try{if((Invoke-WebRequest -Uri 'http://127.0.0.1:8788/health' -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200){return}}catch{}}
 throw 'API health failed'
}
try{
 foreach($p in $files.PSObject.Properties){$f=Join-Path $root $p.Name;New-Item -ItemType Directory -Path (Split-Path $f) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $stage $p.Name) -Destination $f;if((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower() -ne $p.Value.after){throw ('Installed hash mismatch: '+$p.Name)}}
 Push-Location $root
 try {
  # Keep the temporary config next to the API config so explicit TDLib type packages
  # resolve through apps/api/node_modules, just as in the normal production check.
  $typecheck=Join-Path $root 'apps/api/tsconfig${release}.json'
  if(Test-Path -LiteralPath $typecheck){throw 'Deployment typecheck config already exists'}
  '{"extends":"./tsconfig.json","exclude":["src/**/*.test.ts"]}' | Set-Content -LiteralPath $typecheck -Encoding UTF8
  try {
   & (Join-Path $root 'node_modules\\.bin\\tsc.cmd') -p $typecheck --pretty false
   if($LASTEXITCODE -ne 0){throw 'Remote production TypeScript check failed'}
  } finally { Remove-Item -LiteralPath $typecheck -Force }
 } finally { Pop-Location }
 Restart-Api
 Set-Content -LiteralPath (Join-Path $stage 'release.txt') -Value '${release}' -Encoding ASCII
 'Gateway updated; health=200; user sessions were not deleted.'
}catch{
 foreach($p in $files.PSObject.Properties){$f=Join-Path $root $p.Name;if($null -eq $p.Value.before){Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue}else{Copy-Item -LiteralPath (Join-Path $backup $p.Name) -Destination $f}}
 try{Restart-Api}catch{}
 throw
}`;
  fs.writeFileSync(path.join(stage,'apply.ps1'),script);
  execFileSync('scp',[...sshArgs,path.join(stage,'apply.ps1'),`${host}:C:/Users/ridro/wrgram-web/${release}/apply.ps1`],{stdio:'inherit',timeout:30000});
  // ExecutionPolicy may block .ps1 files on the miniPC; run the same verified script from a script block.
  console.log(ps(`$code=Get-Content -Raw -LiteralPath '${remote}\\${release}\\apply.ps1'; & ([ScriptBlock]::Create($code))`));
}
