# Installs or updates the Auto Captions panel into After Effects via CEP.
# Usage: powershell -ExecutionPolicy Bypass -File .\install.ps1
# Custom/system folder: ... -Dest "C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\com.alvarcaptions.clone"

param(
  [string]$Dest = ""
)

$ErrorActionPreference = "Stop"

$here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$bundle  = "com.alvarcaptions.clone"
$defaultDest = Join-Path $env:APPDATA "Adobe\CEP\extensions\$bundle"
$docs = [Environment]::GetFolderPath("MyDocuments")
if (-not $docs) { $docs = Join-Path $env:USERPROFILE "Documents" }
$cache = Join-Path $docs "Alvar Suite\cache\alvar_style_cache_v1"

if (-not (Test-Path (Join-Path $here "CSXS\manifest.xml"))) {
  throw "manifest missing - run this from the captions-clone folder"
}
if (-not (Test-Path (Join-Path $here "tools\whisper\Release\whisper-cli.exe"))) {
  Write-Warning "whisper engine missing in source; any installed engine will be kept"
}

# Find existing panel installs so updates go where After Effects loads the panel.
$targets = @()
if ($Dest) {
  $targets += $Dest
} else {
  $roots = @(
    (Join-Path $env:APPDATA "Adobe\CEP\extensions"),
    "C:\Program Files (x86)\Common Files\Adobe\CEP\extensions",
    "C:\Program Files\Common Files\Adobe\CEP\extensions"
  )
  foreach ($root in $roots) {
    if (-not (Test-Path $root)) { continue }
    $found = Get-ChildItem $root -Recurse -Filter manifest.xml -ErrorAction SilentlyContinue |
      Where-Object { Select-String -LiteralPath $_.FullName -Pattern "com\.alvarcaptions\.clone" -Quiet -ErrorAction SilentlyContinue }
    foreach ($m in $found) {
      $ext = Split-Path (Split-Path $m.FullName -Parent) -Parent
      if ($targets -notcontains $ext) { $targets += $ext }
    }
  }
  if (-not $targets) { $targets = @($defaultDest) }
}

# Debug mode for an unsigned panel.
foreach ($v in 9, 10, 11, 12, 13) {
  $key = "HKCU:\Software\Adobe\CSXS.$v"
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  Set-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -Type String
}

$ffmpeg = ""
foreach ($c in "C:\ffmpeg\bin\ffmpeg.exe", (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source) {
  if ($c -and (Test-Path $c)) { $ffmpeg = $c; break }
}
if (-not $ffmpeg) { $ffmpeg = "ffmpeg" }

$srcWhisper = Join-Path $here "tools\whisper"

foreach ($dest in $targets) {
  Write-Host "source : $here"
  Write-Host "target : $dest"

  if (-not (Test-Path $dest)) {
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
  }
  try {
    $probe = Join-Path $dest ".write-test"
    Set-Content -Path $probe -Value "ok" -ErrorAction Stop
    Remove-Item $probe -Force
  } catch {
    throw "Cannot write to $dest. Run PowerShell as Administrator, or pass -Dest."
  }

  # Replace panel files, but keep config.json and installed whisper files.
  foreach ($d in "CSXS", "css", "js", "host", "presets", "previews") {
    $targetDir = Join-Path $dest $d
    if (Test-Path $targetDir) { Remove-Item $targetDir -Recurse -Force }
    Copy-Item (Join-Path $here $d) $targetDir -Recurse -Force
  }
  foreach ($f in "index.html", "CSInterface.js") {
    Copy-Item (Join-Path $here $f) (Join-Path $dest $f) -Force
  }

  # Copy whisper from source when present; otherwise keep the installed engine.
  if (Test-Path $srcWhisper) {
    $dstWhisper = Join-Path $dest "tools\whisper"
    New-Item -ItemType Directory -Force -Path $dstWhisper | Out-Null
    if (Test-Path (Join-Path $srcWhisper "Release")) {
      $dstRelease = Join-Path $dstWhisper "Release"
      New-Item -ItemType Directory -Force -Path $dstRelease | Out-Null
      Copy-Item (Join-Path $srcWhisper "Release\*") $dstRelease -Recurse -Force
    }
    foreach ($model in Get-ChildItem $srcWhisper -Filter "ggml-*.bin" -ErrorAction SilentlyContinue) {
      Copy-Item $model.FullName $dstWhisper -Force
    }
  }

  $cfgPath = Join-Path $dest "config.json"
  if (-not (Test-Path $cfgPath)) {
    $cfg = [ordered]@{
      cacheDir     = $cache
      whisperBin   = (Join-Path $dest "tools\whisper\Release\whisper-cli.exe")
      whisperModel = (Join-Path $dest "tools\whisper\ggml-base.en.bin")
      ffmpeg       = $ffmpeg
      font         = ""
      fontScale    = 1
      threads      = 4
    }
    $cfg | ConvertTo-Json | Set-Content $cfgPath -Encoding UTF8
  } else {
    try {
      $existing = Get-Content -Path $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
      $hasCache = $null -ne $existing.PSObject.Properties["cacheDir"]
      $currentCache = ""
      if ($hasCache -and $existing.cacheDir) { $currentCache = [string]$existing.cacheDir }
      $legacy = $currentCache.Replace("/", "\").StartsWith('C:\Users\Administrator\', [System.StringComparison]::OrdinalIgnoreCase)
      if (-not $currentCache -or $legacy) {
        if ($hasCache) { $existing.cacheDir = $cache }
        else { $existing | Add-Member -NotePropertyName cacheDir -NotePropertyValue $cache }
        $existing | ConvertTo-Json -Depth 10 | Set-Content $cfgPath -Encoding UTF8
        Write-Host "config : updated cacheDir in existing config.json"
      } else {
        Write-Host "config : kept existing config.json"
      }
    } catch {
      Write-Warning "config : could not update existing config.json ($($_.Exception.Message))"
    }
  }

  [xml]$m = Get-Content (Join-Path $dest "CSXS\manifest.xml") -Raw
  $size = [math]::Round(((Get-ChildItem -Recurse -File $dest | Measure-Object Length -Sum).Sum / 1MB), 1)
  Write-Host "installed $($m.ExtensionManifest.ExtensionBundleId) $($m.ExtensionManifest.ExtensionBundleVersion) ($size MB)"
  Write-Host "cache   : $cache"
  Write-Host "ffmpeg  : $ffmpeg"
  Write-Host "model   : $(Test-Path (Join-Path $dest 'tools\whisper\ggml-base.en.bin'))"
  Write-Host ""
}

Write-Host "Restart After Effects, then Window > Extensions > Alvar Captions."
