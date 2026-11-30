import { localParts } from '../domain/time'
import { createOfflineQueue } from '../lib/offlineQueue'

export interface QueuedDrink {
  client_id: string
  user_id: string
  amount_ml: number
  drunk_at: string
  local_date: string
  drink_type: string
  hydration_pct: number
}

const queue = createOfflineQueue<QueuedDrink>('bere.drinkQueue')

export const pendingDrinks = queue.pending
export const removeQueued = queue.remove
export const flushQueue = queue.flush

/** Bevute arrivate da fuori (notifiche dell'app per iPhone): la Home le rilegge. */
export const DRINKS_EVENT = 'bere:drinks'

export function enqueueDrink(input: { userId: string; amountMl: number; tz: string; now?: Date; drinkType?: string; hydrationPct?: number; clientId?: string }): QueuedDrink {
  const now = input.now ?? new Date()
  const drink: QueuedDrink = {
    client_id: input.clientId ?? crypto.randomUUID(),
    user_id: input.userId,
    amount_ml: input.amountMl,
    drunk_at: now.toISOString(),
    local_date: localParts(now, input.tz).date,
    drink_type: input.drinkType ?? 'water',
    hydration_pct: input.hydrationPct ?? 100,
  }
  queue.add(drink)
  return drink
}
