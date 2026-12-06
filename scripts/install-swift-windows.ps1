# Installs what Swift for Windows needs, then the Swift 6.4.3 toolchain (same version as the
# Swift SDK for WebAssembly we use). Run from a normal PowerShell; Windows asks for admin approval.
# winget shows each package's licence and asks you to accept it.
$ErrorActionPreference = "Stop"

Write-Host "==> 1/2 Visual Studio 2022 Build Tools (MSVC + Windows SDK), several GB" -ForegroundColor Cyan
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --source winget `
  --override "--passive --wait --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.22621"

Write-Host "==> 2/2 Swift 6.4.3 toolchain" -ForegroundColor Cyan
winget install --id Swift.Toolchain -e --version 6.4.3 --source winget

Write-Host "==> Done. Open a NEW terminal so PATH updates, then run: swift --version" -ForegroundColor Green
