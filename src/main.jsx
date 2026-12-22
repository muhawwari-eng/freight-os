import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fsc-workspace.css'
import { ApplicationRoot } from './ApplicationRoot.jsx'
import { PreferencesProvider } from './components/PreferencesProvider.jsx'
import './styles/appearance.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PreferencesProvider><ApplicationRoot /></PreferencesProvider>
  </StrictMode>,
)
