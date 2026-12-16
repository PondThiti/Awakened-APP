$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$toolsDir = Join-Path $projectRoot ".build-tools"
$jdkDir = Join-Path $toolsDir "jdk"
$sdkDir = Join-Path $toolsDir "android-sdk"
$gradleHome = Join-Path $toolsDir ".gradle"

$env:JAVA_HOME = $jdkDir
$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:GRADLE_USER_HOME = $gradleHome
$env:GRADLE_OPTS = "-Djava.net.preferIPv4Stack=true"
$env:PATH = "$jdkDir\bin;$sdkDir\platform-tools;$env:PATH"

$appVersion = "0.11.0"
$apkFileName = "Awakened-v$appVersion-android.apk"
Write-Host "Building Awakened v$appVersion Release APK (signed with private release keystore)..."
Push-Location (Join-Path $projectRoot "android")
try {
  .\gradlew.bat assembleRelease --no-daemon --console=plain
  if ($LASTEXITCODE -ne 0) {
    throw "Gradle assembleRelease failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$apkSource = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release.apk"
$apkDest = Join-Path $projectRoot $apkFileName
$sumsDest = Join-Path $projectRoot "SHA256SUMS.txt"

if (Test-Path $apkSource) {
  # Verify APK signature and ensure it is NOT signed by the public debug keystore
  $apksigner = Join-Path $sdkDir "build-tools\35.0.0\apksigner.bat"
  if (Test-Path $apksigner) {
    $certInfo = & $apksigner verify --print-certs $apkSource 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
      throw "apksigner verification failed:`n$certInfo"
    }
    if ($certInfo -match "Android Debug") {
      throw "REFUSING TO EXPORT: APK is signed with debug.keystore! Configure android/keystore.properties."
    }
    Write-Host "[OK] Signature verified (non-debug release key):"
    Write-Host $certInfo.Trim()
  }

  # Clean up old Awakened APKs in project root
  Get-ChildItem -Path $projectRoot -Filter "Awakened*.apk" | Where-Object { $_.Name -ne $apkFileName } | Remove-Item -Force
  Copy-Item -Path $apkSource -Destination $apkDest -Force

  $sha256 = (Get-FileHash -Path $apkDest -Algorithm SHA256).Hash.ToLowerInvariant()
  $sumsLine = "$sha256  $apkFileName`n"
  [System.IO.File]::WriteAllText($sumsDest, $sumsLine, (New-Object System.Text.UTF8Encoding($false)))

  $sizeMb = [Math]::Round((Get-Item $apkDest).Length / 1MB, 2)
  Write-Host "[OK] APK Built Successfully: $apkDest ($sizeMb MB)"
  Write-Host "[OK] SHA256: $sha256"

  $phoneAppDir = "C:\Users\zeroy\Desktop\MyProject\Apps\PhoneApp"
  if (Test-Path $phoneAppDir) {
    # Delete ONLY older Awakened APK versions from PhoneApp folder (preserve other apps)
    Get-ChildItem -Path $phoneAppDir -Filter "Awakened*.apk" | Remove-Item -Force
    $phoneAppDest = Join-Path $phoneAppDir $apkFileName
    $phoneAppSums = Join-Path $phoneAppDir "SHA256SUMS.txt"
    Copy-Item -Path $apkSource -Destination $phoneAppDest -Force
    [System.IO.File]::WriteAllText($phoneAppSums, $sumsLine, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "[OK] Exported to PhoneApp: $phoneAppDest and $phoneAppSums (removed older Awakened APKs)"
  }
} else {
  throw "APK output not found at $apkSource"
}
