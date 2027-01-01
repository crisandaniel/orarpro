import { useEffect, useRef, useState } from 'react'
import type { Workspace } from '../engine/types'
import { parseWorkspace, periodError } from '../engine/validate'
import { AvailabilityTable } from './AvailabilityTable'
import { NodePanel } from './NodePanel'
import { download, exampleWorkspace, load, save } from './storage'
import { Tree } from './Tree'

export function App() {
  const [ws, setWs] = useState(load)
  const [selectedId, setSelectedId] = useState('restaurant-demo')
  const [period, setPeriod] = useState({ start: ws.calendar.start, end: ws.calendar.end })
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [saved, setSaved] = useState(true)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => setSaved(save(ws)), [ws])

  const root = ws.nodes.find((n) => n.parentId === null)!
  const node = ws.nodes.find((n) => n.id === selectedId) ?? root
  const badPeriod = periodError(period.start, period.end)

  function replace(next: Workspace) {
    setWs(next)
    setPeriod({ start: next.calendar.start, end: next.calendar.end })
    setImportErrors([])
  }

  function changePeriod(patch: Partial<typeof period>) {
    const next = { ...period, ...patch }
    setPeriod(next)
    if (!periodError(next.start, next.end)) setWs({ ...ws, calendar: { ...ws.calendar, ...next } })
  }

  async function importFile(file: File) {
    const result = parseWorkspace(await file.text())
    if ('errors' in result) setImportErrors(result.errors)
    else if (window.confirm('Înlocuiești tot ce e acum în aplicație cu fișierul ales?')) replace(result.workspace)
  }

  return (
    <div className="layout">
      <aside>
        <div className="logo">
          <span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            </svg>
          </span>
          OrarPro
        </div>
        <nav aria-label="Organizații">
          <ul className="tree"><Tree ws={ws} node={root} selectedId={node.id} onSelect={setSelectedId} /></ul>
        </nav>
        <div className="file-actions">
          <button onClick={() => download(ws)}>Exportă JSON</button>
          <button onClick={() => fileInput.current?.click()}>Importă JSON</button>
          <button onClick={() => window.confirm('Ștergi tot și revii la exemplu?') && replace(exampleWorkspace())}>Revino la exemplu</button>
          <input
            ref={fileInput} type="file" accept="application/json,.json" hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importFile(file)
            }}
          />
          <small>{saved ? 'Salvat în acest browser.' : 'Browserul nu permite salvarea. Exportă JSON ca să nu pierzi datele.'}</small>
        </div>
      </aside>

      <main>
        {importErrors.length > 0 && (
          <div className="card error" role="alert">
            <strong>Fișierul nu a fost importat</strong>
            <ul>{importErrors.slice(0, 8).map((error, i) => <li key={i}>{error}</li>)}</ul>
            <button onClick={() => setImportErrors([])}>Închide</button>
          </div>
        )}
        <NodePanel ws={ws} node={node} onChange={setWs} onSelect={setSelectedId} />
        <section className="card">
          <div className="node-head">
            <h2>Disponibilitate: {node.name}</h2>
            <div className="period">
              <input aria-label="Perioada, de la" type="date" value={period.start} onChange={(e) => changePeriod({ start: e.target.value })} />
              <span>–</span>
              <input aria-label="Perioada, până la" type="date" value={period.end} onChange={(e) => changePeriod({ end: e.target.value })} />
            </div>
          </div>
          {badPeriod && <p className="field-error" role="alert">{badPeriod}</p>}
          <AvailabilityTable ws={ws} node={node} />
        </section>
      </main>
    </div>
  )
}
