import React, { useMemo } from 'react'
import { inferCountryFromName } from '../../../../shared/proxy-tags'
import { COUNTRY_BORDERS_PATH, LANDMASS_PATH } from './world-map-land'

export interface MapHubPoint {
  id: string
  label: string
  latitude: number
  longitude: number
  active: boolean
  degraded?: boolean
  canSwitch?: boolean
}

interface WorldMapHeroProps {
  connected: boolean
  degraded?: boolean
  latitude: number
  longitude: number
  locationLabel: string
  originLocation?: {
    latitude: number
    longitude: number
    label: string
  }
  hubPoints?: MapHubPoint[]
  topRightControls?: React.ReactNode
  bottomOverlay?: React.ReactNode
  showCallout?: boolean
  heightClassName?: string
  onPinClick?: () => void
  onHubClick?: (hub: MapHubPoint) => void
}

interface GeoResolutionInput {
  latitude?: number
  longitude?: number
  countryCode?: string
  city?: string
  country?: string
  nodeName?: string
  isDirect?: boolean
}

export interface GeoCoordinatesResult {
  latitude: number
  longitude: number
  countryCode?: string
  label: string
  isApproximate: boolean
}

const CITY_COORDS: Array<{
  pattern: RegExp
  latitude: number
  longitude: number
  countryCode: string
  label: string
}> = [
  {
    pattern: /hong\s*kong|\bhkg?\b|香港/i,
    latitude: 22.3193,
    longitude: 114.1694,
    countryCode: 'HK',
    label: 'Hong Kong'
  },
  {
    pattern: /taipei|taiwan|\btpe\b|台北|台湾|台灣/i,
    latitude: 25.033,
    longitude: 121.5654,
    countryCode: 'TW',
    label: 'Taipei'
  },
  {
    pattern: /tokyo|\btyo\b|\bnrt\b|东京/i,
    latitude: 35.6762,
    longitude: 139.6503,
    countryCode: 'JP',
    label: 'Tokyo'
  },
  {
    pattern: /osaka|\bkix\b|大阪/i,
    latitude: 34.6937,
    longitude: 135.5023,
    countryCode: 'JP',
    label: 'Osaka'
  },
  {
    pattern: /singapore|\bsin\b|新加坡|狮城/i,
    latitude: 1.3521,
    longitude: 103.8198,
    countryCode: 'SG',
    label: 'Singapore'
  },
  {
    pattern: /seoul|\bicn\b|首尔/i,
    latitude: 37.5665,
    longitude: 126.978,
    countryCode: 'KR',
    label: 'Seoul'
  },
  {
    pattern: /los\s*angeles|\blax\b|洛杉矶/i,
    latitude: 34.0522,
    longitude: -118.2437,
    countryCode: 'US',
    label: 'Los Angeles'
  },
  {
    pattern: /san\s*jose|silicon\s*valley|san\s*francisco|\bsjc\b|\bsfo\b|圣何塞|硅谷|旧金山/i,
    latitude: 37.3382,
    longitude: -121.8863,
    countryCode: 'US',
    label: 'San Jose'
  },
  {
    pattern: /seattle|\bsea\b|西雅图/i,
    latitude: 47.6062,
    longitude: -122.3321,
    countryCode: 'US',
    label: 'Seattle'
  },
  {
    pattern: /new\s*york|\bnyc\b|\bjfk\b|纽约/i,
    latitude: 40.7128,
    longitude: -74.006,
    countryCode: 'US',
    label: 'New York'
  },
  {
    pattern: /dallas|\bdfw\b/i,
    latitude: 32.7767,
    longitude: -96.797,
    countryCode: 'US',
    label: 'Dallas'
  },
  {
    pattern: /chicago|\bord\b/i,
    latitude: 41.8781,
    longitude: -87.6298,
    countryCode: 'US',
    label: 'Chicago'
  },
  {
    pattern: /miami|\bmia\b/i,
    latitude: 25.7617,
    longitude: -80.1918,
    countryCode: 'US',
    label: 'Miami'
  },
  {
    pattern: /london|\blhr\b|伦敦/i,
    latitude: 51.5072,
    longitude: -0.1276,
    countryCode: 'GB',
    label: 'London'
  },
  {
    pattern: /frankfurt|\bfra\b|法兰克福/i,
    latitude: 50.1109,
    longitude: 8.6821,
    countryCode: 'DE',
    label: 'Frankfurt'
  },
  {
    pattern: /amsterdam|\bams\b/i,
    latitude: 52.3676,
    longitude: 4.9041,
    countryCode: 'NL',
    label: 'Amsterdam'
  },
  {
    pattern: /paris|\bcdg\b|巴黎/i,
    latitude: 48.8566,
    longitude: 2.3522,
    countryCode: 'FR',
    label: 'Paris'
  },
  {
    pattern: /zurich|\bzrh\b/i,
    latitude: 47.3769,
    longitude: 8.5417,
    countryCode: 'CH',
    label: 'Zurich'
  },
  {
    pattern: /sydney|\bsyd\b|悉尼/i,
    latitude: -33.8688,
    longitude: 151.2093,
    countryCode: 'AU',
    label: 'Sydney'
  },
  {
    pattern: /melbourne|\bmel\b|墨尔本/i,
    latitude: -37.8136,
    longitude: 144.9631,
    countryCode: 'AU',
    label: 'Melbourne'
  },
  {
    pattern: /toronto|\byyz\b|多伦多/i,
    latitude: 43.6532,
    longitude: -79.3832,
    countryCode: 'CA',
    label: 'Toronto'
  },
  {
    pattern: /vancouver|\byvr\b|温哥华/i,
    latitude: 49.2827,
    longitude: -123.1207,
    countryCode: 'CA',
    label: 'Vancouver'
  },
  {
    pattern: /mumbai|\bbom\b/i,
    latitude: 19.076,
    longitude: 72.8777,
    countryCode: 'IN',
    label: 'Mumbai'
  },
  {
    pattern: /istanbul|\bist\b/i,
    latitude: 41.0082,
    longitude: 28.9784,
    countryCode: 'TR',
    label: 'Istanbul'
  },
  {
    pattern: /moscow|\bsvo\b/i,
    latitude: 55.7558,
    longitude: 37.6173,
    countryCode: 'RU',
    label: 'Moscow'
  },
  {
    pattern: /bangkok|\bbkk\b/i,
    latitude: 13.7563,
    longitude: 100.5018,
    countryCode: 'TH',
    label: 'Bangkok'
  },
  {
    pattern: /ho\s*chi\s*minh|\bsgn\b/i,
    latitude: 10.8231,
    longitude: 106.6297,
    countryCode: 'VN',
    label: 'Ho Chi Minh'
  },
  {
    pattern: /kuala\s*lumpur|\bkul\b/i,
    latitude: 3.139,
    longitude: 101.6869,
    countryCode: 'MY',
    label: 'Kuala Lumpur'
  },
  {
    pattern: /jakarta|\bcgk\b/i,
    latitude: -6.2088,
    longitude: 106.8456,
    countryCode: 'ID',
    label: 'Jakarta'
  },
  {
    pattern: /manila|\bmnl\b/i,
    latitude: 14.5995,
    longitude: 120.9842,
    countryCode: 'PH',
    label: 'Manila'
  },
  {
    pattern: /shanghai|上海/i,
    latitude: 31.2304,
    longitude: 121.4737,
    countryCode: 'CN',
    label: 'Shanghai'
  },
  {
    pattern: /beijing|北京/i,
    latitude: 39.9042,
    longitude: 116.4074,
    countryCode: 'CN',
    label: 'Beijing'
  },
  {
    pattern: /sao\s*paulo|\bgru\b/i,
    latitude: -23.5505,
    longitude: -46.6333,
    countryCode: 'BR',
    label: 'Sao Paulo'
  }
]

const COUNTRY_COORDS: Record<string, { latitude: number; longitude: number; label: string }> = {
  HK: { latitude: 22.3193, longitude: 114.1694, label: 'Hong Kong' },
  TW: { latitude: 25.033, longitude: 121.5654, label: 'Taiwan' },
  JP: { latitude: 35.6762, longitude: 139.6503, label: 'Japan' },
  SG: { latitude: 1.3521, longitude: 103.8198, label: 'Singapore' },
  US: { latitude: 34.0522, longitude: -118.2437, label: 'United States' },
  KR: { latitude: 37.5665, longitude: 126.978, label: 'South Korea' },
  GB: { latitude: 51.5072, longitude: -0.1276, label: 'United Kingdom' },
  DE: { latitude: 50.1109, longitude: 8.6821, label: 'Germany' },
  FR: { latitude: 48.8566, longitude: 2.3522, label: 'France' },
  CA: { latitude: 43.6532, longitude: -79.3832, label: 'Canada' },
  AU: { latitude: -33.8688, longitude: 151.2093, label: 'Australia' },
  NL: { latitude: 52.3676, longitude: 4.9041, label: 'Netherlands' },
  IN: { latitude: 19.076, longitude: 72.8777, label: 'India' },
  RU: { latitude: 55.7558, longitude: 37.6173, label: 'Russia' },
  AL: { latitude: 41.3275, longitude: 19.8187, label: 'Albania' },
  AM: { latitude: 40.1792, longitude: 44.4991, label: 'Armenia' },
  GE: { latitude: 41.7151, longitude: 44.8271, label: 'Georgia' },
  MD: { latitude: 47.0105, longitude: 28.8638, label: 'Moldova' },
  TR: { latitude: 41.0082, longitude: 28.9784, label: 'Turkey' },
  TH: { latitude: 13.7563, longitude: 100.5018, label: 'Thailand' },
  VN: { latitude: 10.8231, longitude: 106.6297, label: 'Vietnam' },
  MY: { latitude: 3.139, longitude: 101.6869, label: 'Malaysia' },
  ID: { latitude: -6.2088, longitude: 106.8456, label: 'Indonesia' },
  PH: { latitude: 14.5995, longitude: 120.9842, label: 'Philippines' },
  CN: { latitude: 31.2304, longitude: 121.4737, label: 'China' },
  CH: { latitude: 47.3769, longitude: 8.5417, label: 'Switzerland' },
  SE: { latitude: 59.3293, longitude: 18.0686, label: 'Sweden' },
  ES: { latitude: 40.4168, longitude: -3.7038, label: 'Spain' },
  IT: { latitude: 45.4642, longitude: 9.19, label: 'Italy' },
  BR: { latitude: -23.5505, longitude: -46.6333, label: 'Brazil' }
}

function isValidCoordPair(lat?: number, lon?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    !(lat === 0 && lon === 0)
  )
}

/** Resolve active egress / proxy node geo coordinates with offline fallbacks. */
export function resolveGeoCoordinates(input: GeoResolutionInput): GeoCoordinatesResult {
  const normalizedCode =
    input.countryCode?.trim().toUpperCase() ||
    inferCountryFromName(input.nodeName || '') ||
    undefined

  if (input.isDirect) {
    if (isValidCoordPair(input.latitude, input.longitude)) {
      return {
        latitude: input.latitude as number,
        longitude: input.longitude as number,
        countryCode: normalizedCode,
        label: input.city || input.country || 'Direct Local',
        isApproximate: false
      }
    }
    return {
      latitude: 31.2304,
      longitude: 121.4737,
      countryCode: normalizedCode ?? 'CN',
      label: 'Direct Local',
      isApproximate: true
    }
  }

  if (isValidCoordPair(input.latitude, input.longitude)) {
    const cleanCity = input.city && input.city !== 'Development' ? input.city : undefined
    const cleanCountry = input.country && input.country !== 'Localhost' ? input.country : undefined
    return {
      latitude: input.latitude as number,
      longitude: input.longitude as number,
      countryCode: normalizedCode,
      label: cleanCity || cleanCountry || COUNTRY_COORDS[normalizedCode ?? '']?.label || 'Exit',
      isApproximate: false
    }
  }

  const haystack = `${input.city ?? ''} ${input.nodeName ?? ''}`.trim()
  if (haystack) {
    for (const city of CITY_COORDS) {
      if (city.pattern.test(haystack)) {
        return {
          latitude: city.latitude,
          longitude: city.longitude,
          countryCode: city.countryCode,
          label: city.label,
          isApproximate: true
        }
      }
    }
  }

  if (normalizedCode && COUNTRY_COORDS[normalizedCode]) {
    const match = COUNTRY_COORDS[normalizedCode]
    return {
      latitude: match.latitude,
      longitude: match.longitude,
      countryCode: normalizedCode,
      label: input.city || input.country || match.label,
      isApproximate: true
    }
  }

  return {
    latitude: 22.3193,
    longitude: 114.1694,
    countryCode: 'HK',
    label: input.city || input.country || 'Hong Kong',
    isApproximate: true
  }
}

export const MAP_WIDTH = 720
export const MAP_HEIGHT = 368
const LAT_MAX = 76
const LAT_MIN = -56
const MILLER_MAX = 1.25 * Math.asinh(Math.tan(0.8 * ((LAT_MAX * Math.PI) / 180)))
const MILLER_MIN = 1.25 * Math.asinh(Math.tan(0.8 * ((LAT_MIN * Math.PI) / 180)))

export function projectGeo(lon: number, lat: number): [number, number] {
  const clampedLon = Math.max(-180, Math.min(180, lon))
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat))
  const x = ((clampedLon + 180) / 360) * MAP_WIDTH
  const my = 1.25 * Math.asinh(Math.tan(0.8 * ((clampedLat * Math.PI) / 180)))
  const y = ((MILLER_MAX - my) / (MILLER_MAX - MILLER_MIN)) * MAP_HEIGHT
  return [Number(x.toFixed(1)), Number(y.toFixed(1))]
}

const GRATICULE_LAT_Y = [-30, 0, 30, 60].map((lat) => projectGeo(0, lat)[1])
const GRATICULE_LON_X = [-120, -60, 0, 60, 120].map((lon) => projectGeo(lon, 0)[0])

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

const WorldMapHero: React.FC<WorldMapHeroProps> = ({
  connected,
  degraded = false,
  latitude,
  longitude,
  locationLabel,
  originLocation,
  hubPoints = [],
  topRightControls,
  bottomOverlay,
  showCallout = true,
  heightClassName = 'h-[196px]',
  onPinClick,
  onHubClick
}) => {
  const scale = 1.75

  const [pinX, pinY] = useMemo(() => projectGeo(longitude, latitude), [longitude, latitude])

  const originProjected = useMemo(() => {
    if (!originLocation) return null
    const [rawX, rawY] = projectGeo(originLocation.longitude, originLocation.latitude)
    const candidates = [rawX - MAP_WIDTH, rawX, rawX + MAP_WIDTH]
    const bestX = candidates.reduce((best, cand) =>
      Math.abs(cand - pinX) < Math.abs(best - pinX) ? cand : best
    )
    return { x: bestX, y: rawY, label: originLocation.label }
  }, [originLocation, pinX])

  const tunnelArcPath = useMemo(() => {
    if (!originProjected) return null
    const dx = pinX - originProjected.x
    const dy = pinY - originProjected.y
    const dist = Math.hypot(dx, dy)
    if (dist < 6) return null
    const mx = (originProjected.x + pinX) / 2
    const my = (originProjected.y + pinY) / 2 - Math.min(36, dist * 0.22)
    return `M ${originProjected.x.toFixed(2)} ${originProjected.y.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${pinX.toFixed(2)} ${pinY.toFixed(2)}`
  }, [originProjected, pinX, pinY])

  const projectedHubs = useMemo(
    () =>
      hubPoints
        .filter((hub) => !hub.active)
        .map((hub) => {
          const [x, y] = projectGeo(hub.longitude, hub.latitude)
          return { ...hub, x, y }
        }),
    [hubPoints]
  )

  // Always center the active exit city horizontally; wrap the base map horizontally so East Asia / Oceania never clamp off-center.
  const tx = MAP_WIDTH / 2 - pinX * scale
  const focusCenterY = bottomOverlay ? MAP_HEIGHT * 0.44 : MAP_HEIGHT * 0.5
  const ty = clamp(focusCenterY - pinY * scale, MAP_HEIGHT - MAP_HEIGHT * scale, 0)

  const pillText = locationLabel
  const pillWidth = Math.max(126, Math.min(340, Math.round(pillText.length * 11.4 + 34)))
  const screenPinX = pinX * scale + tx
  const screenPinY = pinY * scale + ty
  const pillLocalX = clamp(screenPinX - pillWidth / 2, 12, MAP_WIDTH - pillWidth - 12) - screenPinX
  const pillLocalY = screenPinY < 104 ? 22 : -58

  const pinColor = degraded ? '#f43f5e' : connected ? '#10b981' : '#71717a'

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-b from-content2/50 via-background/90 to-content1/70 select-none transition-[height] duration-200 ease-[var(--ease-out)] ${heightClassName}`}
    >
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full block"
        role="img"
        aria-label={`VPN exit map centered on ${locationLabel}`}
      >
        <defs>
          <g id="world-map-tile">
            {/* Graticule grid */}
            {GRATICULE_LAT_Y.map((y, idx) => (
              <line
                key={`lat-${idx}`}
                x1={0}
                x2={MAP_WIDTH}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.07}
                strokeWidth={0.7 / scale}
              />
            ))}
            {GRATICULE_LON_X.map((x, idx) => (
              <line
                key={`lon-${idx}`}
                x1={x}
                x2={x}
                y1={0}
                y2={MAP_HEIGHT}
                stroke="currentColor"
                strokeOpacity={0.07}
                strokeWidth={0.7 / scale}
              />
            ))}

            {/* High-fidelity Natural Earth 50m landmasses & coastlines */}
            <path
              d={LANDMASS_PATH}
              fillRule="evenodd"
              className="fill-default-300/80 dark:fill-content2/95 stroke-default-400/65 dark:stroke-divider"
              strokeWidth={0.85 / scale}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />

            {/* Subtle internal country borders */}
            <path
              d={COUNTRY_BORDERS_PATH}
              fill="none"
              className="stroke-default-500/35 dark:stroke-foreground/15"
              strokeWidth={0.55 / scale}
              strokeLinejoin="round"
            />
          </g>
        </defs>

        <g
          style={{
            transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
            transformOrigin: '0 0',
            transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          <use href="#world-map-tile" x={-MAP_WIDTH} y={0} />
          <use href="#world-map-tile" x={0} y={0} />
          <use href="#world-map-tile" x={MAP_WIDTH} y={0} />

          {/* Origin -> VPN Tunnel Arc */}
          {tunnelArcPath && (
            <path
              d={tunnelArcPath}
              fill="none"
              stroke={connected ? '#10b981' : '#94a3b8'}
              strokeWidth={1.35 / scale}
              strokeDasharray={`${3 / scale} ${2.5 / scale}`}
              strokeOpacity={connected ? 0.72 : 0.45}
              strokeLinecap="round"
            />
          )}

          {/* Original (Direct) Location Marker */}
          {originProjected && (
            <g
              transform={`translate(${originProjected.x} ${originProjected.y}) scale(${1 / scale})`}
            >
              <circle
                r={3.2}
                className="fill-background stroke-default-500 dark:stroke-default-400"
                strokeWidth={1.4}
              />
              <circle r={1.2} className="fill-default-500 dark:fill-default-400" />
              <title>Origin: {originProjected.label}</title>
            </g>
          )}

          {/* Clickable Regional Hub Plots */}
          {projectedHubs.map((hub) => {
            const bestX = [hub.x - MAP_WIDTH, hub.x, hub.x + MAP_WIDTH].reduce((best, cand) =>
              Math.abs(cand - pinX) < Math.abs(best - pinX) ? cand : best
            )
            const hubActionLabel =
              hub.canSwitch === false ? `Open Proxies (${hub.label})` : `Switch to ${hub.label}`
            return (
              <g
                key={hub.id}
                transform={`translate(${bestX} ${hub.y}) scale(${1 / scale})`}
                role={onHubClick ? 'button' : undefined}
                tabIndex={onHubClick ? 0 : undefined}
                aria-label={onHubClick ? hubActionLabel : undefined}
                onClick={(e) => {
                  if (!onHubClick) return
                  e.stopPropagation()
                  onHubClick(hub)
                }}
                onKeyDown={(e) => {
                  if (!onHubClick) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.stopPropagation()
                    onHubClick(hub)
                  }
                }}
                className={onHubClick ? 'group cursor-pointer focus:outline-none' : undefined}
              >
                <circle r={8} fill="transparent" />
                <circle
                  r={2.8}
                  className={`transition-transform duration-150 group-hover:scale-125 group-focus-visible:scale-125 ${
                    hub.degraded
                      ? 'fill-danger/65 stroke-background/90'
                      : 'fill-sky-500/70 stroke-background/90 group-hover:fill-primary group-focus-visible:fill-primary'
                  }`}
                  strokeWidth={1}
                />
                <title>{hubActionLabel}</title>
              </g>
            )
          })}

          {/* Active Location Pin */}
          <g
            transform={`translate(${pinX} ${pinY}) scale(${1 / scale})`}
            role={onPinClick ? 'button' : undefined}
            tabIndex={onPinClick ? 0 : undefined}
            aria-label={onPinClick ? `Active location: ${locationLabel} — open Proxies` : undefined}
            onClick={() => onPinClick?.()}
            onKeyDown={(e) => {
              if (!onPinClick) return
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onPinClick()
              }
            }}
            className={onPinClick ? 'cursor-pointer focus:outline-none' : undefined}
          >
            {connected && (
              <circle
                r={5}
                fill="none"
                stroke={pinColor}
                strokeWidth={1.5}
                className="map-pin-pulse [transform-box:fill-box] origin-center"
              />
            )}
            <circle r={3.8} fill={pinColor} stroke="#ffffff" strokeWidth={1.3} />

            {/* Compact Pin Callout Pill */}
            {showCallout && (
              <g transform={`translate(${pillLocalX} ${pillLocalY})`}>
                <rect width={pillWidth} height={38} rx={11} className="fill-content1/95" />
                <text
                  x={pillWidth / 2}
                  y={25.5}
                  textAnchor="middle"
                  fontSize={19}
                  fontWeight={600}
                  className="fill-foreground"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {pillText}
                </text>
              </g>
            )}
          </g>
        </g>
      </svg>

      {/* Bottom edge blend only when an overlay sits inside the map */}
      {bottomOverlay && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-content1 via-content1/45 to-transparent" />
      )}

      {/* Top-Right Floating Controls */}
      {topRightControls && (
        <div
          className="absolute right-3 top-2.5 z-10 flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {topRightControls}
        </div>
      )}

      {/* Bottom Docked Overlay (e.g. Exit IP & Selected Proxy) */}
      {bottomOverlay && (
        <div
          className="pointer-events-auto absolute inset-x-3 bottom-2.5 z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {bottomOverlay}
        </div>
      )}
    </div>
  )
}

export default WorldMapHero
