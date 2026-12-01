import L from 'leaflet'

export const CIVIC_PIN_ICON = L.divIcon({
  className: 'civic-map-pin',
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" fill="none">
    <path d="M16 2C8.82 2 3 7.82 3 15c0 9.75 13 23 13 23s13-13.25 13-23c0-7.18-5.82-13-13-13Z" fill="#0F172A" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="16" cy="15" r="5" fill="#FFFFFF"/>
  </svg>`,
  iconSize: [32, 40],
  iconAnchor: [16, 38],
})
