import { useEffect, useRef, useState } from 'react'
import { cleanUp } from '../engine/cleanUp'
import { pathTo } from '../engine/tree'
import type { Workspace } from '../engine/types'
import { parseWorkspace, periodError } from '../engine/validate'
import { AvailabilityTable } from './AvailabilityTable'
import { DemandPage } from './DemandPage'
import { overview, resolve, resolveScope, scopes, type Location } from './navigation'
import { NodeCard } from './NodeCard'
import { ResourcesPage } from './ResourcesPage'
import { SchedulePage } from './SchedulePage'
import { SlotsPage } from './SlotsPage'
import { download, exampleWorkspace, load, save } from './storage'
import { Tree } from './Tree'
import { TypePage } from './TypePage'

export function App() {
  const [ws, setWs] = useState(load)
  const change = (next: Workspace) => setWs(cleanUp(next))
  const [location, setLocation] = useState<Location>(overview('demo-restaurant'))
  const [scopeId, setScopeId] = useState('demo-restaurant')
  const [period, setPeriod] = useState({ start: ws.calendar.start, end: ws.calendar.end })
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [saved, setSaved] = useState(true)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => setSaved(save(ws)), [ws])

  const here = resolve(ws, location)
  const node = ws.nodes.find((n) => n.id === here.nodeId)!
  const { section } = here
  const scope = resolveScope(ws, scopeId, node.id)
  const openType = (typeId: string) => setLocation({ nodeId: node.id, section: { page: 'type', typeId } })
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
    else if (window.confirm('Replace everything in the app with the selected file?')) replace(result.workspace)
  }

  const periodInput = (
    <div className="period">
      <input aria-label="Period start" type="date" value={period.start} onChange={(e) => changePeriod({ start: e.target.value })} />
      <span>–</span>
      <input aria-label="Period end" type="date" value={period.end} onChange={(e) => changePeriod({ end: e.target.value })} />
      {badPeriod && <span className="field-error" role="alert">{badPeriod}</span>}
    </div>
  )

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
        <div className="scope">
          <select
            aria-label="Show only" value={scope.id}
            onChange={(e) => { setScopeId(e.target.value); setLocation(overview(e.target.value)) }}
          >
            {scopes(ws).map(({ node, depth }) => (
              <option key={node.id} value={node.id}>{depth === 0 ? 'Everything' : '\u00a0\u00a0\u00a0'.repeat(depth - 1) + node.name}</option>
            ))}
          </select>
        </div>
        <nav aria-label="Organizations">
          <ul className="tree"><Tree key={scope.id} ws={ws} node={scope} current={here} onOpen={setLocation} /></ul>
        </nav>
        <div className="file-actions">
          <button onClick={() => download(ws)} title="Save everything as a JSON file">Export</button>
          <button onClick={() => fileInput.current?.click()} title="Load a JSON file">Import</button>
          <button onClick={() => window.confirm('Delete everything and go back to the example?') && replace(exampleWorkspace())} title="Go back to the example data">Reset</button>
          <input
            ref={fileInput} type="file" accept="application/json,.json" hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importFile(file)
            }}
          />
          <small>{saved ? 'Saved in this browser.' : 'This browser does not allow saving. Export JSON to keep your data.'}</small>
        </div>
      </aside>

      <main>
        {importErrors.length > 0 && (
          <div className="card error" role="alert">
            <strong>The file was not imported</strong>
            <ul>{importErrors.slice(0, 8).map((error, i) => <li key={i}>{error}</li>)}</ul>
            <button onClick={() => setImportErrors([])}>Close</button>
          </div>
        )}
        {section.page !== 'overview' && (
          <p className="crumbs">{pathTo(ws, node.id).slice(1).map((n) => n.name).join(' / ')}{section.page === 'type' && ' / Resources'}</p>
        )}
        {section.page === 'resources' && <ResourcesPage key={node.id} ws={ws} org={node} onChange={change} onOpenType={openType} />}
        {section.page === 'slots' && <SlotsPage key={node.id} ws={ws} org={node} onChange={change} />}
        {section.page === 'demand' && <DemandPage key={node.id} ws={ws} org={node} period={periodInput} onChange={change} />}
        {section.page === 'schedule' && <SchedulePage key={node.id} ws={ws} org={node} period={periodInput} onChange={change} />}
        {section.page === 'type' && (
          <TypePage
            key={`${node.id}-${section.typeId}`} ws={ws} org={node} type={ws.resourceTypes.find((t) => t.id === section.typeId)!}
            onChange={change}
          />
        )}
        {section.page === 'overview' && <NodeCard key={node.id} ws={ws} node={node} onChange={change} onSelect={(id) => setLocation(overview(id))} />}
        {section.page === 'overview' && <section className="card">
          <div className="node-head">
            <h2>Availability: {node.name}</h2>
            {periodInput}
          </div>
          <AvailabilityTable ws={ws} node={node} />
        </section>}
      </main>
    </div>
  )
}
