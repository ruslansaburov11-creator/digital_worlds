import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import { App } from './App'

async function boot() {
  // In a plain browser (dev/QA harness) there is no Electron preload: install an in-memory stub.
  if (!window.studio) {
    const { installDevStub } = await import('./dev-stub')
    installDevStub()
  }
  createRoot(document.getElementById('root')!).render(<App />)
}
boot()
