import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/public-sans'
import '@fontsource-variable/source-serif-4'
import App from './App'
import './index.css'

const app = (
  <StrictMode>
    <BrowserRouter><App /></BrowserRouter>
  </StrictMode>
)
const root = document.getElementById('root')
// pages are prerendered at build time (scripts/prerender.mjs): take over that markup instead of redrawing it
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)
