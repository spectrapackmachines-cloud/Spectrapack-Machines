param([switch]$SkipDownload, [string]$ToolchainRoot)
$ErrorActionPreference = 'Stop'
$taskProject = Split-Path -Parent $PSScriptRoot
if (!$ToolchainRoot) { $ToolchainRoot = Join-Path $taskProject '.toolchains' }
$taskTools = Join-Path $ToolchainRoot 'android'
$taskBuild = Join-Path $taskProject 'android/.build'
$taskSource = Join-Path $taskProject 'android/app/src/main'
$taskArtifacts = Join-Path $taskProject 'artifacts/android'
$taskSigning = Join-Path $taskProject '.android-signing'

function Invoke-Checked([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Android tool failed: $([IO.Path]::GetFileName($Tool))" }
}

$taskBuild = [IO.Path]::GetFullPath($taskBuild)
$taskAndroidDirectory = [IO.Path]::GetFullPath((Join-Path $taskProject 'android'))
if (!$taskBuild.StartsWith($taskAndroidDirectory + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($taskBuild) -ne '.build') { throw 'Build cleanup target is outside the Android project.' }
if (Test-Path -LiteralPath $taskBuild) {
    if ((Get-Item -LiteralPath $taskBuild).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing to clean a linked build directory.' }
    Remove-Item -LiteralPath $taskBuild -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $taskTools,$taskBuild,$taskArtifacts,$taskSigning | Out-Null
$taskPackages = @(
    @{Name='platform-36_r02.zip'; Hash='2c1a80dd4d9f7d0e6dd336ec603d9b5c55a6f576'; Folder='platform'},
    @{Name='build-tools_r36_windows.zip'; Hash='f16ccffd34de8790dede813a6c7d8e2c11a27b50'; Folder='build-tools'}
)
foreach ($taskPackage in $taskPackages) {
    $taskArchive = Join-Path $taskTools "archives/$($taskPackage.Name)"
    if (!(Test-Path -LiteralPath $taskArchive)) {
        if ($SkipDownload) { throw 'Missing Android SDK archive.' }
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $taskArchive) | Out-Null
        Invoke-WebRequest -Uri "https://dl.google.com/android/repository/$($taskPackage.Name)" -OutFile $taskArchive
    }
    if ((Get-FileHash -LiteralPath $taskArchive -Algorithm SHA1).Hash.ToLowerInvariant() -ne $taskPackage.Hash) { throw 'Android SDK archive verification failed.' }
    $taskDestination = Join-Path $taskTools $taskPackage.Folder
    if (!(Test-Path -LiteralPath $taskDestination)) { Expand-Archive -LiteralPath $taskArchive -DestinationPath $taskDestination }
}

$taskAndroidJar = (Get-ChildItem -LiteralPath (Join-Path $taskTools 'platform') -Filter android.jar -Recurse | Select-Object -First 1).FullName
$taskAapt = (Get-ChildItem -LiteralPath (Join-Path $taskTools 'build-tools') -Filter aapt2.exe -Recurse | Select-Object -First 1).FullName
$taskBin = Split-Path -Parent $taskAapt
if (!$taskAndroidJar -or !$taskAapt) { throw 'Android SDK tools were not found.' }
if (!(Test-Path -LiteralPath (Join-Path $taskSigning 'signing.json')) -or !(Test-Path -LiteralPath (Join-Path $taskSigning 'spectra-crm.p12'))) { throw 'Restore the existing private Android signing identity before building an update. Do not generate a replacement key.' }
New-Item -ItemType Directory -Force -Path (Join-Path $taskBuild 'policy-tests') | Out-Null
Invoke-Checked 'javac' @('--release','8','-d',"$taskBuild/policy-tests","$taskSource/java/com/spectrapackmachines/crm/CrmUrls.java","$taskProject/android/tests/CrmUrlsTest.java")
Invoke-Checked 'java' @('-cp',"$taskBuild/policy-tests",'com.spectrapackmachines.crm.CrmUrlsTest')
Push-Location $taskProject
try { Invoke-Checked 'node' @('android/tests/exports.test.cjs'); Invoke-Checked 'node' @('android/tests/mobile.test.cjs') } finally { Pop-Location }

$taskSdk = Join-Path $taskTools 'sdk'
New-Item -ItemType Directory -Force -Path (Join-Path $taskSdk 'platforms'),(Join-Path $taskSdk 'build-tools') | Out-Null
$taskPlatform = Join-Path $taskSdk 'platforms/android-36'
if (!(Test-Path -LiteralPath $taskPlatform)) { New-Item -ItemType Junction -Path $taskPlatform -Target (Split-Path -Parent $taskAndroidJar) | Out-Null }
$taskBuildTools = Join-Path $taskSdk 'build-tools/36.0.0'
if (!(Test-Path -LiteralPath $taskBuildTools)) { New-Item -ItemType Junction -Path $taskBuildTools -Target $taskBin | Out-Null }
$taskPlatformTools = Join-Path $taskTools 'platform-tools-package/platform-tools'
if ((Test-Path -LiteralPath $taskPlatformTools) -and !(Test-Path -LiteralPath (Join-Path $taskSdk 'platform-tools'))) { New-Item -ItemType Junction -Path (Join-Path $taskSdk 'platform-tools') -Target $taskPlatformTools | Out-Null }
$taskGradleDirectory = Join-Path $ToolchainRoot 'gradle'
$taskGradleArchive = Join-Path $taskGradleDirectory 'gradle-8.13-bin.zip'
New-Item -ItemType Directory -Force -Path $taskGradleDirectory | Out-Null
if (!(Test-Path -LiteralPath $taskGradleArchive)) {
    if ($SkipDownload) { throw 'Missing Gradle archive.' }
    Invoke-WebRequest -Uri 'https://services.gradle.org/distributions/gradle-8.13-bin.zip' -OutFile $taskGradleArchive
}
$taskExpected = (Invoke-RestMethod -Uri 'https://services.gradle.org/distributions/gradle-8.13-bin.zip.sha256').Trim()
if ((Get-FileHash -LiteralPath $taskGradleArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskExpected) { throw 'Gradle verification failed.' }
$taskGradle = Join-Path $taskGradleDirectory 'gradle-8.13'
if (!(Test-Path -LiteralPath $taskGradle)) { Expand-Archive -LiteralPath $taskGradleArchive -DestinationPath $taskGradleDirectory }
$taskOldAndroidHome = $env:ANDROID_HOME
$taskOldGradleHome = $env:GRADLE_USER_HOME
try {
    $env:ANDROID_HOME = $taskSdk
    $env:GRADLE_USER_HOME = Join-Path $taskGradleDirectory 'cache'
    Invoke-Checked (Join-Path $taskGradle 'bin/gradle.bat') @('-p',(Join-Path $taskProject 'android'),'assembleRelease','--console=plain','--no-daemon')
} finally { $env:ANDROID_HOME = $taskOldAndroidHome; $env:GRADLE_USER_HOME = $taskOldGradleHome }
$taskMetadata = Get-Content -LiteralPath (Join-Path $taskProject 'android/app/build/outputs/apk/release/output-metadata.json') -Raw | ConvertFrom-Json
$taskVersion = $taskMetadata.elements[0].versionName
$taskVersionCode = $taskMetadata.elements[0].versionCode
$taskApkName = "Spectra-CRM-$taskVersion.apk"
$taskApk = Join-Path $taskArtifacts $taskApkName
Copy-Item -LiteralPath (Join-Path $taskProject 'android/app/build/outputs/apk/release/app-release.apk') -Destination $taskApk -Force
Invoke-Checked "$taskBin/apksigner.bat" @('verify','--verbose','--print-certs',$taskApk)
Invoke-Checked "$taskBin/zipalign.exe" @('-c','4',$taskApk)
$taskHash = (Get-FileHash -LiteralPath $taskApk -Algorithm SHA256).Hash.ToLowerInvariant()
"$taskHash  $taskApkName" | Set-Content -LiteralPath "$taskApk.sha256" -Encoding ascii
$taskPublic = Join-Path $taskProject 'public/downloads'
New-Item -ItemType Directory -Force -Path $taskPublic | Out-Null
Copy-Item -LiteralPath $taskApk -Destination (Join-Path $taskPublic $taskApkName) -Force
Copy-Item -LiteralPath "$taskApk.sha256" -Destination (Join-Path $taskPublic "$taskApkName.sha256") -Force
@{versionCode=$taskVersionCode;versionName=$taskVersion;url="https://spectrapackmachines.com/downloads/$taskApkName";sha256=$taskHash;notes='Update now downloads and verifies the APK inside CRM, then opens Android installation confirmation. Your login and CRM data stay saved.'} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskPublic 'android-release.json') -Encoding utf8
Write-Output "Signed APK and update manifest ready: $taskApk"
