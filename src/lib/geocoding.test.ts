import { afterEach, describe, expect, it, vi } from 'vitest'

const mapTilerBody = (features: unknown[]) => ({ ok: true, json: async () => ({ type: 'FeatureCollection', features }) })

async function load(key: string) {
  vi.resetModules()
  vi.stubEnv('VITE_MAPTILER_KEY', key)
  return { geo: await import('./geocoding'), provider: await import('./mapProvider') }
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('maps + address search provider (G6)', () => {
  it('with a MapTiler key: search is US-only, biased to DFW, labels drop the country', async () => {
    const { geo } = await load('test-key')
    const fetchMock = vi.fn().mockResolvedValue(mapTilerBody([
      { id: 'address.1', place_name: '1500 Marilla Street, Dallas, Texas 75202, United States', center: [-96.797, 32.776], place_type: ['address'] },
    ]))
    vi.stubGlobal('fetch', fetchMock)
    const results = await geo.searchAddresses('1500 Marilla')
    expect(results).toEqual([{ id: 'address.1', label: '1500 Marilla Street, Dallas, Texas 75202', lat: 32.776, lng: -96.797 }])
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://api.maptiler.com/geocoding/1500%20Marilla.json')
    expect(url.searchParams.get('key')).toBe('test-key')
    expect(url.searchParams.get('country')).toBe('us')
    expect(url.searchParams.get('proximity')).toBe('-97,32.8')
  })

  it('with a MapTiler key: GPS → the street address (preferred over postcode/area)', async () => {
    const { geo } = await load('test-key')
    const fetchMock = vi.fn().mockResolvedValue(mapTilerBody([
      { id: 'postal_code.1', place_name: '75202, Texas, United States', center: [0, 0], place_type: ['postal_code'] },
      { id: 'address.1', place_name: '1500 Marilla Street, Dallas, Texas 75202, United States', center: [0, 0], place_type: ['address'] },
    ]))
    vi.stubGlobal('fetch', fetchMock)
    expect((await geo.reverseGeocode(32.776, -96.797)).label).toBe('1500 Marilla Street, Dallas, Texas 75202')
    expect(fetchMock.mock.calls[0][0]).toContain('/geocoding/-96.797,32.776.json')
  })

  it('map tiles: MapTiler (sharp on iPhone, with credit) when keyed; OSM fallback only without a key', async () => {
    const keyed = (await load('test-key')).provider.tileConfig()
    expect(keyed.url).toBe('https://api.maptiler.com/maps/basic-v2-dark/256/{z}/{x}/{y}{r}.png?key=test-key')
    expect(keyed.credit).toMatch(/MapTiler.*OpenStreetMap/)
    expect(keyed.className).not.toContain('invert')
    const { provider, geo } = await load('')
    expect(provider.tileConfig().url).toContain('tile.openstreetmap.org')
    expect(provider.tileConfig().className).toContain('aid-tiles--invert')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    vi.stubGlobal('fetch', fetchMock)
    await geo.searchAddresses('main street')
    expect(fetchMock.mock.calls[0][0]).toContain('nominatim.openstreetmap.org')
  })

  it('never writes addresses to the console', async () => {
    const { geo } = await load('test-key')
    const spies = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mapTilerBody([{ id: 'a', place_name: '9 Secret Ln, Plano, Texas, United States', center: [1, 2], place_type: ['address'] }])))
    await geo.reverseGeocode(2, 1)
    await geo.searchAddresses('9 Secret')
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
