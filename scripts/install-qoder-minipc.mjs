// Explicit private-service install only. Never updates the deployed Telegram gateway.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseEnv } from 'node:util';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const stage = path.join(root, 'artifacts/wria-qoder-service');
const env = parseEnv(fs.readFileSync(path.join(root, '.env'), 'utf8'));
if (env.WRGRAM_QODER_AUTH_MODE !== 'pat' || !env.QODER_PERSONAL_ACCESS_TOKEN?.trim())
  throw new Error('A private PAT must already be configured in the local .env.');
const host = 'ridro@192.168.1.50', remote = 'C:/Users/ridro/wria-qoder';
const release = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-i', path.join(os.homedir(), '.ssh/minipc_opencode')];
function ps(script, input) {
  return execFileSync('ssh', [...sshArgs, host, 'powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand',
    Buffer.from("$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';" + script, 'utf16le').toString('base64')],
  { input, encoding: 'utf8', timeout: 240_000, maxBuffer: 2 * 1024 * 1024 }).trim();
}
const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));
if (createHash('sha256').update(fs.readFileSync(path.join(stage, 'service.mjs'))).digest('hex') !== manifest.serviceSha256)
  throw new Error('Prepared service checksum changed.');
// The token is not placed in the archive, command line, manifest, or a local copy.
execFileSync('npm.cmd', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: stage, stdio: 'inherit', shell: true, timeout: 120_000 });
const payload = path.join(stage, 'service.tar');
execFileSync('tar', ['-cf', payload, '-C', stage, 'service.mjs', 'package.json', 'package-lock.json', 'manifest.json'], { stdio: 'inherit' });
console.log(ps(`
$root='${remote}'
if(Test-Path -LiteralPath $root){throw 'Private service directory already exists; review it before replacing anything.'}
if(Get-ScheduledTask -TaskName 'wria-qoder-private' -ErrorAction SilentlyContinue){throw 'Private task already exists.'}
if(@(Get-NetTCPConnection -LocalPort 8789 -State Listen -ErrorAction SilentlyContinue).Count){throw 'Private port is occupied.'}
New-Item -ItemType Directory -Path "$root/releases/${release}","$root/.private","$root/logs" -Force | Out-Null
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls $root /inheritance:r /grant:r ('*'+$me+':(OI)(CI)F') '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-19:(OI)(CI)RX' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Root ACL failed'}
& icacls "$root/logs" /grant '*S-1-5-19:(OI)(CI)M' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Log ACL failed'}
'Private service directories created; existing gateway untouched.'
`));
execFileSync('scp', [...sshArgs, payload, `${host}:${remote}/releases/${release}/service.tar`], { stdio: 'inherit', timeout: 60_000 });
console.log(ps(`
$release='${remote}/releases/${release}'
& tar -xf "$release/service.tar" -C $release
if($LASTEXITCODE -ne 0){throw 'Private payload extraction failed'}
if((Get-FileHash "$release/service.mjs" -Algorithm SHA256).Hash.ToLower() -ne '${manifest.serviceSha256}'){throw 'Remote service checksum mismatch'}
Push-Location $release
try {
 & npm.cmd ci --ignore-scripts --omit=dev --no-audit --no-fund
 if($LASTEXITCODE -ne 0){throw 'Private service dependency installation failed'}
 & node 'node_modules/@qoder-ai/qoder-agent-sdk/scripts/postinstall.cjs'
 if($LASTEXITCODE -ne 0){throw 'Verified Qoder runtime installation failed'}
} finally { Pop-Location }
'Private payload and verified runtime installed.'
`));
// SSH stdin is encrypted transport; the remote script does not echo the payload.
const config = JSON.stringify({ pat: env.QODER_PERSONAL_ACCESS_TOKEN, model: env.WRGRAM_QODER_MODEL || 'mmodel_latest' });
console.log(ps(`
$config=[Console]::In.ReadToEnd() | ConvertFrom-Json
if([string]::IsNullOrWhiteSpace($config.pat) -or $config.pat -match '[\\r\\n]'){throw 'Invalid private credential'}
if($config.model -notmatch '^[a-zA-Z0-9_./:-]{1,100}$'){throw 'Invalid model'}
$file='${remote}/.private/qoder.env'
if(Test-Path -LiteralPath $file){throw 'Private credential file already exists'}
$lines=@('WRGRAM_QODER_AUTH_MODE=pat','WRGRAM_QODER_ENABLED=true',('WRGRAM_QODER_MODEL='+$config.model),'PORT=8789',('QODER_PERSONAL_ACCESS_TOKEN='+$config.pat))
[IO.File]::WriteAllLines($file,$lines,(New-Object Text.UTF8Encoding($false)))
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls $file /inheritance:r /grant:r ('*'+$me+':F') '*S-1-5-18:F' '*S-1-5-32-544:F' '*S-1-5-19:R' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Private credential ACL failed'}
$config=$null;$lines=$null
'Private credential installed with restricted ACL; not printed.'
`, config));
console.log(ps(`
$root='${remote}';$release="$root/releases/${release}"
$node=(Get-Command node).Source
$runner=@('@echo off',('cd /d "'+$release.Replace('/','\\')+'"'),('"'+$node+'" --env-file="'+$root.Replace('/','\\')+'\\.private\\qoder.env" "'+$release.Replace('/','\\')+'\\service.mjs" >>"'+$root.Replace('/','\\')+'\\logs\\stdout.log" 2>>"'+$root.Replace('/','\\')+'\\logs\\stderr.log"'),'exit /b %errorlevel%')
[IO.File]::WriteAllLines("$root/run.cmd",$runner,[Text.Encoding]::ASCII)
$action=New-ScheduledTaskAction -Execute 'C:\\Windows\\System32\\cmd.exe' -Argument ('/d /c "'+$root.Replace('/','\\')+'\\run.cmd"') -WorkingDirectory $root.Replace('/','\\')
$principal=New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\\LOCAL SERVICE' -LogonType ServiceAccount -RunLevel Limited
$trigger=New-ScheduledTaskTrigger -AtStartup
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'wria-qoder-private' -Action $action -Principal $principal -Trigger $trigger -Settings $settings -Description 'Private loopback-only WRIA Qoder models; no Telegram or public ingress.' | Out-Null
Start-ScheduledTask -TaskName 'wria-qoder-private'
[pscustomobject]@{Task='wria-qoder-private';Release='${release}';ServiceSha256='${manifest.serviceSha256}';RunAs='LOCAL SERVICE';Listen='127.0.0.1:8789';GatewayTaskUnchanged=$true} | ConvertTo-Json -Compress
`));
