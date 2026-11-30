import { describe, expect, it } from 'vitest'
import { MAX_PLANNED, planReminders, zonedTime, type PlanInput } from './plan'

// Lunedì 30 novembre 2026, 10:00 a Roma.
const NOW = new Date('2026-11-30T09:00:00Z')
const ALL = [0, 1, 2, 3, 4, 5, 6, 7]
const base: PlanInput = {
  now: NOW, tz: 'Europe/Rome', drinkMl: 200, units: 'ml', goalMl: 2000, drunkMl: 500, stopAtGoal: false,
  activeHours: null, pauses: [], reminders: [{ weekdays: ALL, minutes: 9 * 60 }, { weekdays: ALL, minutes: 11 * 60 }],
}
const local = (at: number) => new Date(at).toLocaleString('sv-SE', { timeZone: 'Europe/Rome' }).slice(0, 16)
const times = (input: Partial<PlanInput>) => planReminders({ ...base, ...input }).filter((r) => r.kind === 'drink').map((r) => local(r.at))

describe('zonedTime', () => {
  it('rispetta ora solare e ora legale', () => {
    expect(new Date(zonedTime('2026-11-30', 660, 'Europe/Rome')!).toISOString()).toBe('2026-11-30T10:00:00.000Z')
    expect(new Date(zonedTime('2026-07-01', 660, 'Europe/Rome')!).toISOString()).toBe('2026-07-01T09:00:00.000Z')
  })
  it('un orario che non esiste (cambio ora) non ha promemoria', () => {
    expect(zonedTime('2026-03-29', 150, 'Europe/Rome')).toBeNull()
  })
  it('nell’ora che si ripete vale la prima volta', () => {
    expect(new Date(zonedTime('2026-10-25', 150, 'Europe/Rome')!).toISOString()).toBe('2026-10-25T00:30:00.000Z')
  })
})

describe('planReminders', () => {
  it('parte dal prossimo orario e copre 7 giorni, senza quelli già passati', () => {
    const list = times({})
    expect(list[0]).toBe('2026-11-30 11:00')
    expect(list[1]).toBe('2026-12-01 09:00')
    expect(list).toHaveLength(13)
  })

  it('rispetta i giorni della settimana', () => {
    const one = planReminders({ ...base, reminders: [{ weekdays: [3], minutes: 600 }] }).filter((r) => r.kind === 'drink')
    expect(one).toHaveLength(1)
    expect(new Date(one[0].at).getUTCDay()).toBe(3)
  })

  it('due programmi sullo stesso orario fanno una notifica sola', () => {
    expect(times({ reminders: [...base.reminders, ...base.reminders] })).toHaveLength(13)
  })

  it('in pausa non arriva niente, dopo la pausa sì', () => {
    const list = times({ pauses: [{ start_date: '2026-11-29', end_date: '2026-12-01' }] })
    expect(list[0]).toBe('2026-12-02 09:00')
  })

  it('con «stop all’obiettivo» raggiunto oggi tace, domani riprende', () => {
    expect(times({ stopAtGoal: true, drunkMl: 2000 })[0]).toBe('2026-12-01 09:00')
    expect(times({ stopAtGoal: false, drunkMl: 2000 })[0]).toBe('2026-11-30 11:00')
  })

  it('solo quelli di oggi si cancellano raggiungendo l’obiettivo dalla notifica', () => {
    const [first, second] = planReminders({ ...base, stopAtGoal: true })
    expect([first.skipAtGoal, second.skipAtGoal]).toEqual([true, false])
    expect(planReminders(base)[0].skipAtGoal).toBe(false)
  })

  it('con la fascia attiva resta dentro gli orari e dice quanto bere adesso', () => {
    const plan = planReminders({ ...base, activeHours: { start: 600, end: 1080 } })
    expect(plan.filter((r) => r.kind === 'drink').every((r) => local(r.at).endsWith('11:00'))).toBe(true)
    expect(plan[0].body).toMatch(/^Circa .+ adesso · ti mancano 1,5 L$/)
    expect(plan[1].body).toBe('200 ml')
    expect(plan[0].skipAtGoal).toBe(true)
  })

  it('non supera il limite di iOS, e l’ultimo avviso invita a riaprire Bere', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ weekdays: ALL, minutes: 420 + i * 20 }))
    const plan = planReminders({ ...base, reminders: many })
    expect(plan).toHaveLength(MAX_PLANNED)
    expect(plan.at(-1)!.kind).toBe('reopen')
    expect(plan.map((r) => r.at)).toEqual([...plan.map((r) => r.at)].sort((a, b) => a - b))
    expect(new Set(plan.map((r) => r.id)).size).toBe(plan.length)
  })

  it('senza promemoria non programma nulla, nemmeno l’invito', () => {
    expect(planReminders({ ...base, reminders: [] })).toEqual([])
  })
})
