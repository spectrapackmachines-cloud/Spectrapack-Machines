# One Windows Location Services reading. The parent enforces foreground consent.
$ErrorActionPreference = 'Stop'
try {
    Add-Type -AssemblyName System.Device
    $crmWatcher = New-Object System.Device.Location.GeoCoordinateWatcher
    try {
        $null = $crmWatcher.TryStart($false, [TimeSpan]::FromSeconds(12))
        $crmDeadline = [DateTime]::UtcNow.AddSeconds(3)
        while ($crmWatcher.Position.Location.IsUnknown -and [DateTime]::UtcNow -lt $crmDeadline -and $crmWatcher.Permission -ne 'Denied') { Start-Sleep -Milliseconds 200 }
        if ($crmWatcher.Permission -eq 'Denied') { Write-Output '{"error":"denied"}'; exit }
        $crmPoint = $crmWatcher.Position
        if ($crmPoint.Location.IsUnknown -or [double]::IsNaN($crmPoint.Location.HorizontalAccuracy)) { Write-Output '{"error":"unavailable"}'; exit }
        @{
            latitude = $crmPoint.Location.Latitude
            longitude = $crmPoint.Location.Longitude
            accuracy = $crmPoint.Location.HorizontalAccuracy
            capturedAt = $crmPoint.Timestamp.UtcDateTime.ToString('o')
        } | ConvertTo-Json -Compress
    } finally { $crmWatcher.Dispose() }
} catch { Write-Output '{"error":"unavailable"}' }
