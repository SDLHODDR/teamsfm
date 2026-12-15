param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Arguments
)

$command = ($Arguments -join ' ').Trim().ToLowerInvariant()
$androidDirectory = Join-Path $PSScriptRoot 'android'
$debugKeystore = Join-Path $env:USERPROFILE '.android\debug.keystore'

if ($command -in @('localhost', 'run localhost', 'android localhost')) {
  $localEnvSource = Join-Path $PSScriptRoot '.env.local.disabled'
  $localEnvDestination = Join-Path $PSScriptRoot '.env.local'

  if (-not (Test-Path -LiteralPath $localEnvSource)) {
    Write-Error "Local environment template was not found at $localEnvSource."
    exit 1
  }

  Copy-Item -LiteralPath $localEnvSource -Destination $localEnvDestination -Force
  Write-Host 'Local environment enabled from .env.local.disabled.' -ForegroundColor Green

  $adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
  if (Test-Path -LiteralPath $adb) {
    & $adb reverse tcp:8080 tcp:8080 | Out-Null
    & $adb reverse tcp:8081 tcp:8081 | Out-Null
    Write-Host 'ADB forwarding enabled for local API and Metro.' -ForegroundColor Green
  } else {
    Write-Warning "ADB was not found at $adb. Start an Android emulator/device and configure ADB forwarding manually if needed."
  }

  & npx.cmd expo run:android
  exit $LASTEXITCODE
}

if ($command -eq 'run dev build') {
  $androidScript = Join-Path $PSScriptRoot 'scripts\run-android.ps1'
  & powershell.exe -ExecutionPolicy Bypass -File $androidScript -ConnectedOnly
  exit $LASTEXITCODE
}

if ($command -in @('build apk', 'apk build', 'run apk build', 'build debug apk', 'build apk debug', 'debug apk build')) {
  $buildVariants = @('debug')
} elseif ($command -in @('build release apk', 'build apk release', 'release apk build')) {
  $buildVariants = @('release')
} elseif ($command -in @('build apks', 'build apk both', 'build both apks', 'build debug and release')) {
  $buildVariants = @('debug', 'release')
} else {
  $buildVariants = @()
}

if ($buildVariants.Count -gt 0) {
  $localEnvPath = Join-Path $PSScriptRoot '.env.local'
  if (-not (Test-Path -LiteralPath $localEnvPath)) {
    Write-Error "Local environment file was not found at $localEnvPath."
    exit 1
  }

  $apiEnvLine = Get-Content -LiteralPath $localEnvPath | Where-Object { $_ -match '^\s*EXPO_PUBLIC_API_BASE_URL\s*=' } | Select-Object -First 1
  if (-not $apiEnvLine) {
    Write-Error "EXPO_PUBLIC_API_BASE_URL is missing from $localEnvPath."
    exit 1
  }

  $env:APP_ENV = 'debug'
  $env:EXPO_PUBLIC_API_BASE_URL = ($apiEnvLine -replace '^\s*EXPO_PUBLIC_API_BASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
  Write-Host "Using API base URL: $env:EXPO_PUBLIC_API_BASE_URL" -ForegroundColor Green
  Write-Host 'Regenerating the Android project...' -ForegroundColor Cyan
  & npx.cmd expo prebuild --platform android
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }

  # A normal React Native debug variant expects Metro on port 8081. For tablet
  # testing without a cable, make the standalone debug APK embed its JS bundle.
  $androidBuildGradle = Join-Path $androidDirectory 'app\build.gradle'
  $buildGradleContent = Get-Content -LiteralPath $androidBuildGradle -Raw
  if ($buildGradleContent -notmatch '(?m)^\s*debuggableVariants\s*=\s*\[\]') {
    $buildGradleContent = $buildGradleContent -replace '(?m)^\s*// debuggableVariants = \["liteDebug", "prodDebug"\]\s*$', '    debuggableVariants = []'
    Set-Content -LiteralPath $androidBuildGradle -Value $buildGradleContent -NoNewline
  }

  foreach ($variant in $buildVariants) {
    $gradleTask = if ($variant -eq 'release') { 'app:assembleRelease' } else { 'app:assembleDebug' }
    $variantName = $variant.Substring(0, 1).ToUpperInvariant() + $variant.Substring(1)

    Push-Location $androidDirectory
    try {
      Write-Host "Building the $variantName APK without a connected device..." -ForegroundColor Cyan
      & .\gradlew.bat $gradleTask
      if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
      }
    } finally {
      Pop-Location
    }

    $sourceApkPath = Join-Path $androidDirectory "app\build\outputs\apk\$variant\app-$variant.apk"
    $outputDirectory = Join-Path $PSScriptRoot "apks\$variant"
    $outputApkPath = Join-Path $outputDirectory "teamsfm-$variant.apk"

    if (-not (Test-Path -LiteralPath $sourceApkPath)) {
      Write-Error "The $variantName build completed but the APK was not found at $sourceApkPath."
      exit 1
    }

    New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
    Copy-Item -LiteralPath $sourceApkPath -Destination $outputApkPath -Force
    Write-Host "APK created at: $outputApkPath" -ForegroundColor Green
  }

  exit 0
}

if ($command -in @('android sha1', 'maps sha1', 'get sha1')) {
  if (-not (Test-Path -LiteralPath $debugKeystore)) {
    Write-Error "Android debug keystore was not found at $debugKeystore. Build or run an Android app once, then retry."
    exit 1
  }

  $keytool = Get-Command keytool.exe -ErrorAction SilentlyContinue
  if (-not $keytool) {
    Write-Error 'keytool.exe was not found on PATH. Install a JDK or add its bin folder to PATH.'
    exit 1
  }

  & $keytool.Source -list -v -keystore $debugKeystore -alias androiddebugkey -storepass android -keypass android
  exit $LASTEXITCODE
}

Write-Host 'Usage:' -ForegroundColor Cyan
Write-Host '  tsfm localhost' -ForegroundColor White
Write-Host '  tsfm run dev build' -ForegroundColor White
Write-Host '  tsfm android sha1' -ForegroundColor White
Write-Host '  tsfm build debug apk' -ForegroundColor White
Write-Host '  tsfm build release apk' -ForegroundColor White
Write-Host '  tsfm build apks' -ForegroundColor White
Write-Host ''
Write-Host 'APK builds do not require a connected Android device.' -ForegroundColor DarkGray
exit 1
