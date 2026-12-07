# Installs or updates the Raid Forecast widget for EdgeStation.
# Run in PowerShell:  irm https://github.com/ACurry-Git/edgestation-raid-forecast/releases/latest/download/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$release = 'https://github.com/ACurry-Git/edgestation-raid-forecast/releases/latest/download'
$widget = Join-Path $env:APPDATA 'com.edgestation.dashboard\widgets\raid-forecast'

Write-Host 'Downloading Raid Forecast...'
$zip = Join-Path $env:TEMP 'raid-forecast-widget.zip'
Invoke-WebRequest "$release/widget.zip" -OutFile $zip
if (Test-Path $widget) { Remove-Item $widget -Recurse -Force }
Expand-Archive $zip -DestinationPath $widget -Force
Remove-Item $zip

Write-Host ''
Write-Host "Installed Raid Forecast in $widget."
Write-Host 'In EdgeStation: Settings > Widgets > Installed > Rescan, then add Raid Forecast to a page.'
