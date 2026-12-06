# Runs a command inside the Visual Studio developer environment (MSVC link.exe + Windows SDK).
# Swift for Windows needs it because SwiftPM compiles Package.swift for the host.
# Usage:  powershell -File scripts\swift-dev.ps1 swift build
$ErrorActionPreference = "Stop"
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vswhere)) { throw "vswhere.exe not found. Run scripts\install-swift-windows.ps1 first." }
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw "Visual Studio Build Tools with MSVC not found. Run scripts\install-swift-windows.ps1 first." }

$env:Path = (Split-Path $vswhere) + ";" + $env:Path   # VsDevCmd calls vswhere by name
$here = Get-Location
& (Join-Path $vs "Common7\Tools\Launch-VsDevShell.ps1") -Arch amd64 -HostArch amd64 -SkipAutomaticLocation | Out-Null
Set-Location $here

# Make sure the Swift toolchain installed by winget is on PATH even in an old terminal.
$env:Path = $env:Path + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
foreach ($v in "SDKROOT", "DEVELOPER_DIR") {
  $val = [Environment]::GetEnvironmentVariable($v, "User"); if (-not $val) { $val = [Environment]::GetEnvironmentVariable($v, "Machine") }
  if ($val) { Set-Item "env:$v" $val }
}

if ($args.Count -gt 0) {
  $cmd = $args[0]; $rest = @($args | Select-Object -Skip 1)
  & $cmd @rest
  exit $LASTEXITCODE
}
