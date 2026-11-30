param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Arguments
)

$command = ($Arguments -join ' ').Trim().ToLowerInvariant()
$androidScript = Join-Path $PSScriptRoot 'scripts\run-android.ps1'

if ($command -eq 'run dev build') {
  & powershell.exe -ExecutionPolicy Bypass -File $androidScript -ConnectedOnly
  exit $LASTEXITCODE
}

Write-Host 'Usage:' -ForegroundColor Cyan
Write-Host '  tsfm run dev build' -ForegroundColor White
Write-Host ''
Write-Host 'The production build command is not enabled.' -ForegroundColor Yellow
exit 1
