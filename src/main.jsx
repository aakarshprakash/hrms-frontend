import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter' // self-hosted: no Google Fonts request, cached by the PWA
import './index.css'
import App from './App.jsx'
import StepUpModal from '@/components/security/StepUpModal'
import IdleWatcher from '@/components/security/IdleWatcher'
import { watchForUpdates } from '@/lib/appUpdate'

// Earlier builds cached /api/ responses (payslips, PII); remove that cache on every start.
if (typeof caches !== 'undefined') caches.delete('api-cache').catch(() => {})

watchForUpdates()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <StepUpModal />
    <IdleWatcher />
  </StrictMode>,
)
