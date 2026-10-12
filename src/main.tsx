import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { isAppSurface } from './lib/surface'

// Two separate bundles: the marketing site (3D, dark space CSS) and the Life Dashboard app (original Habit Flow CSS).
// Only one of them is ever loaded for a given address, so their styles never meet.
const root = createRoot(document.getElementById('root')!)
if (isAppSurface()) {
  import('./app/AppRoot').then(({ AppRoot }) => root.render(<StrictMode><AppRoot /></StrictMode>))
} else {
  Promise.all([import('./index.css'), import('./App.tsx')]).then(([, { default: App }]) => root.render(<StrictMode><App /></StrictMode>))
}
