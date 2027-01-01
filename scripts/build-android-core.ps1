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
    # Expose connection setup timing only on the existing in-process event
    # stream. Keep this metadata out of the core's log file.
    $tunnel = (Resolve-Path tunnel/tunnel.go).Path
    $trace = Join-Path $dir 'android-tunnel.go'
    $srcText = (Get-Content $tunnel -Raw).Replace("`r`n", "`n")
    # Android needs the kernel's original 5-tuple, including the fake IP.
    $hooks = @{
        'if err := preHandleMetadata(metadata.Clone()); err != nil {' = "if err := preHandleMetadata(metadata.Clone()); err != nil {`nneoFailure(metadata,err)`n"
        'preHandleFailed := false' = "neoOwner(metadata)`npreHandleFailed := false"
        'metadata = metadata.Clone() // don''t modify PacketAdapter''s metadata' = "metadata = metadata.Clone()`nneoOwner(metadata)"
        'attemptProcessLookup = metadata.Type != C.INNER' = 'attemptProcessLookup = metadata.Type != C.INNER && metadata.Type != C.TUN'
        'if err := sender.DoSniff(metadata); err != nil {' = "if err := sender.DoSniff(metadata); err != nil {`nneoFailure(metadata, err)"
        'if preHandleFailed {' = "if preHandleFailed {`nneoFailure(metadata, fmt.Errorf(`"fake DNS record missing`"))"
    }
    foreach ($key in $hooks.Keys) {
        if ([regex]::Matches($srcText,[regex]::Escape($key)).Count -ne 1) { throw "Unexpected Android owner hook: $key" }
        $srcText = $srcText.Replace($key,$hooks[$key])
    }
    $lookup = 'proxy, rule, err := resolveMetadata(metadata)'
    $failed = 'logMetadataErr(metadata, rule, proxy, err)'
    foreach ($marker in $lookup, $failed) {
        if ([regex]::Matches($srcText, [regex]::Escape($marker)).Count -ne 2) { throw 'Unexpected Android connection handlers' }
    }
    $srcText = $srcText.Replace($lookup, "neoStart := time.Now()`n$lookup`nneoRouted, neoFailures := time.Now(), 0`nif err != nil { neoRoute(metadata, rule, proxy, nil, neoStart, neoRouted, 0, err) }")
    $srcText = $srcText.Replace($failed, "neoFailures++`n$failed")
    foreach ($connection in 'remoteConn','rawPc') {
        $success = "logMetadata(metadata, rule, $connection)"
        $end = $srcText.IndexOf($success)
        if ($end -lt 0) { throw "Missing $connection completion" }
        $pos = $srcText.LastIndexOf('if err != nil {', $end)
        if ($pos -lt $srcText.LastIndexOf($failed, $end)) { throw 'Unexpected retry control flow' }
        $srcText = $srcText.Insert($pos, "neoRoute(metadata, rule, proxy, $connection, neoStart, neoRouted, neoFailures, err)`n")
    }
    $srcText = & (Join-Path $PSScriptRoot 'android-transport-overlay.ps1') -Source $srcText
    Set-Content -LiteralPath $trace -Value $srcText -Encoding utf8NoBOM
    $sample = Join-Path $src 'tunnel/neo_activity.go'
    $sampleSource = Join-Path $PSScriptRoot 'android-activity.go'
    $logger = (Resolve-Path log/log.go).Path
    $events = Join-Path $dir 'android-events.go'
    $stream = 'func NeoActivity(data string) { logCh <- Event{LogLevel: INFO, Payload: "[NeoRoute] " + data} }'
    ((Get-Content $logger -Raw) + "`n" + $stream) | Set-Content $events -Encoding utf8NoBOM
    $overlay = Join-Path $dir 'android-overlay.json'
    $owner = Join-Path $src 'tunnel/neo_owner.go'
    $transport = Join-Path $src 'tunnel/neo_transport.go'
    $tcp = Join-Path $src 'common/net/neo_tcp.go'
    $node = Join-Path $src 'adapter/outbound/neo_node.go'
    $anytls = (Resolve-Path adapter/outbound/anytls.go).Path
    $nodeOverlay = Join-Path $dir 'android-anytls.go'
    $nodeCode = Get-Content $anytls -Raw
    $dial = 'singDialer := proxydialer.NewSingDialer(outbound.dialer)'
    if (!$nodeCode.Contains($dial)) { throw 'Unexpected AnyTLS dialer' }
    $nodeCode.Replace($dial, 'var sessionDialer C.Dialer = outbound.dialer
    if option.DialerProxy == "" { sessionDialer = neoNodeDialer{sessionDialer,option.Name} }
    singDialer := proxydialer.NewSingDialer(sessionDialer)') | Set-Content $nodeOverlay -Encoding utf8NoBOM
    @{Replace=@{$target=$shim; $executor=$androidExecutor; $tunnel=$trace; $sample=$sampleSource; $logger=$events
        $tcp=(Join-Path $PSScriptRoot 'android-tcp.go')
        $node=(Join-Path $PSScriptRoot 'android-node.go')
        $anytls=$nodeOverlay
        $owner=(Join-Path $PSScriptRoot 'android-owner.go')
        $transport=(Join-Path $PSScriptRoot 'android-transport.go')}} |
        ConvertTo-Json | Set-Content $overlay -Encoding utf8NoBOM
    $output = Join-Path $dir 'libmihomo.so'
    go build -mod=readonly -trimpath -buildvcs=false -overlay $overlay -tags with_gvisor -ldflags '-s -w -X github.com/metacubex/mihomo/constant.Version=alpha-8800161-android' -o $output .
    if ($LASTEXITCODE) { throw 'Mihomo build failed' }
    New-Item -ItemType Directory -Path $dest -Force | Out-Null
    Copy-Item -LiteralPath $output -Destination $dest
} finally {
    Pop-Location
    foreach ($name in $original.Keys) { [Environment]::SetEnvironmentVariable($name, $original[$name]) }
}
