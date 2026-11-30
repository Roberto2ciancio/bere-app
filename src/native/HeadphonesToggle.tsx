import { useState } from 'react'
import { isNativeApp, nativeHeadphones, nativePermission, setNativeHeadphones } from './bridge'

/** Apple Watch e AirPods: solo nell'app per iPhone. */
export function HeadphonesToggle() {
  const [on, setOn] = useState(nativeHeadphones)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!isNativeApp() || nativePermission() !== 'granted') return null

  async function toggle(next: boolean) {
    setBusy(true)
    setError(null)
    try {
      await setNativeHeadphones(next)
      setOn(nativeHeadphones())
      if (next && !nativeHeadphones()) setError('Non disponibile: controlla il permesso Movimento in Impostazioni, Bere.')
    } catch {
      setError('Non è stato possibile salvare la scelta. Riprova.')
    }
    setBusy(false)
  }

  return (
    <section className="section">
      <h2>Apple Watch e AirPods</h2>
      <p className="hint">Con l'iPhone bloccato i promemoria arrivano su Apple Watch, con «Bevuto» e «Tra 15 min».</p>
      <label className="row">
        Leggi i promemoria negli AirPods
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
      </label>
      <p className="hint">Con Bere aperta: senti il promemoria e annuisci due volte per segnare la bevuta. Servono AirPods con i sensori di movimento.</p>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  )
}
