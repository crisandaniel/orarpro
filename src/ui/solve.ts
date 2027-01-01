import type { Solve } from '../engine/generate'

/** Solves in a worker that lives for one run. The solver itself is only downloaded on first use. */
export const solve: Solve = (lp) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(new Error(data.error))
      else resolve(data)
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || 'The solver could not be loaded'))
    }
    worker.postMessage(lp)
  })
