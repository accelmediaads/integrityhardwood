import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { router } from './App'
import { CloudSyncProvider } from './features/sync/CloudSyncProvider'
import { setupSpellcheck } from './native/spellcheck'
import { setupPwa } from './pwa'
import './index.css'

setupPwa()
setupSpellcheck()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CloudSyncProvider>
      <RouterProvider router={router} />
    </CloudSyncProvider>
  </StrictMode>,
)
