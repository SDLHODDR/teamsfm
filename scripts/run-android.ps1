param(
  [string]$AvdName = 'Pixel_6_API_36',
  [string]$ApiBaseUrl = '',
  [string]$BackendPath = 'D:\projects\mobieapp_psr',
  [string]$DeviceId = '',
  [switch]$ConnectedOnly,
  [switch]$SkipBackend,
  [switch]$RestartEmulator
)

$ErrorActionPreference = 'Stop'

$projectPath = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectPath

if (-not $ApiBaseUrl) {
  $localEnvPath = Join-Path $projectPath '.env.local'
  if (-not (Test-Path -LiteralPath $localEnvPath)) {
    throw "No API base URL was supplied and .env.local was not found at $localEnvPath. Pass -ApiBaseUrl explicitly."
  }

  $envLine = Get-Content -LiteralPath $localEnvPath | Where-Object { $_ -match '^\s*EXPO_PUBLIC_API_BASE_URL\s*=' } | Select-Object -First 1
  if (-not $envLine) {
    throw "EXPO_PUBLIC_API_BASE_URL is missing from $localEnvPath. Pass -ApiBaseUrl explicitly."
  }

  $ApiBaseUrl = ($envLine -replace '^\s*EXPO_PUBLIC_API_BASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
}

if (-not $ApiBaseUrl) {
  throw 'The API base URL is empty. Set EXPO_PUBLIC_API_BASE_URL in .env.local or pass -ApiBaseUrl explicitly.'
}

$sdkCandidates = @(
  $env:ANDROID_SDK_ROOT,
  $env:ANDROID_HOME,
  (Join-Path $env:LOCALAPPDATA 'Android\Sdk'),
  'C:\Users\05510\AppData\Local\Android\Sdk'
) | Where-Object { $_ } | Select-Object -Unique
$sdkRoot = $sdkCandidates | Where-Object {
  (Test-Path -LiteralPath (Join-Path $_ 'platform-tools\adb.exe')) -and
  (Test-Path -LiteralPath (Join-Path $_ 'emulator\emulator.exe'))
} | Select-Object -First 1

if (-not $sdkRoot) {
  throw "Android SDK was not found. Set ANDROID_SDK_ROOT to the SDK folder or install it for the current Windows user. Checked: $($sdkCandidates -join ', ')"
}

$adb = Join-Path $sdkRoot 'platform-tools\adb.exe'
$emulator = Join-Path $sdkRoot 'emulator\emulator.exe'
$sdkProfile = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $sdkRoot)))
$env:ANDROID_AVD_HOME = Join-Path $sdkProfile '.android\avd'
$packageName = 'in.sdlindia.teamsfm'
$buildConfigMarker = Join-Path $projectPath 'android\.teamsfm-dev-build-api-url'
$env:EXPO_PUBLIC_API_BASE_URL = $ApiBaseUrl

if (-not (Test-Path -LiteralPath $adb)) {
  throw "ADB was not found at $adb"
}

Write-Host 'Checking Android devices through ADB...' -ForegroundColor Cyan
& $adb devices -l
& $adb kill-server | Out-Null
& $adb start-server | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "ADB could not be started at $adb"
}
Write-Host 'ADB restarted. Current devices:' -ForegroundColor Cyan
& $adb devices -l

if (-not $SkipBackend) {
  $backendListening = @(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue).Count -gt 0
  if (-not $backendListening) {
    $php = Get-Command php -ErrorAction SilentlyContinue
    if ($php -and (Test-Path -LiteralPath $BackendPath)) {
      Write-Host 'Starting PHP backend on port 8080...' -ForegroundColor Cyan
      $backendLog = Join-Path $env:TEMP 'teamsfm-php-backend.log'
      $backendErrorLog = Join-Path $env:TEMP 'teamsfm-php-backend-error.log'
      Start-Process -FilePath $php.Source -ArgumentList @('-S', '0.0.0.0:8080', '-t', 'public', 'public/index.php') -WorkingDirectory $BackendPath -WindowStyle Hidden -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrorLog | Out-Null
      for ($attempt = 0; $attempt -lt 15; $attempt++) {
        Start-Sleep -Seconds 1
        if (@(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue).Count -gt 0) {
          $backendListening = $true
          break
        }
      }
      if (-not $backendListening) {
        $details = @(
          if (Test-Path -LiteralPath $backendLog) { Get-Content -LiteralPath $backendLog -Raw }
          if (Test-Path -LiteralPath $backendErrorLog) { Get-Content -LiteralPath $backendErrorLog -Raw }
        ) -join "`n"
        if (-not $details) { $details = 'No PHP startup log was created.' }
        throw "PHP backend did not start on port 8080.`n$details"
      }
    } else {
      throw "PHP backend is not available. Check PHP and $BackendPath, or pass -SkipBackend only when an API server is already running on port 8080."
    }
  } else {
    Write-Host 'PHP backend is already running on port 8080.' -ForegroundColor Green
  }
}

if ($SkipBackend -and @(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue).Count -eq 0) {
  throw 'No backend is listening on port 8080. Start the PHP backend or run without -SkipBackend.'
}

function Get-AndroidDevices {
  $result = @()
  & $adb devices | ForEach-Object {
    if ($_ -match '^([^\s]+)\s+device\s*$') {
      $result += $matches[1]
    }
  }
  return @($result)
}

function Show-AndroidDevices {
  $lines = @(& $adb devices -l)
  $deviceLines = $lines | Where-Object { $_ -match '^\S+\s+(device|unauthorized|offline)' }
  if ($deviceLines.Count -eq 0) {
    Write-Host 'No connected Android devices detected.' -ForegroundColor Yellow
  } else {
    Write-Host 'Connected Android devices:' -ForegroundColor Cyan
    $deviceLines | ForEach-Object { Write-Host "  $_" }
  }
}

function Test-DevelopmentBuildInstalled {
  param([string]$Serial)

  $packagePath = @(& $adb -s $Serial shell pm path $packageName 2>$null)
  return ($packagePath | Where-Object { $_ -match '^package:' }).Count -gt 0
}

function Wait-ForAndroidBoot {
  Write-Host 'Waiting for Android to finish booting...' -ForegroundColor Cyan
  for ($attempt = 0; $attempt -lt 90; $attempt++) {
    $bootDevices = @(Get-AndroidDevices)
    if ($bootDevices.Count -gt 0) {
      $booted = (& $adb -s $bootDevices[0] shell getprop sys.boot_completed 2>$null).Trim()
      if ($booted -eq '1') {
        Start-Sleep -Seconds 2
        return
      }
    }
    Start-Sleep -Seconds 2
  }
  Get-Process -Name emulator,qemu-system-x86_64 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  throw 'Android emulator did not connect to ADB and finish booting within 3 minutes. Check the emulator window or launch it manually with -no-snapshot.'
}

Write-Host 'Starting teamSFM Android development session...' -ForegroundColor Green

Show-AndroidDevices
$devices = @(Get-AndroidDevices)

if ($DeviceId) {
  if ($devices -notcontains $DeviceId) {
    throw "Requested device '$DeviceId' is not connected or is not authorized. Run '$adb devices' and use the exact device ID."
  }
  $devices = @($DeviceId)
} elseif ($RestartEmulator) {
  $emulatorDevice = $devices | Where-Object { $_ -like 'emulator-*' } | Select-Object -First 1
  if ($emulatorDevice) {
    Write-Host "Stopping the current emulator: $emulatorDevice" -ForegroundColor Yellow
    & $adb -s $emulatorDevice emu kill | Out-Null
    Start-Sleep -Seconds 3
    $devices = @(Get-AndroidDevices)
  } elseif ($devices.Count -gt 0) {
    Write-Host 'A physical Android device is connected; leaving it running.' -ForegroundColor Green
  }
}

if (-not $DeviceId -and $devices.Count -gt 1) {
  Write-Host "No device was specified. Using the first authorized device: $($devices[0])" -ForegroundColor Yellow
}

if ($devices.Count -eq 0) {
  $blockedDevices = @(& $adb devices | Where-Object { $_ -match '^\S+\s+(unauthorized|offline)\s*$' })
  if ($blockedDevices.Count -gt 0) {
    throw "Android device detected but it is not ready: $($blockedDevices -join '; '). Unlock the device, accept the USB debugging prompt, then run the command again."
  }
  if ($ConnectedOnly) {
    throw 'No authorized Android device is connected. Connect a phone or tablet with USB debugging enabled, then run the command again.'
  }
  if (-not (Test-Path -LiteralPath $emulator)) {
    throw "No Android device is connected, and Android Emulator was not found at $emulator. Connect a device or install/configure an emulator."
  }
  Write-Host "Starting emulator: $AvdName" -ForegroundColor Cyan
  Start-Process -FilePath $emulator -ArgumentList @('-avd', $AvdName, '-gpu', 'swiftshader_indirect', '-no-snapshot', '-no-boot-anim') | Out-Null
  Wait-ForAndroidBoot
  $devices = @(Get-AndroidDevices)
}

if ($devices.Count -eq 0) {
  throw 'No authorized Android device or emulator is connected.'
}

$device = if ($DeviceId) { $DeviceId } else { $devices[0] }
Write-Host "Using Android device: $device" -ForegroundColor Green

& $adb -s $device reverse tcp:8081 tcp:8081 | Out-Null
& $adb -s $device reverse tcp:8080 tcp:8080 | Out-Null
$reversePorts = (& $adb -s $device reverse --list) -join "`n"
if ($reversePorts -notmatch 'tcp:8081\s+tcp:8081' -or $reversePorts -notmatch 'tcp:8080\s+tcp:8080') {
  throw "ADB port forwarding failed for device $device. Current forwards:`n$reversePorts"
}
& $adb -s $device shell 'toybox nc -z -w 2 127.0.0.1 8080' 2>$null
if ($LASTEXITCODE -ne 0) {
  throw "The Android device cannot reach the API through 127.0.0.1:8080. Backend must be listening on host port 8080 and the device must remain connected."
}
Write-Host 'ADB forwarding active: 8080 (API), 8081 (Metro).' -ForegroundColor Green

$buildRequired = -not (Test-DevelopmentBuildInstalled -Serial $device)
if (-not $buildRequired -and (Test-Path -LiteralPath $buildConfigMarker)) {
  $builtApiBaseUrl = (Get-Content -LiteralPath $buildConfigMarker -Raw).Trim()
  $buildRequired = $builtApiBaseUrl -ne $ApiBaseUrl
} elseif (-not $buildRequired) {
  $buildRequired = $true
}

if ($buildRequired) {
  Write-Host "Development build '$packageName' is not installed on $device." -ForegroundColor Yellow
  if (Test-Path -LiteralPath $buildConfigMarker) {
    Write-Host 'Development build API configuration changed; rebuilding the development build.' -ForegroundColor Yellow
  }
  Write-Host 'Building and installing the Android development build...' -ForegroundColor Cyan
  npx.cmd expo run:android --device $device
  if ($LASTEXITCODE -ne 0) {
    throw "Expo development build installation failed for device $device."
  }

  if (-not (Test-DevelopmentBuildInstalled -Serial $device)) {
    throw "Expo completed without installing '$packageName' on device $device."
  }
  Set-Content -LiteralPath $buildConfigMarker -Value $ApiBaseUrl -NoNewline
  Write-Host "Development build installed on $device." -ForegroundColor Green
} else {
  Write-Host "Development build '$packageName' is already installed on $device. Skipping native build." -ForegroundColor Green
}

& $adb -s $device shell am force-stop $packageName
Write-Host "API base URL: $env:EXPO_PUBLIC_API_BASE_URL" -ForegroundColor Green

Write-Host 'Starting Expo and opening the Android app...' -ForegroundColor Cyan
npx.cmd expo start --dev-client --clear --android
