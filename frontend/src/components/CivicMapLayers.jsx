import { useEffect, useRef, useState } from 'react'
import { TileLayer, useMap } from 'react-leaflet'

const TILE_PROVIDERS = [
  {
    key: 'osm',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  {
    key: 'carto',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
  },
]

/**
 * Renders Leaflet street map tiles (OpenStreetMap primary, Carto Voyager fallback)
 * so the map remains populated even if one tile CDN is blocked or rate-limited.
 */
export function CivicTileLayer() {
  const [providerIndex, setProviderIndex] = useState(0)
  const errorsRef = useRef(0)
  const provider = TILE_PROVIDERS[providerIndex]

  return (
    <TileLayer
      key={provider.key}
      attribution={provider.attribution}
      url={provider.url}
      eventHandlers={{
        tileload: () => {
          errorsRef.current = 0
        },
        tileerror: () => {
          errorsRef.current += 1
          if (errorsRef.current >= 3 && providerIndex < TILE_PROVIDERS.length - 1) {
            errorsRef.current = 0
            setProviderIndex((idx) => idx + 1)
          }
        },
      }}
    />
  )
}

/**
 * Ensures Leaflet recalculates container dimensions on mount and recenters smoothly.
 */
export function MapViewportSync({ lat, lng }) {
  const map = useMap()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 120)
    return () => window.clearTimeout(timer)
  }, [map])

  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], map.getZoom(), { animate: true })
    }
  }, [lat, lng, map])

  return null
}
