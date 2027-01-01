import type { Workspace } from '../engine/types'
import { parseWorkspace } from '../engine/validate'
import example from '../example.json'

const KEY = 'orarpro.workspace'

export const exampleWorkspace = () => structuredClone(example) as unknown as Workspace

/** Ce era salvat în browser, sau exemplul dacă nu e nimic valid. */
export function load(): Workspace {
  try {
    const saved = localStorage.getItem(KEY)
    const result = saved ? parseWorkspace(saved) : null
    if (result && 'workspace' in result) return result.workspace
  } catch {
    // Browserul blochează stocarea.
  }
  return exampleWorkspace()
}

/** Întoarce false dacă browserul nu permite salvarea. */
export function save(ws: Workspace): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(ws))
    return true
  } catch {
    return false
  }
}

export function download(ws: Workspace) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'orarpro.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// crypto.randomUUID există doar pe https/localhost; pe homelab, prin http, lipsește.
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
