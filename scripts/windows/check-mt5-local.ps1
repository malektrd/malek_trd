# MALEK TRD local MT5 environment check
# Read-only diagnostics. Does not read credentials, modify settings, or install software.
$ErrorActionPreference = "Stop"
Write-Host "MALEK TRD - Local MT5 readiness check" -ForegroundColor Cyan
Write-Host ("Computer: {0}" -f $env:COMPUTERNAME)
Write-Host ("Windows: {0}" -f (Get-CimInstance Win32_OperatingSystem).Caption)
Write-Host ("PowerShell: {0}" -f $PSVersionTable.PSVersion)
$roots = @("$env:ProgramFiles\MetaTrader 5", "$env:ProgramFiles\MetaTrader 5 FTMO", "$env:ProgramFiles(x86)\MetaTrader 5", "$env:APPDATA\MetaQuotes\Terminal")
$found = @()
foreach ($root in $roots) {
  if (Test-Path $root) {
    $found += Get-ChildItem -Path $root -Filter terminal64.exe -File -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
  }
}
if ($found.Count -gt 0) {
  Write-Host "MT5 terminal(s) found:" -ForegroundColor Green
  $found | Sort-Object -Unique | ForEach-Object { Write-Host " - $_" }
} else {
  Write-Host "No standard MT5 terminal path found. This is not an error if MT5 is installed in a custom folder." -ForegroundColor Yellow
}
$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
Write-Host ("RAM: {0} GB" -f $ram)
Write-Host "No passwords, tokens, or account identifiers were read."