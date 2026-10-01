param([string]$Version = '0.2.0')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$projectRoot = Split-Path $PSScriptRoot
$output = Join-Path $projectRoot "releases/$Version"
if (Test-Path -LiteralPath $output) { throw "Release already exists: $output. Preserve it and select a new version." }
$stage = Join-Path $projectRoot ('work/package-' + [guid]::NewGuid().ToString('N'))
$source = Join-Path $stage 'Persvault-Source'
$web = Join-Path $stage 'Persvault-Web'
New-Item -ItemType Directory -Path $source,$web,$output | Out-Null
$excluded = @('node_modules','.git','.wrangler','.vinext','.next','dist','work','outputs','releases','coverage')
foreach ($item in Get-ChildItem -LiteralPath $projectRoot -Force) {
  if ($item.Name -in $excluded -or $item.Name -eq 'PACKAGE-MANIFEST.json' -or $item.Name -like '*-results.txt' -or $item.Name -like '.env*' -or $item.Name -like '*.tsbuildinfo' -or $item.Name -like '*.persvault') {continue}
  if ($item.Name -eq 'native') {
    foreach ($file in Get-ChildItem -LiteralPath $item.FullName -Recurse -File -Force) {
      $relative = [System.IO.Path]::GetRelativePath($projectRoot,$file.FullName)
      if ($relative -match '(^|[\\/])(node_modules|target|gen)([\\/]|$)') {continue}
      $target = Join-Path $source $relative
      New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
      Copy-Item -LiteralPath $file.FullName -Destination $target
    }
  } else { Copy-Item -LiteralPath $item.FullName -Destination $source -Recurse }
}
foreach ($file in Get-ChildItem -LiteralPath (Join-Path $projectRoot 'dist') -File -Recurse -Force) {
  $relative = [System.IO.Path]::GetRelativePath($projectRoot,$file.FullName)
  if ($relative -match '(^|[\\/])\.wrangler([\\/]|$)' -or $file.Name -eq 'wrangler.local-test.json') {continue}
  $target = Join-Path $web $relative
  New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
  Copy-Item -LiteralPath $file.FullName -Destination $target
}
# Test configuration is generated locally and must not be shipped.
$testConfig = Join-Path $web 'dist/server/wrangler.local-test.json'
if (Test-Path -LiteralPath $testConfig) { Remove-Item -LiteralPath $testConfig }
Copy-Item -LiteralPath (Join-Path $projectRoot 'drizzle') -Destination $web -Recurse
foreach ($name in @('CLOUDFlARE-DEPLOYMENT.md','CONFIGURATION.md','DEPLOYMENT-GUIDE.md','BACKUP-RESTORE.md','VERIFICATION-REPORT.md','REQUIREMENTS-STATUS.md')) { Copy-Item -LiteralPath (Join-Path $projectRoot $name) -Destination $web }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'configure-web.mjs') -Destination $web
foreach ($name in @('package.json','package-lock.json','deployment.settings.json')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('web-'+$name)) -Destination (Join-Path $web $name) }
@"
# Persvault $Version — prebuilt web release

Contains the Cloudflare Worker and browser assets, plus unchanged database migrations. This is not a static-only website. See VERIFICATION-REPORT.md for checks and limitations.

Run npm ci --ignore-scripts, edit deployment.settings.json with your actual existing resource identities, then run npm run configure and npm run check. Check is a dry run. Do not run migrate or deploy without deployment authorization. No deployment or DNS changes were made to produce this package.

New feature: encrypted backup and additive restore. Read BACKUP-RESTORE.md. Account recovery, administration, independent MFA and per-account storage quotas remain unfinished; use private staging only.
"@ | Set-Content -LiteralPath (Join-Path $web 'START-HERE.md')
Copy-Item -LiteralPath (Join-Path $web 'START-HERE.md') -Destination (Join-Path $web 'README.md')
foreach ($folder in @($source,$web)) {
  $manifest = @(Get-ChildItem -LiteralPath $folder -File -Recurse -Force | Sort-Object FullName | ForEach-Object {
    @{path=[System.IO.Path]::GetRelativePath($folder,$_.FullName).Replace('\','/');bytes=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()}
  })
  @{version=$Version;files=$manifest} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $folder 'PACKAGE-MANIFEST.json')
  $name=(Split-Path $folder -Leaf)+'-'+$Version+'.zip'
  [System.IO.Compression.ZipFile]::CreateFromDirectory($folder,(Join-Path $output $name),[System.IO.Compression.CompressionLevel]::Optimal,$true)
}
Get-ChildItem -LiteralPath $output -Filter '*.zip' | ForEach-Object { $hash=Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256; $hash.Hash.ToLowerInvariant()+'  '+$_.Name } | Set-Content -LiteralPath (Join-Path $output 'SHA256SUMS.txt')
Write-Output "Release packages: $output"
Write-Output "Staged packages: $stage"

