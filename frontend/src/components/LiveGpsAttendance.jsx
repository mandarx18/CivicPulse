import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Radio,
} from 'lucide-react'

const CIVIC_PIN_ICON = L.divIcon({
  className: 'civic-map-pin',
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" fill="none">
    <path d="M16 2C8.82 2 3 7.82 3 15c0 9.75 13 23 13 23s13-13.25 13-23c0-7.18-5.82-13-13-13Z" fill="#0F172A" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="16" cy="15" r="5" fill="#FFFFFF"/>
  </svg>`,
  iconSize: [32, 40],
  iconAnchor: [16, 38],
})

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 }

function RecenterMap({ lat, lng }) {
  const map = useMap()
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true })
  }, [lat, lng, map])
  return null
}

function InteractivePin({ position, onManualSelect }) {
  useMapEvents({
    click(e) {
      onManualSelect(e.latlng.lat, e.latlng.lng)
    },
  })

  const eventHandlers = useMemo(
    () => ({
      dragend(e) {
        const marker = e.target
        const latlng = marker.getLatLng()
        onManualSelect(latlng.lat, latlng.lng)
      },
    }),
    [onManualSelect]
  )

  return (
    <Marker
      draggable
      icon={CIVIC_PIN_ICON}
      position={[position.lat, position.lng]}
      eventHandlers={eventHandlers}
    />
  )
}

function getGeoErrorMessage(err) {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'Live GPS requires HTTPS or localhost. Open the app via localhost/HTTPS or place a manual pin on the map.'
  }
  if (err?.code === 1) {
    return 'Location permission denied. Allow location access in your browser, or click the map / drag the pin to set your location manually.'
  }
  if (err?.code === 2) {
    return 'Location unavailable from OS/network services. Enable Location Services or place a manual pin on the map.'
  }
  if (err?.code === 3) {
    return 'GPS request timed out. Retry Capture Live GPS or place a manual pin on the map.'
  }
  return 'Unable to acquire a live GPS lock. Use the interactive map pin or enter coordinates manually.'
}

export function LiveGpsAttendance({ location, onLocationChange }) {
  const watchIdRef = useRef(null)
  const tileErrorsRef = useRef(0)
  const mountedRef = useRef(true)

  const canUseGeo =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.geolocation) &&
    (typeof window === 'undefined' || window.isSecureContext !== false)

  const [acquiring, setAcquiring] = useState(canUseGeo)
  const [watching, setWatching] = useState(false)
  const [gpsError, setGpsError] = useState(() => {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return 'Live GPS requires HTTPS or localhost. Open via localhost/HTTPS or place a manual pin on the map.'
    }
    if (typeof navigator !== 'undefined' && !navigator.geolocation) {
      return 'Geolocation is unsupported in this browser. Place a manual pin on the map below.'
    }
    return ''
  })
  const [tileError, setTileError] = useState(false)

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    setWatching(false)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearWatch()
    }
  }, [clearWatch])

  const applyGpsPosition = useCallback(
    (pos) => {
      if (!mountedRef.current) return
      const lat = Number(pos.coords.latitude.toFixed(6))
      const lng = Number(pos.coords.longitude.toFixed(6))
      const accuracy = Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : null
      setGpsError('')
      setAcquiring(false)
      onLocationChange({
        lat,
        lng,
        accuracy,
        source: 'gps',
        capturedAt: new Date().toLocaleTimeString(),
      })
    },
    [onLocationChange]
  )

  const requestGpsWithFallback = useCallback(
    (isActiveCheck) => {
      if (!canUseGeo) {
        if (isActiveCheck()) {
          setAcquiring(false)
          setGpsError(getGeoErrorMessage(null))
        }
        return
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (isActiveCheck()) applyGpsPosition(pos)
        },
        (err) => {
          if (!isActiveCheck()) return
          // Retry once with standard (network/Wi-Fi) accuracy when high-accuracy times out or is unavailable on desktops
          if (err?.code === 2 || err?.code === 3) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                if (isActiveCheck()) applyGpsPosition(pos)
              },
              (fallbackErr) => {
                if (!isActiveCheck()) return
                setAcquiring(false)
                setGpsError(getGeoErrorMessage(fallbackErr))
              },
              { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
            )
            return
          }
          setAcquiring(false)
          setGpsError(getGeoErrorMessage(err))
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      )
    },
    [applyGpsPosition, canUseGeo]
  )

  const captureLiveGps = useCallback(() => {
    setAcquiring(true)
    setGpsError('')
    requestGpsWithFallback(() => mountedRef.current)
  }, [requestGpsWithFallback])

  // Attempt one initial live GPS check on mount so attendance populates automatically when permitted
  useEffect(() => {
    if (!canUseGeo) return undefined
    let active = true
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (active) applyGpsPosition(pos)
      },
      (err) => {
        if (!active) return
        if (err?.code === 2 || err?.code === 3) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (active) applyGpsPosition(pos)
            },
            (fallbackErr) => {
              if (!active) return
              setAcquiring(false)
              setGpsError(getGeoErrorMessage(fallbackErr))
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
          )
          return
        }
        setAcquiring(false)
        setGpsError(getGeoErrorMessage(err))
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    )
    return () => {
      active = false
    }
  }, [applyGpsPosition, canUseGeo])

  const toggleLiveWatch = () => {
    if (watching) {
      clearWatch()
      return
    }
    if (!canUseGeo) {
      setGpsError(getGeoErrorMessage(null))
      return
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }
    setGpsError('')
    setAcquiring(true)
    setWatching(true)

    const onWatchError = (err, wasHighAccuracy) => {
      if (!mountedRef.current) return
      if (wasHighAccuracy && (err?.code === 2 || err?.code === 3)) {
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current)
        }
        watchIdRef.current = navigator.geolocation.watchPosition(
          applyGpsPosition,
          (fallbackErr) => onWatchError(fallbackErr, false),
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 30000 }
        )
        return
      }
      setAcquiring(false)
      setGpsError(getGeoErrorMessage(err))
      if (err?.code === 1) {
        clearWatch()
      }
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      applyGpsPosition,
      (err) => onWatchError(err, true),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    )
  }

  const handleManualPin = useCallback(
    (lat, lng) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      const clampedLat = Math.min(90, Math.max(-90, lat))
      const clampedLng = Math.min(180, Math.max(-180, lng))
      clearWatch()
      setAcquiring(false)
      setGpsError('')
      onLocationChange({
        lat: Number(clampedLat.toFixed(6)),
        lng: Number(clampedLng.toFixed(6)),
        accuracy: null,
        source: 'manual',
        capturedAt: new Date().toLocaleTimeString(),
      })
    },
    [clearWatch, onLocationChange]
  )

  const activeCoords = location || {
    ...DEFAULT_CENTER,
    accuracy: null,
    source: 'unset',
    capturedAt: null,
  }

  const isUncertain =
    activeCoords.source === 'manual' ||
    (activeCoords.accuracy !== null && activeCoords.accuracy > 50)

  const precisionLabel =
    activeCoords.source === 'unset'
      ? acquiring
        ? 'Locating...'
        : 'Pending'
      : activeCoords.accuracy !== null
        ? `±${activeCoords.accuracy}m`
        : 'Manual pin'

  return (
    <section
      aria-labelledby="gps-attendance-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Step 2 · Live GPS Attendance
          </span>
          <h2 id="gps-attendance-heading" className="mt-2 font-display text-lg font-bold text-navy-900">
            Geo-Tag Location &amp; Live Attendance Check-In
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Captures live GPS coordinates and accuracy radius for 50m duplicate matching, with manual
            map pin fallback.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button
            type="button"
            onClick={captureLiveGps}
            disabled={acquiring}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-navy-800 disabled:opacity-60 sm:px-3.5"
          >
            {acquiring ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{acquiring ? 'Locking...' : 'Capture GPS'}</span>
          </button>

          <button
            type="button"
            aria-pressed={watching}
            onClick={toggleLiveWatch}
            className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors sm:px-3.5 ${
              watching
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${watching ? 'animate-pulse bg-emerald-600' : 'bg-slate-400'}`}
              aria-hidden="true"
            />
            {watching ? 'Live Watch On' : 'Live Watch'}
          </button>
        </div>
      </div>

      {/* Live Attendance Readout */}
      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Attendance Mode
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-navy-900">
            {activeCoords.source === 'gps' ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Live GPS Locked
              </>
            ) : activeCoords.source === 'manual' ? (
              <>
                <MapPin className="h-4 w-4 text-amber-600" aria-hidden="true" />
                Manual Map Pin
              </>
            ) : acquiring ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-civic-blue" aria-hidden="true" />
                Acquiring GPS...
              </>
            ) : (
              <>
                <MapPin className="h-4 w-4 text-slate-500" aria-hidden="true" />
                Awaiting Pin / GPS
              </>
            )}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Coordinates (Lat, Lng)
          </p>
          <p className="mt-1 font-mono text-xs font-semibold text-navy-900">
            {location ? `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}` : 'Not locked yet'}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Precision &amp; Timestamp
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-700">
            {precisionLabel}
            {activeCoords.capturedAt ? ` · ${activeCoords.capturedAt}` : ''}
          </p>
        </div>
      </div>

      {location && isUncertain && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong>Uncertain Location Flagged:</strong>{' '}
            {activeCoords.source === 'manual'
              ? 'Manual map pin selected. Ward officer can verify spot coordinates.'
              : `GPS accuracy (±${activeCoords.accuracy}m) exceeds 50m threshold. Drag pin to exact hazard if needed.`}
          </span>
        </div>
      )}

      {gpsError && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{gpsError}</span>
        </div>
      )}

      {/* Interactive Leaflet Map with Fallback */}
      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
        {!tileError ? (
          <div className="h-56 w-full sm:h-64">
            <MapContainer
              center={[activeCoords.lat, activeCoords.lng]}
              zoom={16}
              className="h-full w-full"
              scrollWheelZoom={false}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                eventHandlers={{
                  tileload: () => {
                    tileErrorsRef.current = 0
                  },
                  tileerror: () => {
                    tileErrorsRef.current += 1
                    if (tileErrorsRef.current >= 4) {
                      setTileError(true)
                    }
                  },
                }}
              />
              <RecenterMap lat={activeCoords.lat} lng={activeCoords.lng} />
              {activeCoords.source === 'gps' && activeCoords.accuracy > 0 && (
                <Circle
                  center={[activeCoords.lat, activeCoords.lng]}
                  radius={Math.min(activeCoords.accuracy, 500)}
                  pathOptions={{
                    color: '#0369A1',
                    fillColor: '#0369A1',
                    fillOpacity: 0.12,
                    weight: 1.5,
                  }}
                />
              )}
              <InteractivePin position={activeCoords} onManualSelect={handleManualPin} />
            </MapContainer>
          </div>
        ) : (
          <div className="bg-slate-100 p-4 text-xs text-slate-700">
            <p className="font-bold text-navy-900">Map tiles unavailable — coordinate fallback active</p>
            <p className="mt-1">
              Use <strong>Capture Live GPS</strong> above or adjust coordinates directly below.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>Tap map or drag the pin to refine exact hazard spot.</span>
          <div className="flex items-center gap-2 font-mono">
            <label htmlFor="manual-lat" className="sr-only">
              Latitude
            </label>
            <input
              id="manual-lat"
              type="number"
              step="any"
              min="-90"
              max="90"
              value={activeCoords.lat}
              onChange={(e) => {
                if (e.target.value === '') return
                handleManualPin(Number(e.target.value), activeCoords.lng)
              }}
              className="min-h-[38px] min-w-0 flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-navy-900 sm:w-28 sm:flex-none sm:text-[11px]"
              aria-label="Manual latitude"
            />
            <label htmlFor="manual-lng" className="sr-only">
              Longitude
            </label>
            <input
              id="manual-lng"
              type="number"
              step="any"
              min="-180"
              max="180"
              value={activeCoords.lng}
              onChange={(e) => {
                if (e.target.value === '') return
                handleManualPin(activeCoords.lat, Number(e.target.value))
              }}
              className="min-h-[38px] min-w-0 flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-navy-900 sm:w-28 sm:flex-none sm:text-[11px]"
              aria-label="Manual longitude"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
