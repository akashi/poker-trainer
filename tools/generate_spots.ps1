param(
    [string]$InputName = "",
    [int]$Count = 50,
    [string]$Preset = "GTO_EQ"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$RangeDir = "src/data/custom_ranges"
$DefaultRange = "src/data/ranges_9max.json"
$OutDir = "src/data/spots"

if (-not (Test-Path $RangeDir)) {
    New-Item -ItemType Directory -Path $RangeDir | Out-Null
}

if ([string]::IsNullOrWhiteSpace($InputName)) {
    Write-Host "Custom Range Directory: $RangeDir/"
    Get-ChildItem -Path $RangeDir -Filter "*.json" -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host "  - $($_.Name)"
    }
    $InputName = Read-Host "Enter range JSON filename (Press Enter for default)"
}

if ([string]::IsNullOrWhiteSpace($InputName)) {
    $RangeFile = $DefaultRange
} else {
    $FileName = if ($InputName -match '\.json$') { $InputName } else { "$InputName.json" }
    $RangeFile = Join-Path $RangeDir $FileName
}

if (-not (Test-Path $RangeFile)) {
    Write-Error "File not found: $RangeFile"
    exit 1
}

Write-Host "=== Poker Trainer Spot Batch Generator ==="
Write-Host "Range  : $RangeFile"
Write-Host "Count  : $Count"
Write-Host "Preset : $Preset"
Write-Host "Output : $OutDir"

node tools/generate_spots.mjs `
  --range "$RangeFile" `
  --count "$Count" `
  --preset "$Preset" `
  --out "$OutDir"
