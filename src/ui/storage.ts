import type { Workspace } from '../engine/types'
import { parseWorkspace } from '../engine/validate'
import example from '../example.json'

const KEY = 'orarpro.workspace.v2'

export const exampleWorkspace = () => structuredClone(example) as unknown as Workspace

/** What was saved in the browser, or the example if there is nothing valid. */
export function load(): Workspace {
  try {
    const saved = localStorage.getItem(KEY)
    const result = saved ? parseWorkspace(saved) : null
    if (result && 'workspace' in result) return result.workspace
  } catch {
    // The browser blocks storage.
  }
  return exampleWorkspace()
}

/** Returns false if the browser does not allow saving. */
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

// crypto.randomUUID only exists on https/localhost; over plain http (homelab) it is missing.
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
