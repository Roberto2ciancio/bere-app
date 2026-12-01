import '@fontsource/baloo-2/latin-700.css'
import '@fontsource/baloo-2/latin-800.css'
import '@fontsource/nunito/latin-500.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-800.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { watchForUpdates } from './lib/appUpdate'
import { installErrorReporting } from './lib/errorReporting'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { MotionRoot } from './ui/motion/MotionRoot'
import { rememberStartupData } from './profile/whatsNew'
import { GLU_3D_ENABLED } from './glu3d/enabled'
import { startGlu3d } from './glu3d/capability'

// Prima del render: serve a distinguere un aggiornamento da una nuova installazione.
rememberStartupData()

// L'app di prova non ha un server: i suoi errori restano nella console.
if (import.meta.env.PROD && import.meta.env.MODE !== 'devapp') installErrorReporting()

if ('serviceWorker' in navigator) {
  watchForUpdates({ sw: navigator.serviceWorker, reload: () => location.reload(), doc: document })
}

if (import.meta.env.MODE === 'devapp') void import('./dev/mountDevBar')

// Pressione lunga col dito su link e immagini: niente menu del browser (Android lo apre anche senza selezione).
// Col mouse e nei campi da compilare il menu resta.
if (matchMedia('(pointer: coarse)').matches) {
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]'))) e.preventDefault()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <MotionRoot>
        <App />
      </MotionRoot>
    </ErrorBoundary>
  </StrictMode>,
)

// Glu in 3D: il pacchetto si scarica subito dopo il render, in parallelo con profilo e dati.
if (GLU_3D_ENABLED) startGlu3d(() => import('./glu3d/runtime'))
