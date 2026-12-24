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

$appVersion = "0.11.4"
$debugApkFileName = "Awakened-v$appVersion-android-debug.apk"
$releaseApkFileName = "Awakened-v$appVersion-release-key.apk"
Write-Host "Refreshing Android autolinking cache..."
Remove-Item -Path (Join-Path $projectRoot "android\build\generated\autolinking") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path (Join-Path $projectRoot "android\app\build\generated\autolinking") -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "Building Awakened v$appVersion Release APK (producing primary debug-compat + private release-key APKs)..."
Push-Location (Join-Path $projectRoot "android")
try {
  .\gradlew.bat assembleRelease --no-daemon --console=plain
  if ($LASTEXITCODE -ne 0) {
    throw "Gradle assembleRelease failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$packageListFile = Join-Path $projectRoot "android\app\build\generated\autolinking\src\main\java\com\facebook\react\PackageList.java"
if (-not (Test-Path $packageListFile)) {
  throw "Generated PackageList.java not found at $packageListFile"
}
$packageListText = Get-Content -Path $packageListFile -Raw
if ($packageListText -notmatch "com\.horcrux\.svg\.SvgPackage") {
  throw "REFUSING TO EXPORT: react-native-svg (SvgPackage) is missing from generated PackageList.java!"
}
Write-Host "[OK] Verified SvgPackage is linked in PackageList.java"

$apkSource = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release.apk"
$apkRotated = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release-v3-rotated.apk"
$apkDebugSigned = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release-debug-signed.apk"
$debugApkDest = Join-Path $projectRoot $debugApkFileName
$releaseApkDest = Join-Path $projectRoot $releaseApkFileName
$sumsDest = Join-Path $projectRoot "SHA256SUMS.txt"

if (Test-Path $apkSource) {
  $apksigner = Join-Path $sdkDir "build-tools\35.0.0\apksigner.bat"
  $zipalign = Join-Path $sdkDir "build-tools\35.0.0\zipalign.exe"
  if (-not (Test-Path $apksigner)) {
    throw "apksigner not found at $apksigner"
  }

  # Read release keystore config from env vars or gitignored android/keystore.properties (never echoed)
  $ksProps = @{}
  $ksPropsFile = Join-Path $projectRoot "android\keystore.properties"
  if (Test-Path $ksPropsFile) {
    Get-Content $ksPropsFile | ForEach-Object {
      $line = $_.Trim()
      if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $idx = $line.IndexOf("=")
        $ksProps[$line.Substring(0, $idx).Trim()] = $line.Substring($idx + 1).Trim()
      }
    }
  }

  $rawStoreFile = if ($env:AWAKENED_UPLOAD_STORE_FILE) { $env:AWAKENED_UPLOAD_STORE_FILE.Trim() } elseif ($ksProps.ContainsKey("storeFile")) { $ksProps["storeFile"] } else { "" }
  $releaseStorePass = if ($env:AWAKENED_UPLOAD_STORE_PASSWORD) { $env:AWAKENED_UPLOAD_STORE_PASSWORD.Trim() } elseif ($ksProps.ContainsKey("storePassword")) { $ksProps["storePassword"] } else { "" }
  $releaseKeyAlias = if ($env:AWAKENED_UPLOAD_KEY_ALIAS) { $env:AWAKENED_UPLOAD_KEY_ALIAS.Trim() } elseif ($ksProps.ContainsKey("keyAlias")) { $ksProps["keyAlias"] } else { "" }
  $releaseKeyPass = if ($env:AWAKENED_UPLOAD_KEY_PASSWORD) { $env:AWAKENED_UPLOAD_KEY_PASSWORD.Trim() } elseif ($ksProps.ContainsKey("keyPassword")) { $ksProps["keyPassword"] } else { "" }

  if (-not $rawStoreFile -or -not $releaseStorePass -or -not $releaseKeyAlias -or -not $releaseKeyPass) {
    throw "Release keystore credentials missing. Configure android/keystore.properties or AWAKENED_UPLOAD_* env vars."
  }

  $releaseKsPath = [System.IO.Path]::GetFullPath((Join-Path (Join-Path $projectRoot "android\app") $rawStoreFile))
  if (-not (Test-Path $releaseKsPath)) {
    $releaseKsPath = [System.IO.Path]::GetFullPath((Join-Path (Join-Path $projectRoot "android") $rawStoreFile))
  }
  if (-not (Test-Path $releaseKsPath)) {
    throw "Release keystore file not found: $rawStoreFile"
  }

  $legacyDebugKs = Join-Path $projectRoot "android\app\debug.keystore"
  if (-not (Test-Path $legacyDebugKs)) {
    throw "Debug keystore not found at $legacyDebugKs"
  }
  $lineagePath = Join-Path (Split-Path -Parent $releaseKsPath) "awakened-rotation.lineage"
  $finalReleaseSource = $apkSource

  # 1) Sign Private Release Key APK with APK Signature Scheme v3 Key Rotation
  $env:AWAKENED_SIGN_KS_PASS = $releaseStorePass
  $env:AWAKENED_SIGN_KEY_PASS = $releaseKeyPass
  try {
    if (-not (Test-Path $lineagePath)) {
      Write-Host "Generating APK v3 SigningCertificateLineage at $lineagePath..."
      & $apksigner rotate --out $lineagePath `
        --old-signer --ks $legacyDebugKs --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android `
        --set-installed-data true --set-shared-uid false --set-permission false --set-rollback false --set-auth false `
        --new-signer --ks $releaseKsPath --ks-key-alias $releaseKeyAlias --ks-pass env:AWAKENED_SIGN_KS_PASS --key-pass env:AWAKENED_SIGN_KEY_PASS
      if ($LASTEXITCODE -ne 0) {
        throw "apksigner rotate failed with exit code $LASTEXITCODE"
      }
    }

    Write-Host "Signing release-key APK with v3 Key Rotation lineage (rotation-min-sdk-version=28, ROLLBACK=false)..."
    & $apksigner sign `
      --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true `
      --rotation-min-sdk-version 28 `
      --ks $legacyDebugKs --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android `
      --next-signer --ks $releaseKsPath --ks-key-alias $releaseKeyAlias --ks-pass env:AWAKENED_SIGN_KS_PASS --key-pass env:AWAKENED_SIGN_KEY_PASS `
      --lineage $lineagePath `
      --in $apkSource --out $apkRotated
    if ($LASTEXITCODE -ne 0) {
      throw "apksigner sign (v3 rotation) failed with exit code $LASTEXITCODE"
    }
    $finalReleaseSource = $apkRotated
  } finally {
    $env:AWAKENED_SIGN_KS_PASS = $null
    $env:AWAKENED_SIGN_KEY_PASS = $null
  }

  # Verify Release Key APK signature on Android 9+ (min-sdk 28)
  $certInfo28 = & $apksigner verify -v --min-sdk-version 28 --print-certs $finalReleaseSource 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    throw "apksigner verification (min-sdk 28) failed:`n$certInfo28"
  }
  if ($certInfo28 -match "Android Debug") {
    throw "REFUSING TO EXPORT: Release-key APK v3 signer on Android 9+ is debug.keystore! Configure android/keystore.properties."
  }
  if ($certInfo28 -notmatch "Verified using v3 scheme \(APK Signature Scheme v3\): true") {
    throw "REFUSING TO EXPORT: Release-key APK missing valid v3 signature block:`n$certInfo28"
  }
  $certInfoAll = & $apksigner verify -v --print-certs $finalReleaseSource 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    throw "apksigner full verification (release-key) failed:`n$certInfoAll"
  }

  # 2) Sign Primary Debug-Compat APK (debug.keystore v2 for in-place upgrade without uninstall)
  Write-Host "Signing primary debug-compat APK with debug.keystore (v2 scheme)..."
  & $apksigner sign `
    --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled false `
    --ks $legacyDebugKs --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android `
    --in $apkSource --out $apkDebugSigned
  if ($LASTEXITCODE -ne 0) {
    throw "apksigner sign (debug-compat) failed with exit code $LASTEXITCODE"
  }
  $debugCertInfo = & $apksigner verify -v --print-certs $apkDebugSigned 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    throw "apksigner verification (debug-compat) failed:`n$debugCertInfo"
  }

  if (Test-Path $zipalign) {
    & $zipalign -c -P 16 4 $apkDebugSigned
    if ($LASTEXITCODE -ne 0) {
      throw "zipalign 16KB alignment check (debug-compat) failed with exit code $LASTEXITCODE"
    }
    & $zipalign -c -P 16 4 $finalReleaseSource
    if ($LASTEXITCODE -ne 0) {
      throw "zipalign 16KB alignment check (release-key) failed with exit code $LASTEXITCODE"
    }
  }

  Write-Host "[OK] Primary Debug-Compat signature verified (v2 debug.keystore)"
  Write-Host "[OK] Release-Key signature verified (Android 9+ v3 private release key + lineage)"

  # Clean up old Awakened APKs in project root and copy both variants
  Get-ChildItem -Path $projectRoot -Filter "Awakened*.apk" | Remove-Item -Force
  Copy-Item -Path $apkDebugSigned -Destination $debugApkDest -Force
  Copy-Item -Path $finalReleaseSource -Destination $releaseApkDest -Force

  $debugSha256 = (Get-FileHash -Path $debugApkDest -Algorithm SHA256).Hash.ToLowerInvariant()
  $releaseSha256 = (Get-FileHash -Path $releaseApkDest -Algorithm SHA256).Hash.ToLowerInvariant()
  $sumsContent = "$debugSha256  $debugApkFileName`n$releaseSha256  $releaseApkFileName`n"
  [System.IO.File]::WriteAllText($sumsDest, $sumsContent, (New-Object System.Text.UTF8Encoding($false)))

  $debugSizeMb = [Math]::Round((Get-Item $debugApkDest).Length / 1MB, 2)
  $releaseSizeMb = [Math]::Round((Get-Item $releaseApkDest).Length / 1MB, 2)
  Write-Host "[OK] Primary Debug APK: $debugApkDest ($debugSizeMb MB) | SHA256: $debugSha256"
  Write-Host "[OK] Release-Key APK:   $releaseApkDest ($releaseSizeMb MB) | SHA256: $releaseSha256"

  $phoneAppDir = "C:\Users\zeroy\Desktop\MyProject\Apps\PhoneApp"
  if (Test-Path $phoneAppDir) {
    # Delete ONLY older Awakened APK versions from PhoneApp folder (preserve other apps)
    Get-ChildItem -Path $phoneAppDir -Filter "Awakened*.apk" | Remove-Item -Force
    $phoneDebugDest = Join-Path $phoneAppDir $debugApkFileName
    $phoneReleaseDest = Join-Path $phoneAppDir $releaseApkFileName
    $phoneAppSums = Join-Path $phoneAppDir "SHA256SUMS.txt"
    Copy-Item -Path $apkDebugSigned -Destination $phoneDebugDest -Force
    Copy-Item -Path $finalReleaseSource -Destination $phoneReleaseDest -Force
    [System.IO.File]::WriteAllText($phoneAppSums, $sumsContent, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "[OK] Exported both APKs and SHA256SUMS.txt to PhoneApp (removed older Awakened APKs)"
  }
} else {
  throw "APK output not found at $apkSource"
}
