/* Main entry point for the application - renders the root React component */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './main.css'

const favicon =
  document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? document.createElement('link')
favicon.rel = 'icon'
favicon.href = '/favicon.svg'
if (!favicon.parentNode) document.head.appendChild(favicon)
document.title = 'Solar Atacado da Construção'

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
