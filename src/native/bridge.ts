import type { PlannedReminder } from './plan'

/**
 * Il ponte con l'app per iPhone (cartella ios/). Esiste solo lì: nel browser, nella PWA e su Android
 * `isNativeApp()` è falso e niente di tutto questo si attiva.
 */
export type NativePermission = 'prompt' | 'granted' | 'denied'

/** Una bevuta segnata dalla notifica (telefono, Watch o AirPods) mentre l'app web non c'era. */
export interface NativeDrink {
  id: string
  userId: string
  at: number
  /** null: la quantità del profilo. */
  ml: number | null
}

export interface NativePlan {
  userId: string
  drinkMl: number
  /** Quanto manca oggi: raggiunto dalla notifica, gli altri promemoria di oggi si cancellano. */
  remainingMl: number
  /** Il giorno a cui si riferisce remainingMl. */
  date: string
  amounts: { ml: number | null; title: string }[]
  reminders: PlannedReminder[]
}

interface NativeState {
  permission: NativePermission
  headphones: boolean
}

type Message =
  | { type: 'request' | 'clear' | 'test' | 'drinks' }
  | { type: 'plan'; plan: NativePlan }
  | { type: 'ack'; ids: string[] }
  | { type: 'headphones'; on: boolean }

interface NativeWindow {
  webkit?: { messageHandlers?: { bere?: { postMessage(message: Message): Promise<unknown> } } }
  /** Scritto dall'app prima della pagina e aggiornato quando torna in primo piano. */
  bereNative?: NativeState
}

const win = () => window as unknown as NativeWindow
const handler = () => win().webkit?.messageHandlers?.bere

/** L'app manda questo evento quando ci sono bevute da prendere o il permesso è cambiato. */
export const NATIVE_EVENT = 'bere:native'
/** Bevute, programmi o pause cambiati: i promemoria sul telefono vanno ricalcolati. */
export const DATA_EVENT = 'bere:data'

export const isNativeApp = () => typeof window !== 'undefined' && !!handler() && !!win().bereNative
export const nativePermission = (): NativePermission => win().bereNative?.permission ?? 'prompt'
export const nativeHeadphones = () => win().bereNative?.headphones ?? false

async function send(message: Message): Promise<unknown> {
  const target = handler()
  if (!target) throw new Error('non è l’app per iPhone')
  return target.postMessage(message)
}

async function sendForState(message: Message) {
  win().bereNative = (await send(message)) as NativeState
}

export const requestNative = () => sendForState({ type: 'request' })
export const setNativeHeadphones = (on: boolean) => sendForState({ type: 'headphones', on })
export const testNative = () => send({ type: 'test' })
export const nativeDrinks = async () => (await send({ type: 'drinks' })) as NativeDrink[]
export const ackNativeDrinks = (ids: string[]) => send({ type: 'ack', ids })

let lastPlan: string | null = null

/** Manda il piano solo se è cambiato. */
export async function sendNativePlan(plan: NativePlan) {
  const key = JSON.stringify(plan)
  if (key === lastPlan) return
  await send({ type: 'plan', plan })
  lastPlan = key
}

export async function clearNativePlan() {
  lastPlan = null
  await send({ type: 'clear' })
}

export function dataChanged() {
  if (isNativeApp()) window.dispatchEvent(new Event(DATA_EVENT))
}
