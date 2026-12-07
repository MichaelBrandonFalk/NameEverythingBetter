param(
  [Parameter(Mandatory=$true)][string]$Installer,
  [Parameter(Mandatory=$true)][string]$Baseline,
  [Parameter(Mandatory=$true)][string]$Version
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Product = 'Name Everything Better V2_5'

function Get-App {
  $roots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  )
  $matches = @($roots | ForEach-Object {
    Get-ChildItem -LiteralPath $_ -ErrorAction SilentlyContinue | ForEach-Object {
      $entry = Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue
      if ($entry.DisplayName -eq $Product) { $entry }
    }
  })
  if ($matches.Count -ne 1) { throw "Expected one installed $Product entry; found $($matches.Count)." }
  return $matches[0]
}
function Install-App([string]$Path) {
  $process = Start-Process -FilePath $Path -ArgumentList '/S' -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "Installer exited $($process.ExitCode)." }
}

Install-App $Baseline
$before = Get-App
if ($before.DisplayVersion -ne '2.5.0') { throw 'Incorrect baseline installed version.' }
$beforeKey = $before.PSPath
$beforeLocation = $before.InstallLocation.Trim('"')
Install-App $Installer
$installed = Get-App
if ($installed.PSPath -ne $beforeKey -or $installed.InstallLocation.Trim('"') -ne $beforeLocation) { throw 'Upgrade changed installer identity or installation directory.' }
if ($installed.DisplayVersion -ne $Version) { throw 'Uninstall DisplayVersion differs from the release version.' }
$exe = Join-Path ($installed.InstallLocation.Trim('"')) 'name-everything-better.exe'
$info = (Get-Item -LiteralPath $exe).VersionInfo
if ($info.ProductVersion -notmatch ('^' + [regex]::Escape($Version) + '(\.0)?$')) { throw "Incorrect executable ProductVersion: $($info.ProductVersion)" }
if ($info.FileVersion -notmatch ('^' + [regex]::Escape($Version) + '(\.0)?$')) { throw "Incorrect executable FileVersion: $($info.FileVersion)" }
$reader = [IO.BinaryReader]::new([IO.File]::OpenRead($exe))
try {
  $null = $reader.BaseStream.Seek(0x3c, [IO.SeekOrigin]::Begin)
  $offset = $reader.ReadUInt32()
  $null = $reader.BaseStream.Seek($offset, [IO.SeekOrigin]::Begin)
  if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) { throw 'Expected a PE x64 executable.' }
} finally { $reader.Dispose() }
@{
  version = $installed.DisplayVersion
  arch = 'x64'
  displayName = $installed.DisplayName
  registryKey = $installed.PSPath
  installLocation = $installed.InstallLocation.Trim('"')
  productVersion = $info.ProductVersion
  fileVersion = $info.FileVersion
  baselineVersion = '2.5.0'
  upgradePreservedIdentity = $true
  executable = 'name-everything-better.exe'
} | ConvertTo-Json -Compress
