import { useEffect } from 'react'
import type { Profile } from '../auth/ProfileProvider'
import { DRINKS_EVENT } from '../drinks/drinkQueue'
import { DATA_EVENT, isNativeApp, NATIVE_EVENT } from './bridge'
import { importNativeDrinks, syncNativePlan } from './sync'

const EVERY_MS = 60_000

/** Solo nell'app per iPhone: prende le bevute dalle notifiche e tiene aggiornati i promemoria sul telefono. */
export function useNativeSync(userId: string | null, profile: Profile | null) {
  useEffect(() => {
    if (!userId || !profile || profile.id !== userId || !isNativeApp()) return
    let active = true
    let running = false
    let again = false
    async function run(id: string, current: Profile) {
      // Un giro alla volta: chi arriva durante un giro ne chiede un altro alla fine.
      if (running) {
        again = true
        return
      }
      running = true
      try {
        do {
          again = false
          const imported = await importNativeDrinks(id, current.tz, current.drink_ml)
          if (imported > 0) window.dispatchEvent(new Event(DRINKS_EVENT))
          if (active) await syncNativePlan(id, current, () => active)
        } while (again && active)
      } catch {
        // Si riprova al prossimo evento o minuto.
      } finally {
        running = false
      }
    }
    const go = () => void run(userId, profile)
    go()
    const timer = setInterval(go, EVERY_MS)
    window.addEventListener(NATIVE_EVENT, go)
    window.addEventListener(DATA_EVENT, go)
    document.addEventListener('visibilitychange', go)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener(NATIVE_EVENT, go)
      window.removeEventListener(DATA_EVENT, go)
      document.removeEventListener('visibilitychange', go)
    }
  }, [userId, profile])
}
