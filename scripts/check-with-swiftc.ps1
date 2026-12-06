# Compiles every <id>.swift in a folder with real swiftc and compares with the expected result:
#   <id>.out  -> must compile, run, and print exactly that text
#   <id>.fail -> must NOT compile
# Make the folder with:  $env:LEARN_DUMP = "<dir>"; node scripts/test-learn.mjs
# Needs a Swift toolchain on PATH (on Windows, dot-source scripts/swift-dev.ps1 first).
param([Parameter(Mandatory)] [string] $Dir)
$ErrorActionPreference = "Continue"
$report = Join-Path $Dir "report.txt"
"" | Set-Content $report -Encoding utf8
$same = 0; $bad = 0
foreach ($f in Get-ChildItem $Dir -Filter *.swift | Sort-Object Name) {
  $base = [IO.Path]::GetFileNameWithoutExtension($f.Name)
  $exe = Join-Path $Dir "$base.exe"
  Remove-Item $exe -ErrorAction SilentlyContinue
  $name = Get-Content (Join-Path $Dir "$base.name") -Raw -ErrorAction SilentlyContinue
  $compile = & swiftc -swift-version 5 -suppress-warnings $f.FullName -o $exe 2>&1 | Out-String
  $shouldFail = Test-Path (Join-Path $Dir "$base.fail")
  if ($shouldFail) {
    if (Test-Path $exe) { $bad++; Add-Content $report "COMPILED-BUT-SHOULD-FAIL $base $name" -Encoding utf8 }
    else { $same++; $first = ($compile -split "`n" | Where-Object { $_ -match "error:" } | Select-Object -First 1); Add-Content $report "REJECTED $base $name :: $first" -Encoding utf8 }
    continue
  }
  if (-not (Test-Path $exe)) { $bad++; Add-Content $report "COMPILE-FAIL $base $name`n$compile" -Encoding utf8; continue }
  $psi = New-Object System.Diagnostics.ProcessStartInfo $exe
  $psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $out = $p.StandardOutput.ReadToEnd(); $p.WaitForExit()
  $want = [IO.File]::ReadAllText((Join-Path $Dir "$base.out"))
  $out = $out -replace "`r`n", "`n"
  if ($out -eq $want) { $same++; Add-Content $report "SAME $base $name" -Encoding utf8 }
  else { $bad++; Add-Content $report "DIFF $base $name`n--- swift:`n$out`n--- expected:`n$want" -Encoding utf8 }
}
Add-Content $report "DONE $same ok, $bad problems" -Encoding utf8
"$same ok, $bad problems (details in $report)"
