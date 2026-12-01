import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Radio,
} from 'lucide-react'

// Configure Leaflet default marker icons cleanly for Vite bundling
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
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

  return <Marker draggable position={[position.lat, position.lng]} eventHandlers={eventHandlers} />
}

export function LiveGpsAttendance({ location, onLocationChange }) {
  const watchIdRef = useRef(null)
  const [acquiring, setAcquiring] = useState(false)
  const [watching, setWatching] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const [tileError, setTileError] = useState(false)

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    setWatching(false)
  }, [])

  useEffect(() => () => clearWatch(), [clearWatch])

  const applyGpsPosition = useCallback(
    (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6))
      const lng = Number(pos.coords.longitude.toFixed(6))
      const accuracy = Math.round(pos.coords.accuracy || 0)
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

  const handleGeoFailure = useCallback((err) => {
    setAcquiring(false)
    clearWatch()
    const denied = err?.code === 1
    setGpsError(
      denied
        ? 'Location permission denied. Click anywhere on the map or drag the pin to set your manual incident location.'
        : 'Unable to acquire a live GPS lock. Use the interactive map pin or enter coordinates manually.'
    )
  }, [clearWatch])

  const captureLiveGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is unsupported in this browser. Place a manual pin on the map below.')
      return
    }
    setAcquiring(true)
    setGpsError('')
    navigator.geolocation.getCurrentPosition(applyGpsPosition, handleGeoFailure, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    })
  }, [applyGpsPosition, handleGeoFailure])

  // Attempt one initial live GPS check on mount so attendance populates automatically when permitted
  useEffect(() => {
    if (!navigator.geolocation) return undefined
    let active = true
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (active) applyGpsPosition(pos)
      },
      (err) => {
        if (active) handleGeoFailure(err)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
    return () => {
      active = false
    }
  }, [applyGpsPosition, handleGeoFailure])

  const toggleLiveWatch = () => {
    if (watching) {
      clearWatch()
      return
    }
    if (!navigator.geolocation) {
      setGpsError('Geolocation watch is unavailable in this browser.')
      return
    }
    setGpsError('')
    setWatching(true)
    watchIdRef.current = navigator.geolocation.watchPosition(
      applyGpsPosition,
      handleGeoFailure,
      { enableHighAccuracy: true, maximumAge: 2000 }
    )
  }

  const handleManualPin = useCallback(
    (lat, lng) => {
      clearWatch()
      onLocationChange({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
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

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={captureLiveGps}
            disabled={acquiring}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-navy-800 disabled:opacity-60"
          >
            {acquiring ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="h-4 w-4" aria-hidden="true" />
            )}
            {acquiring ? 'Locking GPS...' : 'Capture Live GPS'}
          </button>

          <button
            type="button"
            aria-pressed={watching}
            onClick={toggleLiveWatch}
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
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
            {activeCoords.accuracy !== null ? `±${activeCoords.accuracy}m` : 'Manual'}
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
          <div className="h-64 w-full">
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
                  tileerror: () => setTileError(true),
                }}
              />
              <RecenterMap lat={activeCoords.lat} lng={activeCoords.lng} />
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600">
          <span>Click anywhere on the map or drag the pin to refine exact hazard spot.</span>
          <div className="flex items-center gap-2 font-mono">
            <label htmlFor="manual-lat" className="sr-only">
              Latitude
            </label>
            <input
              id="manual-lat"
              type="number"
              step="0.0001"
              min="-90"
              max="90"
              value={activeCoords.lat}
              onChange={(e) => handleManualPin(Number(e.target.value) || 0, activeCoords.lng)}
              className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-navy-900"
              aria-label="Manual latitude"
            />
            <label htmlFor="manual-lng" className="sr-only">
              Longitude
            </label>
            <input
              id="manual-lng"
              type="number"
              step="0.0001"
              min="-180"
              max="180"
              value={activeCoords.lng}
              onChange={(e) => handleManualPin(activeCoords.lat, Number(e.target.value) || 0)}
              className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-navy-900"
              aria-label="Manual longitude"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
