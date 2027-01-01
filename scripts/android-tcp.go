// Android: read only the local TCP socket's cumulative retransmission counter.
package net

import (
	"golang.org/x/sys/unix"
	"net"
	"sync"
	"time"
)

func NeoRetransmits(c *net.TCPConn) (uint32, bool) {
	if c == nil {
		return 0, false
	}
	raw, err := c.SyscallConn()
	if err != nil {
		return 0, false
	}
	var info *unix.TCPInfo
	var queryErr error
	err = raw.Control(func(fd uintptr) { info, queryErr = unix.GetsockoptTCPInfo(int(fd), unix.IPPROTO_TCP, unix.TCP_INFO) })
	if err != nil || queryErr != nil || info == nil {
		return 0, false
	}
	return info.Total_retrans, true
}

// A final sample occurs before Close. The timer sends only new deltas.
// An unsupported connection still receives the final callback for byte accounting.
func ObserveNeoTCP(c *net.TCPConn, report func(final, measured bool, delta uint32)) func() {
	var mu sync.Mutex
	var timer *time.Timer
	var last uint32
	sample := func(final bool) {
		total, measured := NeoRetransmits(c)
		var delta uint32
		if measured && total > last {
			delta = total - last
			last = total
		}
		if final || delta > 0 {
			report(final, measured, delta)
		}
	}
	if c != nil {
		const interval = 10 * time.Second
		mu.Lock()
		timer = time.AfterFunc(interval, func() {
			mu.Lock()
			defer mu.Unlock()
			if timer != nil {
				sample(false)
				timer.Reset(interval)
			}
		})
		mu.Unlock()
	}
	return sync.OnceFunc(func() {
		mu.Lock()
		defer mu.Unlock()
		if timer != nil {
			timer.Stop()
			timer = nil
		}
		sample(true)
	})
}
