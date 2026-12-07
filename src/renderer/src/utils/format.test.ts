import { describe, expect, it } from 'vitest'
import { formatLatency, formatThroughput, formatTraffic, getLatencyTone } from './format'

describe('format utilities', () => {
  it('formats latency with consistent space before ms and explicit statuses', () => {
    expect(formatLatency(38)).toBe('38 ms')
    expect(formatLatency(142.4)).toBe('142 ms')
    expect(formatLatency(0)).toBe('Timeout')
    expect(formatLatency(9999)).toBe('Timeout')
    expect(formatLatency(10000)).toBe('Timeout')
    expect(formatLatency(-1)).toBe('Untested')
    expect(formatLatency(undefined, { untested: 'Test', timeout: 'Timed out' })).toBe('Test')
    expect(formatLatency(0, { untested: 'Test', timeout: 'Timed out' })).toBe('Timed out')
  })

  it('classifies latency tones consistently', () => {
    expect(getLatencyTone(-1)).toBe('untested')
    expect(getLatencyTone(0)).toBe('timeout')
    expect(getLatencyTone(9999)).toBe('timeout')
    expect(getLatencyTone(10000)).toBe('timeout')
    expect(getLatencyTone(38)).toBe('fast')
    expect(getLatencyTone(220)).toBe('medium')
    expect(getLatencyTone(480)).toBe('slow')
  })

  it('formats traffic and throughput with consistent units', () => {
    expect(formatTraffic(512)).toBe('512.0 B')
    expect(formatThroughput(2048)).toBe('2.00 KB/s')
  })
})
