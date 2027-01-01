// Android: measure the actual shared AnyTLS connection to the node.
// A retransmission on this socket cannot be assigned to a specific app.
package outbound

import (
	"context"
	"encoding/json"
	N "github.com/metacubex/mihomo/common/net"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/log"
	"net"
	"time"
)

type neoNodeDialer struct {
	C.Dialer
	name string
}

type neoNodeConn struct {
	net.Conn
	finish func()
}

func (c *neoNodeConn) Upstream() any { return c.Conn }
func (c *neoNodeConn) Close() error {
	c.finish()
	return c.Conn.Close()
}

func (d neoNodeDialer) DialContext(ctx context.Context, network, address string) (net.Conn, error) {
	conn, err := d.Dialer.DialContext(ctx, network, address)
	if err != nil {
		return conn, err
	}
	sock, ok := N.FindUpstream[*net.TCPConn](conn, nil)
	if !ok {
		return conn, nil
	}
	reported := false
	finish := N.ObserveNeoTCP(sock, func(final, measured bool, delta uint32) {
		if !measured || (reported && delta == 0) {
			return
		}
		reported = true
		event := struct {
			Host, Network, Rule, Payload, Group, Node, Error, Phase string
			At                                                      int64
			Lookup, Dial, Attempts, Retransmits                     uint32
			TcpMeasured                                             bool
		}{Network: "tcp", Node: d.name, Phase: "proxy", At: time.Now().UnixMilli(), TcpMeasured: true, Retransmits: delta}
		if delta > 0 {
			event.Error = "retransmit"
		}
		if data, e := json.Marshal(event); e == nil {
			log.NeoActivity(string(data))
		}
	})
	return &neoNodeConn{Conn: conn, finish: finish}, nil
}
