/**
 * G6: which map + address-search service the app uses.
 *
 * MapTiler (commercial licence) when VITE_MAPTILER_KEY is set — required for release builds.
 * Without a key (tests, a fresh checkout) it falls back to the public OpenStreetMap servers, which
 * are for development only. Apple Maps (MapKit JS) is planned as a later update; swapping provider
 * only touches this file and src/lib/geocoding.ts.
 *
 * The MapTiler key is a public, client-side key by design (it is in every map tile URL). Protect it
 * with "Allowed HTTP origins" in the MapTiler dashboard, not by hiding it.
 */

export const MAPTILER_KEY: string = (import.meta.env.VITE_MAPTILER_KEY || '').trim()

/** Near-black, neutral style with readable street names — matches the app's black foundation. */
export const MAPTILER_STYLE = 'basic-v2-dark'

export const usingMapTiler = (): boolean => MAPTILER_KEY.length > 0

export interface TileConfig {
  url: string
  /** Text shown in the map's corner; providers require it to be visible. */
  credit: string
  maxZoom: number
  /** Leaflet tile-layer class; the light OSM fallback is colour-inverted to look dark, MapTiler is already dark. */
  className: string
}

export function tileConfig(): TileConfig {
  if (usingMapTiler()) {
    return {
      // {r} → "@2x" on high-density (iPhone) screens, so the map is sharp.
      url: `https://api.maptiler.com/maps/${MAPTILER_STYLE}/256/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(MAPTILER_KEY)}`,
      credit: '© MapTiler © OpenStreetMap contributors',
      maxZoom: 20,
      className: 'aid-tiles',
    }
  }
  return {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    credit: '© OpenStreetMap contributors',
    maxZoom: 19,
    className: 'aid-tiles aid-tiles--invert',
  }
}
