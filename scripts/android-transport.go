// Android overlay for tunnel. Never persist packet contents, local addresses or socket IDs.
package tunnel

import (
	"encoding/json"
	"net"
	"sync"
	"time"

	"github.com/metacubex/mihomo/common/callback"
	N "github.com/metacubex/mihomo/common/net"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/log"
	"github.com/metacubex/mihomo/tunnel/statistic"
)

type neoTransport struct {
	Host, Network, Rule, Payload, Group, Node, Error, Package, Phase string
	At                                                               int64
	Lookup, Dial, Attempts, Uid, Retransmits, DroppedPackets         uint32
	Port                                                             uint16
	TcpMeasured                                                      bool
	BytesOut, BytesIn                                                uint64
}

func neoTarget(m *C.Metadata) string {
	if m.Host != "" {
		return m.Host
	}
	if m.SniffHost != "" {
		return m.SniffHost
	}
	if m.DstIP.IsValid() {
		return m.DstIP.Unmap().String()
	}
	return ""
}

func (v neoTransport) emit() {
	if v.Host == "" || len(v.Host) > 253 {
		return
	}
	v.Phase = "transport"
	v.At = time.Now().UnixMilli()
	if data, err := json.Marshal(v); err == nil {
		log.NeoActivity(string(data))
	}
}

func neoObservation(info *statistic.TrackerInfo, group string) neoTransport {
	m := info.Metadata
	return neoTransport{
		Host: neoTarget(m), Network: m.NetWork.String(), Port: m.DstPort,
		Package: m.Process, Uid: m.Uid, Group: group, Node: info.Chain.Last(),
		Rule: info.Rule, Payload: info.RulePayload,
		BytesOut: uint64(info.UploadTotal.Load()), BytesIn: uint64(info.DownloadTotal.Load()),
	}
}

func neoUDPClosed(info *statistic.TrackerInfo, group string) {
	if info.Metadata.Type != C.TUN || info.UploadTotal.Load() == 0 || info.DownloadTotal.Load() != 0 {
		return
	}
	v := neoObservation(info, group)
	v.Error = "no_reply"
	v.emit()
}

// A TCP socket belongs to the outbound leg. Never charge a shared tunnel's
// counters to one flow, or interpret an inaccessible socket as zero retries.
func neoTCPConn(t statistic.Tracker) *net.TCPConn {
	configMux.RLock()
	leaf := proxies[t.Chains().Last()]
	configMux.RUnlock()
	if leaf == nil {
		return nil
	}
	settings := leaf.ProxyInfo()
	if settings.SMUX || settings.DialerProxy != "" {
		return nil
	}
	switch leaf.Type() {
	case C.Direct, C.Socks5, C.Http, C.Shadowsocks, C.ShadowsocksR, C.Trojan, C.Vless, C.Vmess:
		conn, _ := N.FindUpstream[*net.TCPConn](t, nil)
		return conn
	}
	return nil
}

type neoTCPTracker interface {
	C.Conn
	statistic.Tracker
}

func neoObserveTCP(t neoTCPTracker, group string) C.Conn {
	info := t.Info()
	if info.Metadata.Type != C.TUN || info.Chain.Last() == "REJECT" || info.Chain.Last() == "REJECT-DROP" {
		return t
	}
	socket := neoTCPConn(t)
	var reported bool
	finish := N.ObserveNeoTCP(socket, func(final, measured bool, delta uint32) {
		v := neoObservation(info, group)
		v.TcpMeasured = measured
		v.Retransmits = delta
		if delta > 0 {
			v.Error = "retransmit"
		}
		if final && v.BytesOut > 0 && v.BytesIn == 0 {
			v.Error = "no_reply"
		}
		if v.Error != "" || (final && measured && !reported) {
			v.emit()
			reported = true
		}
	})
	return callback.NewCloseCallbackConn(t, finish)
}

// Count actual local queue drops separately from unanswered UDP sessions.
// Packet dispatch must not wait on the log channel when a queue is saturated.
type neoDropTarget struct {
	host string
	port uint16
}

var neoDrops struct {
	sync.Mutex
	batch map[neoDropTarget]uint32
}

func neoUDPQueueDrop(m *C.Metadata) {
	if m.Type != C.TUN {
		return
	}
	key := neoDropTarget{neoTarget(m), m.DstPort}
	if key.host == "" || len(key.host) > 253 {
		return
	}
	neoDrops.Lock()
	defer neoDrops.Unlock()
	if neoDrops.batch == nil {
		neoDrops.batch = make(map[neoDropTarget]uint32)
		time.AfterFunc(time.Second, func() {
			neoDrops.Lock()
			batch := neoDrops.batch
			neoDrops.batch = nil
			neoDrops.Unlock()
			for k, n := range batch {
				neoTransport{Host: k.host, Port: k.port, Network: "udp", Error: "udp_drop", DroppedPackets: n}.emit()
			}
		})
	}
	if len(neoDrops.batch) < 256 || neoDrops.batch[key] != 0 {
		neoDrops.batch[key]++
	}
}
