import { readCache, removeCache, writeCache } from '../lib/cache'
import { supabase } from '../lib/supabase'
import { clearNativePlan, dataChanged, isNativeApp, nativePermission, requestNative, testNative } from '../native/bridge'

const PUSH_OFF = 'bere.pushOff'
const PUSH_ACTIVATED_AT = 'bere.pushActivatedAt'

export const isPushOff = () => readCache<boolean>(PUSH_OFF) === true

export type PushState = 'needs-install' | 'unsupported' | 'denied' | 'prompt' | 'granted'

export interface PushEnvironment {
  isIos: boolean
  isStandalone: boolean
  hasPush: boolean
  permission: NotificationPermission
}

export function detectPushState(env: PushEnvironment): PushState {
  if (env.isIos && !env.isStandalone) return 'needs-install'
  if (!env.hasPush) return 'unsupported'
  if (env.permission === 'denied') return 'denied'
  return env.permission === 'granted' ? 'granted' : 'prompt'
}

function browserEnvironment(): PushEnvironment {
  const hasNotification = typeof Notification !== 'undefined'
  return {
    // iPadOS si presenta come Mac, ma ha il touch.
    isIos: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1),
    isStandalone: window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
    hasPush: 'serviceWorker' in navigator && 'PushManager' in window && hasNotification,
    permission: hasNotification ? Notification.permission : 'default',
  }
}

export function pushSupportState(): PushState {
  // L'app per iPhone programma i promemoria da sé: niente Web Push.
  if (isNativeApp()) return nativePermission()
  return detectPushState(browserEnvironment())
}

function decodeKey(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

async function register(subscription: PushSubscription) {
  const json = subscription.toJSON()
  const { error } = await supabase.rpc('register_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
  })
  if (error) throw new Error(error.message)
}

function newSubscription(registration: ServiceWorkerRegistration): Promise<PushSubscription> {
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''),
  })
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function hasDeviceSubscription(): Promise<boolean> {
  if (isNativeApp()) return nativePermission() === 'granted' && !isPushOff()
  return (await currentSubscription()) !== null
}

/** Va chiamata da un tocco: iOS rifiuta la richiesta di permesso in ogni altro momento. */
export async function subscribePush(): Promise<void> {
  if (isNativeApp()) {
    await requestNative()
    if (nativePermission() !== 'granted') throw new Error('permesso negato')
    removeCache(PUSH_OFF)
    writeCache(PUSH_ACTIVATED_AT, Date.now())
    dataChanged()
    return
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('permesso negato')
  const registration = await navigator.serviceWorker.ready
  // Il browser può restituire un'iscrizione già scartata dal servizio push: se ne chiede una nuova.
  await (await registration.pushManager.getSubscription())?.unsubscribe()
  await register(await newSubscription(registration))
  removeCache(PUSH_OFF)
  writeCache(PUSH_ACTIVATED_AT, Date.now())
}

/** Gli invii mancati prima di questo momento non dicono nulla sull'iscrizione attuale. */
export const pushActivatedAt = () => readCache<number>(PUSH_ACTIVATED_AT) ?? 0

/** Vale per questo telefono: resta spento anche riaprendo l'app, finché non si riattiva. */
export async function turnPushOff(): Promise<void> {
  writeCache(PUSH_OFF, true)
  try {
    await unregisterPush()
  } catch (error) {
    removeCache(PUSH_OFF)
    throw error
  }
}

/** All'apertura dell'app riallinea il server: un'iscrizione può cambiare o passare a un altro utente. */
export async function syncPushSubscription(): Promise<void> {
  if (isNativeApp() || pushSupportState() !== 'granted' || isPushOff()) return
  const registration = await navigator.serviceWorker.ready
  await register((await registration.pushManager.getSubscription()) ?? (await newSubscription(registration)))
}

export async function sendTestPush(): Promise<'sent' | 'no-device' | 'failed'> {
  if (isNativeApp()) {
    return testNative().then(
      () => 'sent' as const,
      () => 'failed' as const,
    )
  }
  const { data, error } = await supabase.functions.invoke('test-push')
  const status = (data as { status?: string } | null)?.status
  if (status === 'no-device') return 'no-device'
  return !error && status === 'sent' ? 'sent' : 'failed'
}

/** All'uscita il telefono smette di ricevere i promemoria di questo profilo. */
export async function unregisterPush(): Promise<void> {
  if (isNativeApp()) return clearNativePlan()
  const subscription = await currentSubscription()
  if (!subscription) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
}
