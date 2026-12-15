# Installs the Auto Captions panel into After Effects via CEP.
# Usage: powershell -ExecutionPolicy Bypass -File .\install.ps1

$ErrorActionPreference = "Stop"

$here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest    = Join-Path $env:APPDATA "Adobe\CEP\extensions\com.alvarcaptions.clone"
$cache   = "C:\Users\Administrator\Documents\Alvar Suite\cache\alvar_style_cache_v1"

Write-Host "source : $here"
Write-Host "target : $dest"

if (-not (Test-Path (Join-Path $here "CSXS\manifest.xml"))) {
  throw "manifest missing - run this from the captions-clone folder"
}
if (-not (Test-Path (Join-Path $here "tools\whisper\Release\whisper-cli.exe"))) {
  Write-Warning "whisper engine missing; Auto mode will not transcribe until it is present"
}

# 1. files
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Force -Path $dest | Out-Null
foreach ($d in "CSXS", "css", "js", "host", "presets", "previews") {
  Copy-Item (Join-Path $here $d) (Join-Path $dest $d) -Recurse -Force
}
foreach ($f in "index.html", "CSInterface.js") {
  Copy-Item (Join-Path $here $f) (Join-Path $dest $f) -Force
}

# 2. speech engine (kept out of the panel's source tree copy above)
New-Item -ItemType Directory -Force -Path (Join-Path $dest "tools\whisper") | Out-Null
if (Test-Path (Join-Path $here "tools\whisper\Release")) {
  Copy-Item (Join-Path $here "tools\whisper\Release") (Join-Path $dest "tools\whisper\Release") -Recurse -Force
}
foreach ($m in Get-ChildItem (Join-Path $here "tools\whisper") -Filter "ggml-*.bin" -ErrorAction SilentlyContinue) {
  Copy-Item $m.FullName (Join-Path $dest "tools\whisper") -Force
}

# 3. debug mode for an unsigned panel
foreach ($v in 9, 10, 11, 12, 13) {
  $key = "HKCU:\Software\Adobe\CSXS.$v"
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  Set-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -Type String
}

# 4. config
$ffmpeg = ""
foreach ($c in "C:\ffmpeg\bin\ffmpeg.exe", (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source) {
  if ($c -and (Test-Path $c)) { $ffmpeg = $c; break }
}

$cfg = [ordered]@{
  cacheDir     = $cache
  whisperBin   = (Join-Path $dest "tools\whisper\Release\whisper-cli.exe")
  whisperModel = (Join-Path $dest "tools\whisper\ggml-base.en.bin")
  ffmpeg       = $(if ($ffmpeg) { $ffmpeg } else { "ffmpeg" })
  font         = ""
  fontScale    = 1
  threads      = 4
}
$cfg | ConvertTo-Json | Set-Content (Join-Path $dest "config.json") -Encoding UTF8

# 5. check
[xml]$m = Get-Content (Join-Path $dest "CSXS\manifest.xml") -Raw
$size = [math]::Round(((Get-ChildItem -Recurse -File $dest | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host ""
Write-Host "installed $($m.ExtensionManifest.ExtensionBundleId) $($m.ExtensionManifest.ExtensionBundleVersion) ($size MB)"
Write-Host "cache   : $cache"
Write-Host "ffmpeg  : $($cfg.ffmpeg)"
Write-Host "model   : $(Test-Path $cfg.whisperModel)"
Write-Host ""
Write-Host "Restart After Effects, then Window > Extensions > Alvar Captions."
