import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase, type FakeSupabase } from '../test/fakeSupabase'

let fake: FakeSupabase
vi.mock('../lib/supabase', () => ({
  get supabase() {
    return fake.client
  },
}))

import type { Profile } from '../auth/ProfileProvider'
import { DRINKS_EVENT, pendingDrinks } from '../drinks/drinkQueue'
import { hasDeviceSubscription, isPushOff, pushSupportState, sendTestPush, subscribePush, syncPushSubscription, turnPushOff, unregisterPush } from '../push/subscribe'
import { saveSchedule } from '../schedules/schedulesApi'
import { clearNativePlan, isNativeApp, NATIVE_EVENT, type NativeDrink, type NativePlan } from './bridge'
import { buildNativePlan, importNativeDrinks, syncNativePlan } from './sync'
import { useNativeSync } from './useNativeSync'

const tz = 'Europe/Rome'
const profile = { id: 'u1', tz, drink_ml: 250, units: 'ml' } as Profile
type Msg = { type: string; plan?: NativePlan; ids?: string[] }
let sent: Msg[] = []
let waiting: NativeDrink[] = []
let answer: 'granted' | 'denied' = 'granted'
const win = window as unknown as Record<string, unknown>
const kinds = () => sent.map((m) => m.type)

function native(permission: 'prompt' | 'granted' | 'denied' = 'granted') {
  win.bereNative = { permission, headphones: false }
  win.webkit = {
    messageHandlers: {
      bere: {
        postMessage: async (m: Msg) => {
          sent.push(m)
          if (m.type === 'drinks') return waiting
          if (m.type === 'ack') waiting = waiting.filter((d) => !m.ids!.includes(d.id))
          if (m.type === 'request') return { permission: answer, headphones: false }
          return true
        },
      },
    },
  }
}

beforeEach(async () => {
  localStorage.clear()
  native()
  await clearNativePlan()
  delete win.bereNative
  delete win.webkit
  sent = []
  waiting = []
  answer = 'granted'
  fake = createFakeSupabase()
  fake.tables.schedules = [{ id: 's1', user_id: 'u1', name: 'A', weekdays: [1, 2, 3, 4, 5, 6, 7], enabled: true }]
  fake.tables.schedule_times = [{ id: 't1', schedule_id: 's1', minutes: 720 }]
  fake.tables.goal_changes = [{ user_id: 'u1', effective_from: '2026-01-01', goal_ml: 2000 }]
  fake.tables.goal_boosts = []
  fake.tables.drinks = []
  fake.tables.pause_periods = []
})
afterEach(() => {
  delete win.bereNative
  delete win.webkit
})

describe('fuori dall’app per iPhone', () => {
  it('non cambia niente', () => {
    expect(isNativeApp()).toBe(false)
    expect(pushSupportState()).toBe('unsupported')
  })
})

describe('permesso e interruttore', () => {
  it('attivare chiede il permesso a iOS, senza iscrizioni push', async () => {
    native('prompt')
    expect(pushSupportState()).toBe('prompt')
    await subscribePush()
    expect(pushSupportState()).toBe('granted')
    expect(await hasDeviceSubscription()).toBe(true)
    expect(fake.rpcCalls).toEqual([])
  })
  it('permesso negato: errore', async () => {
    native('prompt')
    answer = 'denied'
    await expect(subscribePush()).rejects.toThrow()
    expect(pushSupportState()).toBe('denied')
  })
  it('disattivare e uscire cancellano i promemoria dal telefono', async () => {
    native()
    await turnPushOff()
    expect(isPushOff()).toBe(true)
    await unregisterPush()
    expect(kinds()).toEqual(['clear', 'clear'])
    await syncNativePlan('u1', profile)
    expect(kinds()).not.toContain('plan')
  })
  it('la prova non passa dal server; riallineare il Web Push non fa nulla', async () => {
    native()
    expect(await sendTestPush()).toBe('sent')
    await syncPushSubscription()
    expect(kinds()).toEqual(['test'])
    expect(fake.invocations).toEqual([])
  })
})

describe('bevute dalle notifiche', () => {
  const drink = (over: Partial<NativeDrink> = {}): NativeDrink => ({ id: 'n1', userId: 'u1', at: Date.parse('2026-11-30T11:00:00Z'), ml: 500, ...over })
  it('arrivano una volta sola, con ora e quantità giuste, e poi si confermano', async () => {
    native()
    waiting = [drink(), drink({ id: 'n2', ml: null })]
    expect(await importNativeDrinks('u1', tz, 250)).toBe(2)
    expect(fake.tables.drinks).toHaveLength(2)
    expect(fake.tables.drinks[0]).toMatchObject({ client_id: 'n1', amount_ml: 500, local_date: '2026-11-30', drunk_at: '2026-11-30T11:00:00.000Z' })
    expect(fake.tables.drinks[1]).toMatchObject({ amount_ml: 250 })
    expect(waiting).toEqual([])
    expect(await importNativeDrinks('u1', tz, 250)).toBe(0)
    expect(fake.tables.drinks).toHaveLength(2)
  })
  it('senza rete restano in coda', async () => {
    native()
    fake.failures.upsert = 'offline'
    waiting = [drink()]
    await importNativeDrinks('u1', tz, 250)
    expect(pendingDrinks('u1')).toHaveLength(1)
    expect(waiting).toEqual([])
  })
  it('quelle di un altro profilo non si toccano', async () => {
    native()
    waiting = [drink({ userId: 'u2' })]
    expect(await importNativeDrinks('u1', tz, 250)).toBe(0)
    expect(fake.tables.drinks).toHaveLength(0)
    expect(waiting).toHaveLength(1)
  })
  it('se la memoria è piena non si confermano', async () => {
    native()
    waiting = [drink()]
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('piena')
    })
    await importNativeDrinks('u1', tz, 250)
    full.mockRestore()
    expect(waiting).toHaveLength(1)
  })
})

describe('piano', () => {
  const now = new Date('2026-11-30T09:00:00Z')
  it('conta le bevute salvate e gli aumenti dell’obiettivo', async () => {
    native()
    fake.tables.goal_boosts = [{ user_id: 'u1', local_date: '2026-11-30', kind: 'workout', extra_ml: 500 }]
    fake.tables.drinks = [{ user_id: 'u1', client_id: 'a', local_date: '2026-11-30', amount_ml: 400, hydration_pct: 100 }]
    const plan = await buildNativePlan('u1', profile, now)
    expect(plan).toMatchObject({ userId: 'u1', drinkMl: 250, remainingMl: 2100, date: '2026-11-30' })
    expect(plan!.amounts).toEqual([{ ml: null, title: 'Bevuto ✓' }])
    expect(plan!.reminders.filter((r) => r.kind === 'drink')).toHaveLength(7)
  })
  it('con le due quantità scelte, due pulsanti', async () => {
    native()
    const plan = await buildNativePlan('u1', { ...profile, push_amounts: true }, now)
    expect(plan!.amounts.map((a) => a.ml)).toEqual([200, 500])
  })
  it('se i dati non si leggono, resta il piano di prima', async () => {
    native()
    fake.failures.select = 'offline'
    expect(await buildNativePlan('u1', profile, now)).toBeNull()
    await syncNativePlan('u1', profile)
    expect(sent).toEqual([])
  })
  it('lo stesso piano non si rimanda; senza permesso o dopo l’uscita non si manda', async () => {
    native()
    await syncNativePlan('u1', profile, () => false)
    expect(sent).toEqual([])
    await syncNativePlan('u1', profile)
    await syncNativePlan('u1', profile)
    expect(kinds()).toEqual(['plan'])
    await clearNativePlan()
    native('prompt')
    sent = []
    await syncNativePlan('u1', profile)
    expect(sent).toEqual([])
  })
  it('spegnere e riaccendere rimanda il piano', async () => {
    native()
    await syncNativePlan('u1', profile)
    await turnPushOff()
    await subscribePush()
    sent = []
    await syncNativePlan('u1', profile)
    expect(kinds()).toEqual(['plan'])
  })
})

describe('useNativeSync', () => {
  function Sync() {
    useNativeSync('u1', profile)
    return null
  }
  it('programma all’avvio, prende le bevute quando l’app avvisa e riprogramma se cambiano i promemoria', async () => {
    native()
    const onDrinks = vi.fn()
    window.addEventListener(DRINKS_EVENT, onDrinks)
    render(<Sync />)
    await waitFor(() => expect(kinds()).toContain('plan'))
    waiting = [{ id: 'n9', userId: 'u1', at: Date.now(), ml: 300 }]
    window.dispatchEvent(new Event(NATIVE_EVENT))
    await waitFor(() => expect(onDrinks).toHaveBeenCalled())
    expect(fake.tables.drinks).toHaveLength(1)
    sent = []
    await saveSchedule('u1', { id: 's1', name: 'A', weekdays: [1, 2, 3, 4, 5, 6, 7], enabled: true, minutes: [720, 900] })
    await waitFor(() => expect(kinds()).toContain('plan'))
    window.removeEventListener(DRINKS_EVENT, onDrinks)
  })
  it('nel browser non fa nulla', async () => {
    render(<Sync />)
    await new Promise((r) => setTimeout(r, 30))
    expect(sent).toEqual([])
  })
})
