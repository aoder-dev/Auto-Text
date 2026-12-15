# Removes the Auto Captions panel. Leaves the style cache untouched.
# Usage: powershell -ExecutionPolicy Bypass -File .\uninstall.ps1

$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\com.alvarcaptions.clone"

if (Test-Path $dest) {
  $size = [math]::Round(((Get-ChildItem -Recurse -File $dest | Measure-Object Length -Sum).Sum / 1MB), 1)
  Remove-Item $dest -Recurse -Force
  Write-Host "removed $dest ($size MB)"
} else {
  Write-Host "not installed: $dest"
}

Write-Host "Close and reopen After Effects to unload the panel."
