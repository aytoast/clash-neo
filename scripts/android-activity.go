// Compiled into Mihomo's tunnel package by the Android build overlay.
package tunnel

import (
	"encoding/json"
	"strings"
	"time"

	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/log"
)

// One observation per completed dial, including short connections and retries.
// Never forward the error string, source address, URL or request contents.
func neoRoute(m *C.Metadata, rule C.Rule, proxy C.Proxy, conn C.Connection, start, routed time.Time, failures int, err error) {
	if m.Type != C.TUN {
		return
	}
	host := m.Host
	if host == "" {
		host = m.SniffHost
	}
	if host == "" && m.DstIP.IsValid() {
		host = m.DstIP.Unmap().String()
	}
	if host == "" || len(host) > 253 {
		return
	}

	now := time.Now()
	out := struct {
		Host, Network, Rule, Payload, Group, Node, Error string
		Package                                          string
		Uid                                              uint32
		At, Lookup, Dial                                 int64
		Attempts                                         int
		Port                                             uint16
	}{
		Host: host, Port: m.DstPort, Network: m.NetWork.String(), At: now.UnixMilli(),
		Package: m.Process, Uid: m.Uid,
		Lookup: routed.Sub(start).Milliseconds(), Dial: now.Sub(routed).Milliseconds(),
		Attempts: failures,
	}
	if rule != nil {
		out.Rule = rule.RuleType().String()
		out.Payload = rule.Payload()
	}
	if proxy != nil {
		out.Group = proxy.Name()
	}
	if err == nil {
		out.Attempts++
		if conn != nil {
			out.Node = conn.Chains().Last()
		}
		if out.Node == "REJECT" || out.Node == "REJECT-DROP" {
			out.Error = "blocked"
		}
	} else {
		reason := strings.ToLower(err.Error())
		switch {
		case strings.Contains(reason, "dns"), strings.Contains(reason, "resolve"), strings.Contains(reason, "lookup "), strings.Contains(reason, "no such host"):
			out.Error = "dns"
		case strings.Contains(reason, "tls"), strings.Contains(reason, "certificate"):
			out.Error = "tls"
		case strings.Contains(reason, "timeout"), strings.Contains(reason, "deadline exceeded"), strings.Contains(reason, "timed out"):
			out.Error = "timeout"
		case strings.Contains(reason, "refused"):
			out.Error = "refused"
		default:
			out.Error = "failed"
		}
	}
	if data, err := json.Marshal(out); err == nil {
		log.NeoActivity(string(data))
	}
}
