param([Parameter(Mandatory)][string]$Source)
$ErrorActionPreference = 'Stop'

$tcp = 'statistic.NewTCPTracker(remoteConn, statistic.DefaultManager, metadata, rule, int64(peekLen), 0, true)'
$udp = 'go handleUDPToLocal(writeBackProxy, pc, sender, key, oAddrPort)'
$drop = "case udpQueues[queueNo] <- packetAdapter:`n`tdefault:`n`t`tpacket.Drop()"
foreach ($marker in $tcp, $udp, $drop) {
    if ($Source.IndexOf($marker) -lt 0 -or $Source.IndexOf($marker) -ne $Source.LastIndexOf($marker)) {
        throw "Unexpected Android transport hook: $marker"
    }
}
$Source = $Source.Replace($tcp, "neoObserveTCP($tcp, proxy.Name())")
$Source = $Source.Replace($udp, @'
go func() {
                defer neoUDPClosed(pc.Info(), proxy.Name())
                handleUDPToLocal(writeBackProxy, pc, sender, key, oAddrPort)
            }()
'@)
$Source.Replace($drop, $drop.Replace('packet.Drop()', "neoUDPQueueDrop(metadata)`n`t`tpacket.Drop()"))
