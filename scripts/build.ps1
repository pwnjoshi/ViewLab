# Windows version of build.sh: builds framework/ for WebAssembly with Swift for Windows and
# copies the JS+Wasm bundle into web/dist. No WSL needed.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\build.ps1 [-Config release|debug]
param([string]$Config = "release")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dev = Join-Path $PSScriptRoot "swift-dev.ps1"

function Invoke-Dev { & powershell -NoProfile -ExecutionPolicy Bypass -File $dev @args; if ($LASTEXITCODE) { throw "failed: $args" } }

# JavaScriptKit's repository contains symlinks. Windows lets a normal user create them only with
# Developer Mode on (Settings > System > For developers > Developer Mode).
$devMode = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock" -ErrorAction SilentlyContinue).AllowDevelopmentWithoutDevLicense
if ($devMode -ne 1) {
  Write-Host "Developer Mode is off, so git can't create the symlinks JavaScriptKit needs." -ForegroundColor Yellow
  Write-Host "Turn it on in Settings > System > For developers > Developer Mode, then run this script again." -ForegroundColor Yellow
  Write-Host "(Or build in the cloud instead: push to GitHub and use .github/workflows/build-wasm.yml.)" -ForegroundColor Yellow
  exit 1
}
# Only for this build process (no global git config change): check out symlinks as real symlinks.
$env:GIT_CONFIG_COUNT = "1"; $env:GIT_CONFIG_KEY_0 = "core.symlinks"; $env:GIT_CONFIG_VALUE_0 = "true"
# The Windows linker step (swift-autolink-extract) breaks on paths with spaces, so when the project
# lives in one (e.g. "SwiftUI in Browser") build a mirror of framework/ in a space-free folder.
$fw = Join-Path $root "framework"
if ($fw -match " ") {
  # Not %LOCALAPPDATA%: packaged apps (MSIX) redirect it, which breaks the relative symlinks.
  $mirror = Join-Path $env:USERPROFILE ".webui-build\framework"
  Write-Host "==> Project path has spaces; building a copy in $mirror" -ForegroundColor Cyan
  robocopy $fw $mirror /MIR /XD .build /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE)" }
  $fw = $mirror
}
$broken = Join-Path $fw ".build\checkouts\JavaScriptKit"
if ((Test-Path $broken) -and -not (Test-Path (Join-Path $broken "Sources\JavaScriptKit\Runtime\index.mjs"))) {
  Write-Host "==> Removing a JavaScriptKit checkout that was made without symlinks"
  Remove-Item -Recurse -Force $broken
}

$sdk = $env:SWIFT_SDK_ID
if (-not $sdk) {
  $sdk = (& powershell -NoProfile -ExecutionPolicy Bypass -File $dev swift sdk list 2>$null |
    Where-Object { $_ -match "wasm" -and $_ -notmatch "embedded" } | Select-Object -First 1)
}
if (-not $sdk) { throw "No Swift SDK for WebAssembly installed. See README.md (Setup on Windows)." }
Write-Host "==> Swift SDK: $sdk  config: $Config" -ForegroundColor Cyan

Push-Location $fw
try {
  Invoke-Dev swift package resolve

  # JavaScriptKit 0.64's PackageToJS plugin imports `stderr` only for Darwin/Glibc/Musl/Android, so it
  # doesn't compile on Windows. Patch the checkout (idempotent; reapplied after every resolve).
  $plugin = Join-Path $fw ".build\checkouts\JavaScriptKit\Plugins\PackageToJS\Sources\PackageToJSPlugin.swift"
  if (Test-Path $plugin) {
    $src = [IO.File]::ReadAllText($plugin) -replace "`r`n", "`n"
    if ($src -notmatch "WEBUI-WINDOWS-PATCH") {
      $src = $src.Replace("@preconcurrency import var Android.stderr`n#endif",
        "@preconcurrency import var Android.stderr`n#elseif os(Windows)`nimport Foundation // WEBUI-WINDOWS-PATCH`n#endif")
      $src = $src.Replace("    fputs(message + `"\n`", stderr)",
        "    #if os(Windows)`n    FileHandle.standardError.write((message + `"\n`").data(using: .utf8)!)`n    #else`n    fputs(message + `"\n`", stderr)`n    #endif")
      if ($src -notmatch "WEBUI-WINDOWS-PATCH" -or $src -notmatch "FileHandle.standardError") { throw "Couldn't patch $plugin (JavaScriptKit changed?)" }
      (Get-Item $plugin).IsReadOnly = $false   # SwiftPM checks dependencies out read-only
      [IO.File]::WriteAllText($plugin, $src)
      Write-Host "==> Patched JavaScriptKit PackageToJS for Windows" -ForegroundColor Cyan
    }
  }

  Invoke-Dev swift package --swift-sdk $sdk js -c $Config --product Demo
} finally { Pop-Location }

$out = Join-Path $fw ".build\plugins\PackageToJS\outputs\Package"
$dist = Join-Path $root "web\dist"
if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
Copy-Item -Recurse $out $dist

if ((Get-Command wasm-opt -ErrorAction SilentlyContinue) -or $env:WASM_OPT -or (Test-Path (Join-Path $root "web\node_modules\binaryen\bin\wasm-opt"))) {
  Write-Host "==> Optimizing with wasm-opt" -ForegroundColor Cyan
  node (Join-Path $root "scripts\optimize.mjs")
} else {
  Write-Host "==> wasm-opt not found: skipping size optimization (run npm install in web/, or see README)"
}

Write-Host "==> Bundle sizes" -ForegroundColor Cyan
Get-ChildItem $dist -Recurse -Filter *.wasm | ForEach-Object {
  "  {0}  raw {1} KB" -f $_.Name, [math]::Round($_.Length / 1KB)
}
Write-Host "==> Done. Serve with: node web/serve.mjs" -ForegroundColor Green
