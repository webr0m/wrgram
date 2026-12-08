// Default: read-only preparation. --apply installs only the hashed, prepared sources.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { approvedProgressPayload } from './deploy-download-progress-policy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const stage = path.join(root, '.tmp/download-progress-release');
const remote = 'C:/Users/ridro/wrgram-web', host = 'ridro@192.168.1.50';
const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-i', path.join(os.homedir(), '.ssh/minipc_opencode')];
const files = ['apps/api/src/telegram/tdlib.ts', 'apps/api/src/telegram/web-images.ts', 'packages/telegram/src/web-state.ts'];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64');
function ps(script) {
  return execFileSync('ssh', [...sshArgs, host, 'powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand',
    Buffer.from("$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';" + script, 'utf16le').toString('base64')],
  { encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 }).trim();
}

if (!process.argv.includes('--apply')) {
  fs.mkdirSync(stage, { recursive: true });
  const before = JSON.parse(ps(`$paths=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encode(files)}'))|ConvertFrom-Json;$out=@{};foreach($p in $paths){$out[$p]=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path '${remote}' $p)))};ConvertTo-Json -InputObject $out -Compress`));
  const manifest = { release: '.deploy-download-progress-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14), baseline: 'd2266ca', files: {} };
  for (const file of files) {
    const original = Buffer.from(before[file], 'base64');
    const baseline = execFileSync('git', ['show', `${manifest.baseline}:${file}`], { cwd: root, maxBuffer: 4 * 1024 * 1024 });
    const payload = approvedProgressPayload(original, baseline, fs.readFileSync(path.join(root, file)));
    for (const [folder, bytes] of [['before', original], ['payload', payload]]) {
      const destination = path.join(stage, folder, file);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, bytes);
    }
    manifest.files[file] = { before: hash(original), after: hash(payload) };
  }
  fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
  console.log('Prepared only; no remote writes.');
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));
  if (!/^\.deploy-download-progress-\d{14}$/.test(manifest.release)
    || JSON.stringify(Object.keys(manifest.files)) !== JSON.stringify(files)) throw new Error('Invalid prepared manifest.');
  for (const file of files) {
    if (hash(fs.readFileSync(path.join(stage, 'payload', file))) !== manifest.files[file].after
      || hash(fs.readFileSync(path.join(root, file))) !== manifest.files[file].after) throw new Error('Prepared/local source changed: ' + file);
  }
  ps(`$p='${remote}/${manifest.release}';if(Test-Path -LiteralPath $p){throw 'Release directory already exists'};New-Item -ItemType Directory -Path $p|Out-Null`);
  execFileSync('tar', ['-cf', path.join(stage, 'payload.tar'), '-C', path.join(stage, 'payload'), ...files], { stdio: 'inherit' });
  const destination = `${host}:${remote}/${manifest.release}`;
  execFileSync('scp', [...sshArgs, path.join(stage, 'payload.tar'), `${destination}/payload.tar`], { stdio: 'inherit', timeout: 60000 });
  const script = `$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root='${remote}';$stage=Join-Path $root '${manifest.release}';$backup=Join-Path $stage 'backup'
$files=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encode(manifest.files)}'))|ConvertFrom-Json
foreach($entry in $files.PSObject.Properties){$f=Join-Path $root $entry.Name;if((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower() -ne $entry.Value.before){throw ('Source changed since preparation: '+$entry.Name)}}
& tar -xf (Join-Path $stage 'payload.tar') -C $stage
if($LASTEXITCODE -ne 0){throw 'Unpack failed'}
foreach($entry in $files.PSObject.Properties){$saved=Join-Path $backup $entry.Name;New-Item -ItemType Directory -Path (Split-Path $saved) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $root $entry.Name) -Destination $saved}
function Restart-Api {
 $ids=@(Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue|Select-Object -ExpandProperty OwningProcess -Unique)
 foreach($id2 in $ids){$p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$id2);if($p.Name -ne 'node.exe' -or $p.CommandLine -notlike '*wrgram-web*'){throw 'Unexpected API port owner'}}
 Stop-ScheduledTask -TaskName 'wrgram-web-api' -ErrorAction SilentlyContinue
 Start-Sleep -Seconds 1
 foreach($id2 in $ids){Stop-Process -Id $id2 -Force -ErrorAction SilentlyContinue}
 $left=@(Get-CimInstance Win32_Process|Where-Object{$_.Name -in @('cmd.exe','node.exe') -and $_.CommandLine -and $_.CommandLine -like '*wrgram-web*' -and ($_.CommandLine -like '*run-api.cmd*' -or $_.CommandLine -like '*src\\index.ts*' -or $_.CommandLine -like '*src/index.ts*')})
 foreach($p in $left){Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue}
 Start-ScheduledTask -TaskName 'wrgram-web-api'
 for($n=0;$n -lt 12;$n++){Start-Sleep -Seconds 2;try{if((Invoke-WebRequest -Uri 'http://127.0.0.1:8788/health' -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200){return}}catch{}}
 throw 'API health failed'
}
try{
 foreach($entry in $files.PSObject.Properties){$f=Join-Path $root $entry.Name;Copy-Item -LiteralPath (Join-Path $stage $entry.Name) -Destination $f;if((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower() -ne $entry.Value.after){throw ('Installed hash mismatch: '+$entry.Name)}}
 $typecheck=Join-Path $root 'apps/api/tsconfig${manifest.release}.json'
 if(Test-Path -LiteralPath $typecheck){throw 'Deployment typecheck config already exists'}
 '{"extends":"./tsconfig.json","exclude":["src/**/*.test.ts"]}'|Set-Content -LiteralPath $typecheck -Encoding UTF8
 Push-Location $root
 try{& (Join-Path $root 'node_modules/.bin/tsc.cmd') -p $typecheck --pretty false;if($LASTEXITCODE -ne 0){throw 'Remote production TypeScript check failed'}}finally{Pop-Location;Remove-Item -LiteralPath $typecheck -Force}
 Restart-Api
 foreach($entry in $files.PSObject.Properties){if((Get-FileHash -LiteralPath (Join-Path $root $entry.Name) -Algorithm SHA256).Hash.ToLower() -ne $entry.Value.after){throw 'Post-restart hash mismatch'}}
 Set-Content -LiteralPath (Join-Path $stage 'release.txt') -Value '${manifest.release}' -Encoding ASCII
 'Gateway updated; three hashes verified; health=200; sessions preserved.'
}catch{
 foreach($entry in $files.PSObject.Properties){Copy-Item -LiteralPath (Join-Path $backup $entry.Name) -Destination (Join-Path $root $entry.Name)}
 try{Restart-Api}catch{}
 throw
}`;
  fs.writeFileSync(path.join(stage, 'apply.ps1'), script);
  execFileSync('scp', [...sshArgs, path.join(stage, 'apply.ps1'), `${destination}/apply.ps1`], { stdio: 'inherit', timeout: 60000 });
  console.log(ps(`$code=Get-Content -Raw -LiteralPath '${remote}/${manifest.release}/apply.ps1';& ([ScriptBlock]::Create($code))`));
}
