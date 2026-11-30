import { activePace, amountForNow, inActiveHours, type ActiveHours } from '../domain/activeHours'
import { formatAmount, formatVolume, type Units } from '../domain/hydration'
import type { Reminder } from '../domain/reminders'
import { addDays, localParts, weekdayOf } from '../domain/time'

/** iOS tiene al massimo 64 notifiche in attesa: qualche posto resta per «Tra 15 min» e la prova. */
export const MAX_PLANNED = 56
const DAYS = 7
const MINUTE_MS = 60_000

export interface PlanInput {
  now: Date
  tz: string
  reminders: Reminder[]
  drinkMl: number
  units?: Units
  goalMl: number
  drunkMl: number
  stopAtGoal: boolean
  activeHours: ActiveHours | null
  pauses: { start_date: string; end_date: string }[]
}

export interface PlannedReminder {
  id: string
  at: number
  title: string
  body: string
  kind: 'drink' | 'reopen'
  /** Si cancella se l'obiettivo di oggi si raggiunge dalla notifica. */
  skipAtGoal: boolean
}

/** L'istante di un'ora locale; null se non esiste (cambio ora). Se l'ora si ripete vale la prima volta. */
export function zonedTime(date: string, minutes: number, tz: string): number | null {
  const utc = Date.parse(`${date}T00:00:00Z`) + minutes * MINUTE_MS
  // Gli scarti da UTC prima e dopo un eventuale cambio ora.
  const candidates = [-1, 1].map((side) => {
    const probe = utc + side * 24 * 60 * MINUTE_MS
    const local = localParts(new Date(probe), tz)
    return utc - (Date.parse(`${local.date}T00:00:00Z`) + local.minutes * MINUTE_MS - probe)
  })
  const matching = candidates.filter((at) => {
    const local = localParts(new Date(at), tz)
    return local.date === date && local.minutes === minutes
  })
  return matching.length > 0 ? Math.min(...matching) : null
}

/** I prossimi promemoria da programmare sul telefono, con le stesse regole del server (send-reminders). */
export function planReminders(input: PlanInput): PlannedReminder[] {
  const { now, tz, reminders, drinkMl, units, goalMl, drunkMl, activeHours, pauses } = input
  const today = localParts(now, tz).date
  const stops = input.stopAtGoal || activeHours !== null
  const plan: PlannedReminder[] = []

  for (let offset = 0; offset < DAYS; offset++) {
    const date = addDays(today, offset)
    if (pauses.some((p) => p.start_date <= date && date <= p.end_date)) continue
    if (offset === 0 && stops && drunkMl >= goalMl) continue
    const weekday = weekdayOf(date)
    const minutes = [...new Set(reminders.filter((r) => r.weekdays.includes(weekday)).map((r) => r.minutes))]
      .filter((m) => !activeHours || inActiveHours(m, activeHours))
      .sort((a, b) => a - b)
    minutes.forEach((m, index) => {
      const at = zonedTime(date, m, tz)
      if (at === null || at <= now.getTime()) return
      let body = formatAmount(drinkMl, units)
      // Quanto si sarà bevuto nei giorni dopo non si sa: lì resta la quantità normale.
      if (activeHours && offset === 0) {
        const pace = activePace({ goalMl, drunkMl, nowMinutes: m, hours: activeHours })
        if (pace.phase === 'active') {
          const amount = amountForNow(pace, m, minutes[index + 1] ?? null, activeHours)
          body = `Circa ${formatVolume(amount, units)} adesso · ti mancano ${formatVolume(pace.remainingMl, units)}`
        }
      }
      plan.push({ id: `${date}-${m}`, at, title: 'È ora di bere', body, kind: 'drink', skipAtGoal: stops && offset === 0 })
    })
  }
  if (plan.length === 0) return plan
  const kept = plan.sort((a, b) => a.at - b.at).slice(0, MAX_PLANNED - 1)
  return [
    ...kept,
    {
      id: 'reopen',
      at: kept[kept.length - 1].at + 5 * MINUTE_MS,
      title: 'Apri Bere',
      body: 'Aprila un attimo per continuare a ricevere i promemoria.',
      kind: 'reopen',
      skipAtGoal: false,
    },
  ]
}
