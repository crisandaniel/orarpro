// Runs the solver off the main thread, so the page stays responsive.
import loadHighs from 'highs'
import wasmUrl from 'highs/runtime?url'

const TIME_LIMIT_SECONDS = 15

self.onmessage = async ({ data: lp }: MessageEvent<string>) => {
  try {
    const highs = await loadHighs({ locateFile: () => wasmUrl })
    const result = highs.solve(lp, { time_limit: TIME_LIMIT_SECONDS })
    const values = Object.fromEntries(Object.entries(result.Columns).map(([name, column]) => [name, 'Primal' in column ? column.Primal : NaN]))
    self.postMessage({ values, optimal: result.Status === 'Optimal' })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
