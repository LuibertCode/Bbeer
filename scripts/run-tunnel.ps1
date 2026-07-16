# Keeps `expo start --tunnel` running for friends to connect over multiple
# days: if it crashes or the tunnel drops, it restarts automatically instead
# of silently staying dead. Leave this window open (minimizing is fine).
#
# Usage: powershell -ExecutionPolicy Bypass -File scripts/run-tunnel.ps1

Set-Location (Join-Path $PSScriptRoot "..")

while ($true) {
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Starting expo start --tunnel..." -ForegroundColor Cyan
  npx expo start --tunnel
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Dev server exited, restarting in 5s... (Ctrl+C to stop)" -ForegroundColor Yellow
  Start-Sleep -Seconds 5
}
