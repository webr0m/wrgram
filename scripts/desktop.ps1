param(
    [ValidateSet('check', 'run', 'publish', 'smoke', 'configure', 'data')][string]$Task = 'run',
    [string]$Configuration = 'Release'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$desktop = Join-Path $root 'apps\desktop\src\WRGram.Desktop'
$appData = Join-Path $env:LOCALAPPDATA 'WRGram\WebView2-PWA'

function Resolve-Dotnet {
    $local = Join-Path $root '.tools\dotnet8\dotnet.exe'
    if (Test-Path $local) { return $local }
    $command = Get-Command dotnet -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    throw 'Falta .NET 8 SDK. Instálalo desde https://dotnet.microsoft.com/download/dotnet/8.0 o colócalo en .tools\dotnet8.'
}

if ($Task -eq 'configure') {
    throw 'El escritorio PWA no necesita api_id/api_hash. Inicia sesión directamente en la ventana de WRGram. No se modificaron las credenciales antiguas.'
}
if ($Task -eq 'data') {
    New-Item -ItemType Directory -Path $appData -Force | Out-Null
    Start-Process explorer.exe $appData
    return
}

$dotnet = Resolve-Dotnet
Push-Location $root
try {
    & $dotnet build $desktop -c $Configuration --nologo
    if ($LASTEXITCODE -ne 0) { throw 'La compilación de escritorio falló.' }
    if ($Task -in @('check', 'publish', 'smoke')) {
        & $dotnet run --project 'apps\desktop\tests\WRGram.Desktop.PolicyTests' -c $Configuration
        if ($LASTEXITCODE -ne 0) { throw 'Las pruebas de seguridad del escritorio fallaron.' }
        & npm.cmd exec --yes --package=pnpm@12.18.0 -- pnpm exec vitest run scripts/desktop-shell.test.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Las pruebas del puente Windows fallaron.' }
    }
    if ($Task -eq 'check') { return }
    if ($Task -eq 'smoke') {
        & $dotnet run --project 'apps\desktop\tests\WRGram.Desktop.SmokeTests' -c $Configuration
        if ($LASTEXITCODE -ne 0) { throw 'La prueba real de WebView2 falló.' }
        return
    }
    if ($Task -eq 'publish') {
        # Keep the last legacy executable untouched until the new build is validated.
        $output = Join-Path $root 'artifacts\desktop\pwa-win-x64'
        & $dotnet publish $desktop -c $Configuration -r win-x64 --self-contained true `
            -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
            -p:EnableCompressionInSingleFile=true -p:DebugType=None -p:DebugSymbols=false `
            -p:AllowedReferenceRelatedFileExtensions=none -o $output
        if ($LASTEXITCODE -ne 0) { throw 'La generación del ejecutable falló.' }
        Write-Output "Ejecutable local: $output\WRGram.Desktop.exe"
        Write-Output 'Requiere WebView2 Runtime y acceso a https://wrgram.webrom.cc/app/. No se publicó en Internet.'
        return
    }
    $exe = Join-Path $desktop "bin\$Configuration\net8.0-windows\WRGram.Desktop.exe"
    if (-not (Test-Path $exe)) { throw "No se encontró $exe." }
    Start-Process $exe
}
finally { Pop-Location }
