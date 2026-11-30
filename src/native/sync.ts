import type { Profile } from '../auth/ProfileProvider'
import { DEFAULT_ACTIVE_END, DEFAULT_ACTIVE_START } from '../domain/activeHours'
import { DEFAULT_DRINK_ML } from '../domain/goals'
import { effectiveMl, formatAmount } from '../domain/hydration'
import { localParts } from '../domain/time'
import { enqueueDrink, flushQueue, pendingDrinks } from '../drinks/drinkQueue'
import { sendDrink } from '../drinks/useDrinks'
import { boostsByDay, goalWithBoosts, type GoalBoost } from '../goal/boosts'
import { supabase } from '../lib/supabase'
import { isPushOff } from '../push/subscribe'
import { listSchedules, toReminders } from '../schedules/schedulesApi'
import { ackNativeDrinks, nativeDrinks, nativePermission, sendNativePlan, type NativePlan } from './bridge'
import { planReminders } from './plan'

const AMOUNTS_ML = [200, 500]

/** Porta nell'app le bevute segnate dalle notifiche. Si confermano solo quando sono al sicuro in coda. */
export async function importNativeDrinks(userId: string, tz: string, drinkMl: number): Promise<number> {
  const mine = (await nativeDrinks()).filter((d) => d.userId === userId)
  if (mine.length === 0) return 0
  for (const d of mine) {
    if (pendingDrinks(userId).some((p) => p.client_id === d.id)) continue
    enqueueDrink({ userId, amountMl: d.ml ?? drinkMl, tz, now: new Date(d.at), clientId: d.id })
  }
  const safe = new Set(pendingDrinks(userId).map((p) => p.client_id))
  await ackNativeDrinks(mine.map((d) => d.id).filter((id) => safe.has(id)))
  await flushQueue(userId, sendDrink)
  return mine.length
}

/** Il piano da dare al telefono; null se i dati non si leggono (resta quello di prima). */
export async function buildNativePlan(userId: string, profile: Profile, now = new Date()): Promise<NativePlan | null> {
  const { date } = localParts(now, profile.tz)
  const [schedules, goals, boosts, drinks, pauses] = await Promise.all([
    listSchedules(userId).catch(() => null),
    supabase.from('goal_changes').select('effective_from, goal_ml').eq('user_id', userId),
    supabase.from('goal_boosts').select('local_date, kind, extra_ml, note').eq('user_id', userId),
    supabase.from('drinks').select('client_id, amount_ml, hydration_pct').eq('user_id', userId).eq('local_date', date),
    supabase.from('pause_periods').select('id, start_date, end_date').eq('user_id', userId),
  ])
  if (!schedules || goals.error || boosts.error || drinks.error || pauses.error) return null

  const changes = ((goals.data ?? []) as { effective_from: string; goal_ml: number }[]).map((g) => ({ effectiveFrom: g.effective_from, goalMl: g.goal_ml }))
  const goalMl = goalWithBoosts(changes, date, boostsByDay((boosts.data ?? []) as GoalBoost[]))
  const saved = (drinks.data ?? []) as { client_id: string; amount_ml: number; hydration_pct?: number }[]
  const known = new Set(saved.map((d) => d.client_id))
  const queued = pendingDrinks(userId).filter((d) => d.local_date === date && !known.has(d.client_id))
  const drunkMl = [...saved, ...queued].reduce((sum, d) => sum + effectiveMl(d.amount_ml, d.hydration_pct ?? 100), 0)
  const drinkMl = profile.drink_ml ?? DEFAULT_DRINK_ML

  return {
    userId,
    drinkMl,
    remainingMl: Math.max(0, goalMl - drunkMl),
    date,
    amounts: profile.push_amounts
      ? AMOUNTS_ML.map((ml) => ({ ml, title: `Bevuto ${formatAmount(ml, profile.units)}` }))
      : [{ ml: null, title: 'Bevuto ✓' }],
    reminders: planReminders({
      now,
      tz: profile.tz,
      reminders: toReminders(schedules),
      drinkMl,
      units: profile.units,
      goalMl,
      drunkMl,
      stopAtGoal: profile.stop_at_goal ?? false,
      activeHours: profile.active_split
        ? { start: profile.active_start_min ?? DEFAULT_ACTIVE_START, end: profile.active_end_min ?? DEFAULT_ACTIVE_END }
        : null,
      pauses: (pauses.data ?? []) as { start_date: string; end_date: string }[],
    }),
  }
}

/** Riallinea i promemoria del telefono. `wanted` si ricontrolla dopo le letture: intanto si può uscire dal profilo. */
export async function syncNativePlan(userId: string, profile: Profile, wanted = () => true): Promise<void> {
  if (nativePermission() !== 'granted' || isPushOff()) return
  const plan = await buildNativePlan(userId, profile)
  if (!plan || isPushOff() || !wanted()) return
  await sendNativePlan(plan)
}
