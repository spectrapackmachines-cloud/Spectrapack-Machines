$ErrorActionPreference = 'Stop'
$desktopRoot = Join-Path $PSScriptRoot '../desktop'
Push-Location $desktopRoot
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Desktop dependency installation failed.' }
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Desktop verification failed.' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Desktop packaging failed.' }
    Get-ChildItem -LiteralPath '../artifacts/desktop' -Filter '*.exe' | ForEach-Object {
        $checksum = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        [IO.File]::WriteAllText($_.FullName + '.sha256', "$checksum  $($_.Name)`n")
        Write-Output "Built $($_.FullName)"
    }
} finally { Pop-Location }
