package tunnel

import (
	"encoding/binary"
	"io"
	"net"
	"os"
	"time"

	C "github.com/metacubex/mihomo/constant"
)

var neoOwnerSocket = os.Getenv("CLASH_NEO_OWNER_SOCKET")

// Called once for each TCP connection and new UDP flow, before preHandleMetadata
// replaces the destination address with a hostname. Unknown owners fall through
// to the normal domain, GeoIP and MATCH rules.
func neoOwner(m *C.Metadata) {
	if neoOwnerSocket == "" || m.Type != C.TUN || !m.SrcIP.IsValid() || !m.DstIP.IsValid() {
		return
	}
	protocol := byte(6)
	if m.NetWork == C.UDP {
		protocol = 17
	}
	src, dst := m.SrcIP.Unmap().AsSlice(), m.DstIP.Unmap().AsSlice()
	buf := make([]byte, 0, 39)
	buf = append(buf, protocol, byte(len(src)))
	buf = append(buf, src...)
	buf = binary.BigEndian.AppendUint16(buf, m.SrcPort)
	buf = append(buf, byte(len(dst)))
	buf = append(buf, dst...)
	buf = binary.BigEndian.AppendUint16(buf, m.DstPort)
	deadline := time.Now().Add(200 * time.Millisecond)
	c, err := net.DialTimeout("unix", "@"+neoOwnerSocket, time.Until(deadline))
	if err != nil {
		return
	}
	defer c.Close()
	if c.SetDeadline(deadline) != nil {
		return
	}
	if _, err = c.Write(buf); err != nil {
		return
	}
	reply, err := io.ReadAll(io.LimitReader(c, 261))
	if err != nil || len(reply) < 4 || len(reply) > 260 {
		return
	}
	m.Uid = binary.BigEndian.Uint32(reply)
	m.Process = string(reply[4:])
	m.ProcessPath = m.Process
}

func neoFailure(m *C.Metadata, err error) {
	now := time.Now()
	neoRoute(m, nil, nil, nil, now, now, 0, err)
}
