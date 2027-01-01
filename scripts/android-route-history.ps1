# PowerShell 7. Outputs one JSON object. Reading never changes routing or starts a VPN.
[CmdletBinding()]
param(
    [string]$Serial,
    [DateTimeOffset]$Since = [DateTimeOffset]::Now.AddHours(-1),
    [DateTimeOffset]$Until = [DateTimeOffset]::Now,
    [string]$HostName,
    [string]$Package,
    [switch]$IssuesOnly,
    [ValidateRange(1,100000)][int]$Limit = 100,
    [ValidateRange(0,9223372036854775807)][long]$BeforeId = 0,
    [ValidateSet('on','off')][string]$Recording,
    [switch]$OpenApp
)
$ErrorActionPreference = 'Stop'
if ($Since -ge $Until) { throw 'Since must precede Until.' }
$pkg = 'party.mihomo.app.mobile.smoketest'
$sdk = $env:ANDROID_HOME ?? $env:ANDROID_SDK_ROOT ?? "$env:LOCALAPPDATA\Android\Sdk"
$adb = Join-Path $sdk 'platform-tools\adb.exe'
if (!(Test-Path $adb)) { $adb = (Get-Command adb -ErrorAction Stop).Source }
$devices = @(& $adb devices | ForEach-Object { if ($_ -match '^(\S+)\s+device\s*$') { $Matches[1] } })
if (!$Serial -and $devices.Count -eq 1) { $Serial = $devices[0] }
if (!$Serial -or $Serial -notin $devices) { throw 'Select one connected phone with -Serial.' }

function Invoke-NeoHistoryRequest([hashtable]$Request) {
    $json = ConvertTo-Json -InputObject $Request -Compress
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)).TrimEnd('=').Replace('+','-').Replace('/','_')
    for ($attempt = 0; $attempt -lt 16; $attempt++) {
        $raw = & $adb -s $Serial shell content call --uri "content://$pkg.control" --method control --arg $encoded
        if ($LASTEXITCODE -or $raw -notmatch 'response=([A-Za-z0-9_-]+)') { throw 'No response from Clash Neo 2.1.13 or later.' }
        $data = $Matches[1].Replace('-','+').Replace('_','/')
        $data = $data.PadRight([Math]::Ceiling($data.Length/4)*4,'=')
        $reply = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($data)) | ConvertFrom-Json
        if ($reply.error -eq 'NOT_READY' -and $OpenApp) {
            if (!$attempt) { & $adb -s $Serial shell am start -W -n "$pkg/party.mihomo.app.MainActivity" | Out-Null }
            Start-Sleep -Milliseconds 600
            continue
        }
        if ($reply.error) { throw $reply.error }
        return $reply.result
    }
    throw 'Clash Neo is not ready.'
}

if ($Recording) {
    $result = Invoke-NeoHistoryRequest @{ op='setRouteHistory'; enabled=($Recording -eq 'on') }
    if ($result.enabled -ne ($Recording -eq 'on')) { throw 'Recording change was not accepted.' }
}
$query = @{ op='routeHistory'; since=$Since.ToUnixTimeMilliseconds(); until=$Until.ToUnixTimeMilliseconds(); issuesOnly=$IssuesOnly.IsPresent }
if ($HostName) { $query.host = $HostName }
if ($Package) { $query.package = $Package }
if ($BeforeId) { $query.beforeId = $BeforeId }
$rows = [Collections.Generic.List[object]]::new()
do {
    $query.limit = [Math]::Min(100, $Limit - $rows.Count)
    $page = Invoke-NeoHistoryRequest $query
    foreach ($row in $page.rows) {
        $row | Add-Member -NotePropertyName localTime -NotePropertyValue ([DateTimeOffset]::FromUnixTimeMilliseconds($row.at).ToLocalTime().ToString('o'))
        $rows.Add($row)
    }
    if (!$page.nextBeforeId) { break }
    if ($query.beforeId -and $page.nextBeforeId -ge $query.beforeId) { throw 'Cursor did not advance.' }
    $query.beforeId = $page.nextBeforeId
} while ($rows.Count -lt $Limit)
[ordered]@{
    enabled=$page.enabled
    trafficEnabled=$page.trafficEnabled
    since=$query.since
    until=$query.until
    count=$rows.Count
    nextBeforeId=$page.nextBeforeId
    rows=$rows
} | ConvertTo-Json -Depth 6 -Compress
