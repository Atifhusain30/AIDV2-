import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import RequestSheet from './RequestSheet'
import { useAppStore } from '../../store/useAppStore'
import { apiService } from '../../services/api'
import * as bookingService from '../../services/bookingService'
import { searchAddressSuggestions } from '../../services/locationService'
import { usePaymentStore } from '../../store/usePaymentStore'

vi.mock('../../services/api', () => ({ apiService: { listServices: vi.fn(), quoteBooking: vi.fn(), getServiceArea: vi.fn() } }))
vi.mock('../../services/bookingService', () => ({ requestAndStartBooking: vi.fn() }))
vi.mock('../../services/locationService', () => ({
  searchAddressSuggestions: vi.fn(),
  default: { getCurrentLocationSelection: vi.fn(), reverseGeocodeLabel: vi.fn() },
}))
// The map (Leaflet) isn't exercised in jsdom; the location step's text and buttons are.
vi.mock('../ui/MapPinPicker', () => ({ default: () => null }))

const CATALOG = [
  { id: 'battery_jump', name: "Won't start", description: 'Battery jump-start', basePrice: 69, estimatedTime: 30, available: true, requiresDropoff: false },
  { id: 'flat_tire', name: 'Flat tire', description: 'Tire change', basePrice: 79, estimatedTime: 35, available: true, requiresDropoff: false },
  { id: 'towing', name: 'Towing', description: 'Includes the first 5 miles', basePrice: 95, estimatedTime: 60, available: true, requiresDropoff: true,
    pricing: { hookup: 95, includedMiles: 5, perMile: 4.5, maxMiles: 100 } },
  { id: 'detailing', name: 'Detailing', description: 'Detailing', basePrice: 150, estimatedTime: 120, available: false, requiresDropoff: false },
]
const HERE = { lat: 33.01, lng: -97.02 }

function open(selectedService: string | null, extra: Record<string, unknown> = {}) {
  useAppStore.setState({
    activeModal: 'services',
    modalStep: 1,
    currentScreen: 'home',
    serviceFormData: { selectedService: selectedService as never, problemDescription: '', vehicleType: null, dropoff: null },
    userLocationLabel: '500 Elm St, Denton, TX',
    userCoords: HERE,
    pendingReturnModal: null,
    vehicles: [{ id: 'veh-1', make: 'Honda', model: 'Civic', year: 2020, color: 'Blue', plate: 'ABC123' }] as never,
    activeVehicleId: 'veh-1',
    activeBooking: null,
    ...extra,
  })
  render(<RequestSheet />)
  return screen.getByRole('dialog')
}

/** Step 1 → 2: confirm the (already known) location. */
async function confirmLocation(sheet: HTMLElement) {
  fireEvent.click(await within(sheet).findByRole('button', { name: /^confirm location/i }))
  return within(sheet).findByRole('heading', { name: 'Tell us more' })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(apiService.listServices).mockResolvedValue({ success: true, data: CATALOG as never })
  vi.mocked(bookingService.requestAndStartBooking).mockResolvedValue({ id: 'booking-1' } as never)
  vi.mocked(apiService.quoteBooking).mockResolvedValue({ success: true, data: { serviceType: 'towing', price: 162.5, distanceMiles: 20 } as never })
  vi.mocked(apiService.getServiceArea).mockResolvedValue({ success: true, data: DFW })
})
const DFW = { name: 'Dallas–Fort Worth', center: { lat: 32.7767, lng: -96.797 }, radiusMiles: 40, hours: '24/7' }
const AUSTIN = { lat: 30.2672, lng: -97.7431 }

describe('A8: Dallas–Fort Worth service area', () => {
  it('outside the area: says so on the location step and the location cannot be confirmed', async () => {
    const sheet = open('battery_jump', { userLocationLabel: 'Congress Ave, Austin, TX', userCoords: AUSTIN })
    expect(await within(sheet).findByText(/AID isn't available here yet\. We currently serve the Dallas–Fort Worth area\./)).toBeTruthy()
    expect((within(sheet).getByRole('button', { name: /^confirm location/i }) as HTMLButtonElement).disabled).toBe(true)
    expect(bookingService.requestAndStartBooking).not.toHaveBeenCalled()
  })

  it('outside the area on the details step (e.g. location changed elsewhere): Find a driver stays off', async () => {
    const sheet = open('battery_jump', { modalStep: 2, userLocationLabel: 'Congress Ave, Austin, TX', userCoords: AUSTIN })
    expect(await within(sheet).findByText(/AID isn't available here yet/)).toBeTruthy()
    expect((within(sheet).getByRole('button', { name: /find a driver/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('inside the area (Denton, ~30 mi out): no warning, request goes through', async () => {
    const sheet = open('battery_jump')
    await confirmLocation(sheet)
    expect(within(sheet).queryByText(/isn't available here yet/)).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: /find a driver · \$69/i }))
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalled())
  })

  it('if the area cannot be loaded the app does not guess (the server still decides)', async () => {
    vi.mocked(apiService.getServiceArea).mockResolvedValue({ success: false, error: 'offline' })
    const sheet = open('battery_jump', { userLocationLabel: 'Congress Ave, Austin, TX', userCoords: AUSTIN })
    await confirmLocation(sheet)
    expect(within(sheet).queryByText(/isn't available here yet/)).toBeNull()
  })
})
afterEach(() => { cleanup(); usePaymentStore.getState().reset() })

const VISA = { id: 'pm_visa', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2030 }
const MASTERCARD = { id: 'pm_mc', brand: 'mastercard', last4: '4444', expMonth: 1, expYear: 2031 }

describe('C2: paying for a request', () => {
  it('holds the price on the saved card, sending a fresh request id', async () => {
    usePaymentStore.setState({ enabled: true, status: 'ready', cards: [VISA], selectedId: 'pm_visa' })
    const sheet = open('battery_jump')
    await confirmLocation(sheet)
    expect(within(sheet).getByText('Visa •••• 4242')).toBeTruthy()
    expect(within(sheet).getByText(/held on your card now, charged when the job is done/i)).toBeTruthy()
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$69/i }))
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({
      paymentMethodId: 'pm_visa', requestId: expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/),
    })))
  })

  it('without a saved card, asks for one instead of requesting', async () => {
    usePaymentStore.setState({ enabled: true, status: 'ready', cards: [], selectedId: null })
    const sheet = open('battery_jump')
    await confirmLocation(sheet)
    const request = within(sheet).getByRole('button', { name: /add a card to request/i }) as HTMLButtonElement
    expect(request.disabled).toBe(true)
    expect(within(sheet).getByRole('button', { name: /^add a card.*needed to request help/i })).toBeTruthy()
  })

  it('lets the customer pay with a different saved card', async () => {
    usePaymentStore.setState({ enabled: true, status: 'ready', cards: [VISA, MASTERCARD], selectedId: 'pm_visa' })
    const sheet = open('battery_jump')
    await confirmLocation(sheet)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Change' }))
    fireEvent.click(await screen.findByRole('radio', { name: /mastercard •••• 4444/i }))
    expect(within(sheet).getByText('Mastercard •••• 4444')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: /find a driver/i }))
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: 'pm_mc' })))
  })

  it('when card payments are off, no card is asked for or sent', async () => {
    const sheet = open('battery_jump')
    await confirmLocation(sheet)
    expect(within(sheet).queryByText(/pay with/i)).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: /find a driver · \$69/i }))
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: undefined })))
  })
})

describe('request flow (Location → Details → Driver → Complete)', () => {
  it('confirms the location, then requests the service there for the server price', async () => {
    const sheet = open('battery_jump')
    expect(within(sheet).getByRole('heading', { level: 2, name: "Won't start" })).toBeTruthy()
    expect(await within(sheet).findByRole('heading', { name: 'Confirm your location' })).toBeTruthy()
    expect(within(sheet).getByText('500 Elm St, Denton, TX', { selector: '.request-confirm__text' })).toBeTruthy()
    await confirmLocation(sheet)
    expect(useAppStore.getState().userLocationLabel).toBe('500 Elm St, Denton, TX')
    expect(within(sheet).getByText(/2020 Honda Civic/)).toBeTruthy()
    fireEvent.change(within(sheet).getByLabelText(/note for the driver/i), { target: { value: 'Parked behind the gas station' } })
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$69/i }))

    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({
      service: expect.objectContaining({ id: 'battery_jump', basePrice: 69 }),
      locationLabel: '500 Elm St, Denton, TX',
      locationCoords: HERE,
      notes: 'Parked behind the gas station',
      dropoffLocation: undefined,
    })))
    await waitFor(() => expect(useAppStore.getState().currentScreen).toBe('chat'))
    expect(useAppStore.getState().activeModal).toBeNull()
  })

  it('shows the stepper: Location current first, then Location done and Details current', async () => {
    const sheet = open('flat_tire')
    const steps = within(sheet).getByRole('list', { name: 'Request steps' })
    expect(steps.querySelector('[aria-current="step"]')?.textContent).toMatch(/Location/)
    await confirmLocation(sheet)
    expect(steps.querySelector('[aria-current="step"]')?.textContent).toMatch(/Details/)
    expect(steps.querySelector('li.is-done')?.textContent).toMatch(/Location/)
  })

  it('needs a real location: Confirm stays off, and Search address opens the location search and comes back', async () => {
    const sheet = open('flat_tire', { userLocationLabel: '', userCoords: null })
    const confirm = await within(sheet).findByRole('button', { name: /^confirm location/i }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(within(sheet).getByRole('button', { name: /search address/i }))
    expect(useAppStore.getState().activeModal).toBe('locationConfirm')
    expect(useAppStore.getState().pendingReturnModal).toBe('services')
    expect(bookingService.requestAndStartBooking).not.toHaveBeenCalled()
  })

  it('Edit opens the location search and returns to the location step', async () => {
    const sheet = open('flat_tire')
    fireEvent.click(await within(sheet).findByRole('button', { name: /edit location/i }))
    expect(useAppStore.getState().activeModal).toBe('locationConfirm')
    expect(useAppStore.getState().pendingReturnModal).toBe('services')
    expect(useAppStore.getState().pendingReturnModalStep).toBe(1)
  })

  it('lets the customer pick a service, showing only services offered now', async () => {
    const sheet = open(null)
    const picker = await within(sheet).findByRole('list', { name: /services/i })
    expect(within(picker).queryByText('Detailing')).toBeNull()
    fireEvent.click(within(picker).getByRole('button', { name: /flat tire/i }))
    await confirmLocation(sheet)
    expect(await within(sheet).findByRole('button', { name: /find a driver · \$79/i })).toBeTruthy()
  })

  it('flat tire asks "Spare tire available?" and folds the answer into the note, clearly labelled', async () => {
    const sheet = open('flat_tire')
    await confirmLocation(sheet)
    fireEvent.click(within(within(sheet).getByRole('radiogroup', { name: 'Spare tire available?' })).getByRole('radio', { name: 'Yes' }))
    fireEvent.change(within(sheet).getByLabelText(/note for the driver/i), { target: { value: 'Hazards on' } })
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$79/i }))
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({
      notes: 'Spare tire available: Yes\nHazards on',
    })))
  })

  it('says the price honestly: an estimate from the server, nothing about charging (payments are not live)', async () => {
    const sheet = open('flat_tire')
    await confirmLocation(sheet)
    const footer = (await within(sheet).findByRole('button', { name: /find a driver · \$79/i })).closest('.ui-sheet__footer') as HTMLElement
    expect(footer.textContent).toMatch(/\$79 estimated price/)
    expect(footer.textContent).toMatch(/Free to cancel until your driver arrives/)
    expect(footer.textContent).not.toMatch(/charg/i)
  })

  it('requires a real drop-off address for towing and shows the exact distance price', async () => {
    vi.mocked(searchAddressSuggestions).mockResolvedValue([{ id: 's1', label: "Joe's Garage, 12 Oak St", lat: 33.05, lng: -97.1 }])
    const sheet = open('towing')
    await confirmLocation(sheet)
    const waiting = await within(sheet).findByRole('button', { name: /find a driver · from \$95/i }) as HTMLButtonElement
    expect(waiting.disabled).toBe(true)
    expect(within(sheet).getByText(/\$95 includes the first 5 miles, then \$4\.50 per mile/i)).toBeTruthy()

    fireEvent.change(within(sheet).getByLabelText(/tow to/i), { target: { value: 'Joe' } })
    fireEvent.click(await within(sheet).findByRole('option', { name: /joe's garage/i }, { timeout: 2000 }))
    const request = await within(sheet).findByRole('button', { name: /find a driver · \$162\.50/i }) as HTMLButtonElement
    expect(apiService.quoteBooking).toHaveBeenCalledWith({
      serviceType: 'towing',
      location: { address: '500 Elm St, Denton, TX', ...HERE },
      dropoffLocation: { address: "Joe's Garage, 12 Oak St", lat: 33.05, lng: -97.1 },
    })
    expect(within(sheet).getByText(/20 mi tow/i)).toBeTruthy()
    expect(request.disabled).toBe(false)
    fireEvent.click(request)
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({
      dropoffLocation: { address: "Joe's Garage, 12 Oak St", lat: 33.05, lng: -97.1 },
    })))
  })

  it('blocks a tow the server cannot price, with the reason', async () => {
    vi.mocked(apiService.quoteBooking).mockResolvedValueOnce({ success: false, error: "Tows longer than 100 miles aren't available in the app yet" })
    const sheet = open('towing', { modalStep: 2, serviceFormData: { selectedService: 'towing', problemDescription: '', vehicleType: null, dropoff: { address: 'Houston', lat: 29.76, lng: -95.37 } } })
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/longer than 100 miles/)
    expect((within(sheet).getByRole('button', { name: /find a driver · from \$95/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('prefills the tow destination when requesting again', async () => {
    const sheet = open('towing', { modalStep: 2, serviceFormData: { selectedService: 'towing', problemDescription: '', vehicleType: null, dropoff: { address: 'Home, 9 Pine Rd', lat: 33.2, lng: -97.3 } } })
    expect(await within(sheet).findByText('Home, 9 Pine Rd')).toBeTruthy()
    expect((await within(sheet).findByRole('button', { name: /find a driver · \$162\.50/i }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows server errors inline instead of an alert', async () => {
    vi.mocked(bookingService.requestAndStartBooking).mockRejectedValueOnce(new Error('A valid service location is required'))
    const sheet = open('battery_jump', { modalStep: 2 })
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$69/i }))
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/valid service location/)
    expect(useAppStore.getState().activeModal).toBe('services')
  })

  it('E4: with a request already in progress, opening the flow goes to that request', async () => {
    useAppStore.setState({
      activeRequestRedirect: false, activeModal: 'services', currentScreen: 'home',
      serviceFormData: { selectedService: 'battery_jump', problemDescription: '', vehicleType: null, dropoff: null },
      activeBooking: { id: 'booking-live', status: 'searching' } as never,
    })
    render(<RequestSheet />)
    await waitFor(() => expect(useAppStore.getState().currentScreen).toBe('chat'))
    expect(useAppStore.getState().activeModal).toBeNull()
    expect(useAppStore.getState().activeRequestRedirect).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bookingService.requestAndStartBooking).not.toHaveBeenCalled()
  })

  it('E4: when the server says one is already active, the customer is taken to it, not shown an error', async () => {
    useAppStore.setState({ activeRequestRedirect: false })
    vi.mocked(bookingService.requestAndStartBooking).mockResolvedValueOnce({ booking: { id: 'booking-other-device' }, alreadyActive: true } as never)
    const sheet = open('battery_jump', { activeBooking: null, modalStep: 2 })
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$69/i }))
    await waitFor(() => expect(useAppStore.getState().currentScreen).toBe('chat'))
    expect(useAppStore.getState().activeRequestRedirect).toBe(true)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('F1: one dialog; the primary button is pinned in its footer; sentence-case labels', async () => {
    const sheet = open('flat_tire', { modalStep: 2 })
    expect(sheet.className).toContain('request-flow')
    const request = await within(sheet).findByRole('button', { name: /find a driver · \$79/i })
    expect(request.closest('.ui-sheet__footer')).toBeTruthy()
    expect(within(sheet).getByText('Your vehicle')).toBeTruthy()
    expect(within(sheet).queryByText('YOUR VEHICLE')).toBeNull()
  })

  it('F1: with more than one saved vehicle, the vehicle is picked right in Details', async () => {
    const sheet = open('flat_tire', {
      modalStep: 2,
      vehicles: [
        { id: 'veh-1', make: 'Honda', model: 'Civic', year: 2020, color: 'Blue', plate: 'ABC123' },
        { id: 'veh-2', make: 'Toyota', model: 'Camry', year: 2018, color: 'Grey', plate: 'XYZ789' },
      ] as never,
    })
    const group = await within(sheet).findByRole('radiogroup', { name: 'Your vehicle' })
    expect((within(group).getByRole('radio', { name: /2020 Honda Civic/ }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(within(group).getByRole('radio', { name: /2018 Toyota Camry/ }))
    expect(useAppStore.getState().activeVehicleId).toBe('veh-2')
  })

  it('F1: from Home it takes three taps — the problem, Confirm location, Find a driver — with location and vehicle already filled in', async () => {
    const { default: HomeScreen } = await import('../../screens/HomeScreen')
    useAppStore.setState({
      activeModal: null, currentScreen: 'home', activeBooking: null, bookingHistory: [],
      serviceFormData: { selectedService: null, problemDescription: '', vehicleType: null, dropoff: null },
      userLocationLabel: '500 Elm St, Denton, TX', userCoords: HERE,
      vehicles: [{ id: 'veh-1', make: 'Honda', model: 'Civic', year: 2020, color: 'Blue', plate: 'ABC123' }] as never, activeVehicleId: 'veh-1',
    })
    render(<HomeScreen />)
    fireEvent.click(screen.getByRole('button', { name: /flat tire/i })) // tap 1
    const sheet = await screen.findByRole('dialog', { name: 'Flat tire' })
    fireEvent.click(await within(sheet).findByRole('button', { name: /^confirm location/i })) // tap 2
    fireEvent.click(await within(sheet).findByRole('button', { name: /find a driver · \$79/i })) // tap 3
    await waitFor(() => expect(bookingService.requestAndStartBooking).toHaveBeenCalledWith(expect.objectContaining({
      service: expect.objectContaining({ id: 'flat_tire' }), locationLabel: '500 Elm St, Denton, TX',
    })))
  })

  it('F5: shows a loading placeholder (no prices) while the catalog loads', async () => {
    let resolve: (value: unknown) => void = () => undefined
    vi.mocked(apiService.listServices).mockImplementationOnce(() => new Promise((done) => { resolve = done }) as never)
    const sheet = open(null)
    expect(within(sheet).getByRole('status', { name: /loading services/i })).toBeTruthy()
    expect(within(sheet).queryByText(/\$/)).toBeNull()
    resolve({ success: true, data: CATALOG })
    expect(await within(sheet).findByRole('list', { name: /services/i })).toBeTruthy()
  })

  it('does not allow requesting without real prices', async () => {
    vi.mocked(apiService.listServices).mockResolvedValueOnce({ success: false, error: 'Unable to reach AID.' })
    const sheet = open('battery_jump', { modalStep: 2 })
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/unable to reach aid/i)
    expect(within(sheet).queryByRole('button', { name: /find a driver/i })).toBeNull()
    vi.mocked(apiService.listServices).mockResolvedValueOnce({ success: true, data: CATALOG as never })
    fireEvent.click(within(sheet).getByRole('button', { name: /try again/i }))
    expect(await within(sheet).findByRole('button', { name: /find a driver · \$69/i })).toBeTruthy()
  })
})
