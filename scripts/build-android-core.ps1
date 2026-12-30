# Rebuild Clash Neo's standalone Android arm64 Mihomo. Run from PowerShell 7
# with Go and NDK_HOME installed. No root-only Android package lookup.
param([Parameter(Mandatory)][string]$WorkDirectory)
$ErrorActionPreference = 'Stop'
$revision = '8800161758a6203680a83c4ed96c96b17e48576a'
$sha256 = 'EEC534124D0D10B0D495D5B8F1D7EBAC45BE800F5FBA482D6C5ADA581AD9CC95'
$dir = (New-Item -ItemType Directory -Path $WorkDirectory -Force).FullName
$zip = Join-Path $dir 'mihomo.zip'
if (!(Test-Path -LiteralPath $zip)) {
    Invoke-WebRequest "https://codeload.github.com/MetaCubeX/mihomo/zip/$revision" -OutFile $zip
}
if ((Get-FileHash $zip).Hash -ne $sha256) { throw 'Mihomo source archive mismatch' }
$src = Join-Path $dir "mihomo-$revision"
if (Test-Path $src) { throw 'Choose a new work directory for a clean build' }
Expand-Archive -LiteralPath $zip -DestinationPath $dir
$dest = Join-Path $PSScriptRoot '../src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a'
$original = @{}
foreach ($name in 'GOOS','GOARCH','CC','CXX','CGO_ENABLED') {
    $original[$name] = [Environment]::GetEnvironmentVariable($name)
}
Push-Location $src
try {
    $env:GOOS = 'android'
    $env:GOARCH = 'arm64'
    $env:CGO_ENABLED = '1'
    $env:CC = Join-Path $env:NDK_HOME 'toolchains/llvm/prebuilt/windows-x86_64/bin/aarch64-linux-android24-clang.cmd'
    $env:CXX = $env:CC.Replace('clang.cmd','clang++.cmd')
    # Use upstream's cmfa TUN implementation only. Full cmfa also disables
    # the standalone controller's configuration and rule update endpoints.
    $shim = Join-Path $dir 'android-vpn-service.go'
    $target = (Resolve-Path listener/sing_tun/server_android.go).Path
    (Get-Content listener/sing_tun/server_notandroid.go -Raw).Replace('!android || cmfa','android && !cmfa') |
        Set-Content -LiteralPath $shim -Encoding utf8NoBOM
    # Android announces the VPN at establish(). Mihomo rejects new TCP and UDP
    # traffic until the providers finish loading. Keep packets queued on the
    # Android descriptor until the core is ready to read them.
    $executor = (Resolve-Path hub/executor/executor.go).Path
    $androidExecutor = Join-Path $dir 'android-executor.go'
    $code = (Get-Content $executor -Raw).Replace("`r`n", "`n")
    $listen = "`tupdateTun(cfg.General) // tun should not care `"force`"`n"
    $ready = "`ttunnel.OnRunning()`n"
    if (!$code.Contains($listen) -or !$code.Contains($ready)) { throw 'Unexpected Mihomo initialization order' }
    $code.Replace($listen, '').Replace($ready, $ready + $listen) |
        Set-Content -LiteralPath $androidExecutor -Encoding utf8NoBOM
    $overlay = Join-Path $dir 'android-overlay.json'
    @{Replace=@{$target=$shim; $executor=$androidExecutor}} | ConvertTo-Json | Set-Content $overlay -Encoding utf8NoBOM
    $output = Join-Path $dir 'libmihomo.so'
    go build -mod=readonly -trimpath -buildvcs=false -overlay $overlay -tags with_gvisor -ldflags '-s -w -X github.com/metacubex/mihomo/constant.Version=alpha-8800161-android' -o $output .
    if ($LASTEXITCODE) { throw 'Mihomo build failed' }
    New-Item -ItemType Directory -Path $dest -Force | Out-Null
    Copy-Item -LiteralPath $output -Destination $dest
} finally {
    Pop-Location
    foreach ($name in $original.Keys) { [Environment]::SetEnvironmentVariable($name, $original[$name]) }
}
