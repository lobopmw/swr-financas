import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { registerServiceWorker } from '../pwa/pwa'
import { InstallPage } from './InstallPage'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InstallPage />
  </StrictMode>,
)
