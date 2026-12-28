$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$destination = Join-Path $env:ProgramData 'obs-studio\plugins\liquid-chat-glass'
try {
    New-Item -ItemType Directory -Force (Join-Path $destination 'bin\64bit') | Out-Null
    New-Item -ItemType Directory -Force (Join-Path $destination 'data') | Out-Null
    Copy-Item (Join-Path $root 'obs-plugin\build\liquid-chat-glass.dll') (Join-Path $destination 'bin\64bit\liquid-chat-glass.dll') -Force
    Copy-Item (Join-Path $root 'obs-plugin\data\liquid-glass.effect') (Join-Path $destination 'data\liquid-glass.effect') -Force
    Write-Host "Installed: $destination"
    Write-Host 'Restart OBS when not streaming or recording. Existing scenes were not modified.'
} catch {
    Write-Error "Installation failed. If OBS is running, close it normally before updating the DLL. Otherwise check folder permissions or run PowerShell as administrator. $($_.Exception.Message)"
    exit 1
}
