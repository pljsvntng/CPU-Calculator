import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { AlgorithmId, CalculatorDraft } from '../types'
import type { CalculatorController } from '../hooks/useCalculator'
import { algorithms } from '../data/algorithms'
import { lectureInputExamples } from '../data/lectureExamples'
import { applyConfiguration, createCalculatorDraft, draftFromRequest, prepareConfiguration, type FormErrors } from '../utils/calculator'
import { PageIntro } from '../components/ui'
import { ProcessEditor } from '../components/ProcessEditor'
import { SchedulingSettings } from '../components/SchedulingSettings'
import { compareAlgorithms, comparisonMetrics, comparisonWinners, formatComparisonValue, prepareComparisonProcesses, type ComparisonEntry, type ComparisonMetric } from '../utils/comparisonEngine'
import { comparisonCsv } from '../utils/csvExport'
import { downloadBlob } from '../utils/ganttExport'
import { SchedulingGanttChart } from '../components/gantt/SchedulingGanttChart'
import { ComparisonProcessResults, PerProcessComparison } from '../components/comparison/ComparisonProcessResults'
import { ComparisonAnalysis } from '../components/comparison/ComparisonAnalysis'
import { generatePracticeProblem } from '../utils/practiceGenerator'
const PerformanceCharts = lazy(() => import('../components/comparison/PerformanceCharts'))
const allAlgorithms = algorithms.map(a => a.id)
const initialPolicies = () => Object.fromEntries(algorithms.map(a => [a.id, { ...createCalculatorDraft(), algorithm: a.id }])) as Record<AlgorithmId, CalculatorDraft>

function usesPriority(json: string, queue?: string): boolean {
  try {
    const config = JSON.parse(json)
    if (config?.algorithm === 'NPP' || config?.algorithm === 'PP') return true
    const levels = config?.algorithm === 'MLQ' ? config.queues : config?.algorithm === 'MLFQ' ? config.levels : []
    return Array.isArray(levels) && levels.some(q => (queue === undefined || config.algorithm !== 'MLQ' || q.level === Number(queue)) && ['NPP', 'PP'].includes(q.policy?.algorithm))
  } catch { return false }
}

export function AlgorithmComparison({ calculator }: { calculator: CalculatorController }) {
  const [draft, setDraft] = useState<CalculatorDraft>(() => ({ ...createCalculatorDraft(), algorithm: 'MLQ' }))
  const [policies, setPolicies] = useState(initialPolicies)
  const [overrides, setOverrides] = useState<Partial<Record<AlgorithmId, string>>>({})
  const [selected, setSelected] = useState<AlgorithmId[]>(allAlgorithms)
  const [mode, setMode] = useState<'all' | 'specific'>('all')
  const [settingsFor, setSettingsFor] = useState<AlgorithmId | null>('RR')
  const [entries, setEntries] = useState<ComparisonEntry[]>([])
  const [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({}), [error, setError] = useState('')
  const [goal, setGoal] = useState<ComparisonMetric>('averageWaitingTime')
  const [sort, setSort] = useState<ComparisonMetric>('averageWaitingTime'), [reverse, setReverse] = useState(false)
  const [chartMetric, setChartMetric] = useState<ComparisonMetric | 'all'>('averageWaitingTime')
  const [processId, setProcessId] = useState('P1'), [page, setPage] = useState('24'), [copy, setCopy] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const preparedPolicies = useMemo(() => Object.fromEntries(allAlgorithms.map(id => [id, prepareConfiguration(policies[id])])) as Record<AlgorithmId, ReturnType<typeof prepareConfiguration>>, [policies])
  const configurations = allAlgorithms.map(algorithm => ({ algorithm, json: overrides[algorithm] ?? (preparedPolicies[algorithm].config ? JSON.stringify(preparedPolicies[algorithm].config, null, 2) : '') }))
  const selectedConfigurations = configurations.filter(c => selected.includes(c.algorithm))
  const showPriority = selectedConfigurations.some(c => usesPriority(c.json))
  const showQueues = selected.some(id => id === 'MLQ' || id === 'MLFQ')
  const results = useMemo(() => entries.flatMap(entry => entry.result ? [entry.result] : []), [entries])
  const winners = comparisonWinners(results, goal)
  const invalidate = () => { active.current?.abort(); setBusy(false); setDirty(true); setCopy(''); setError(''); setErrors({}) }
  const change = (value: CalculatorDraft) => { invalidate(); setDraft(value) }
  const select = (ids: AlgorithmId[]) => { invalidate(); setSelected(ids) }
  const run = async () => {
    active.current?.abort()
    const input = prepareComparisonProcesses(draft, row => selectedConfigurations.some(c => usesPriority(c.json, row.queue)), showQueues)
    const issues = { ...input.errors }
    for (const id of selected) if (overrides[id] === undefined && !preparedPolicies[id].config) issues[`configuration.${id}`] = `${id}: ${Object.values(preparedPolicies[id].errors).join(' ')}`
    setErrors(issues); setError(''); setCopy('')
    if (Object.keys(issues).length || !input.processes) { setDirty(true); setError('Correct the highlighted inputs and settings before running the comparison.'); return }
    const controller = new AbortController(); active.current = controller
    setBusy(true); setDirty(entries.length > 0)
    try {
      const next = await compareAlgorithms(input.processes, selectedConfigurations, controller.signal)
      if (!controller.signal.aborted) { setEntries(next); setDirty(false); setProcessId(next.find(e => e.result)?.result?.processes[0]?.id ?? 'P1') }
    } catch (caught) { if (!controller.signal.aborted) { setError(caught instanceof Error ? caught.message : 'Comparison failed.'); setDirty(true) } }
    finally { if (active.current === controller) { setBusy(false); active.current = null } }
  }
  const restoreForm = (id: AlgorithmId) => { invalidate(); setOverrides(previous => { const next = { ...previous }; delete next[id]; return next }) }
  const safeExport = (fn: () => void | Promise<void>) => { void Promise.resolve().then(fn).catch(caught => setError(String(caught))) }
  const currentProcess = results[0]?.processes.some(p => p.id === processId) ? processId : results[0]?.processes[0]?.id ?? ''
  const jumpTo = (id: AlgorithmId) => document.getElementById(`comparison-result-${id}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })

  return <div className="comparison-workspace">
    <PageIntro eyebrow="STRATEGY DECK / CONTROLLED EXPERIMENT" title="MISSION PERFORMANCE COMPARISON" description="Enter one workload, run the selected CPU policies, and compare every calculated result." />
    <div className="comparison-run-bar" aria-label="Comparison quick actions"><a href="#comparison-inputs">Processes</a><a href="#comparison-settings">Settings</a>{results.length > 0 && <a href="#comparison-report">Results</a>}<button type="button" className="button primary" disabled={busy || selected.length < 2} onClick={() => void run()}>{busy ? 'RUNNING COMPARISON…' : selected.length === allAlgorithms.length ? 'RUN ALL ALGORITHMS' : 'RUN COMPARISON'}</button><span>{selected.length} / {allAlgorithms.length} selected</span></div>
    <section className="panel training-panel"><h2>Shared comparison dataset</h2><p>Every selected algorithm receives its own copy of the same original IDs, arrival times and burst times. Priority values stay shared. Queue assignments apply to MLQ and to the initial MLFQ queue; choose levels configured in both when comparing both.</p>
      <div className="training-actions">
        <button className="button secondary" onClick={() => { change({ ...structuredClone(calculator.draft), algorithm: 'MLQ' }); setPolicies(previous => ({ ...previous, [calculator.draft.algorithm]: structuredClone(calculator.draft) })); setOverrides(previous => { const next = { ...previous }; delete next[calculator.draft.algorithm]; return next }) }}>Use Current Calculator Dataset</button>
        <button className="button secondary" onClick={() => change({ ...draftFromRequest(generatePracticeProblem({ algorithm: 'PP', difficulty: 'medium', seed: crypto.randomUUID() })), algorithm: 'MLQ' })}>Generate Random Dataset</button>
        <button className="button secondary" onClick={() => change({ ...createCalculatorDraft(), algorithm: 'MLQ' })}>Reset Dataset</button>
      </div>
      <label htmlFor="comparison-lecture">Lecture example</label><select id="comparison-lecture" value={page} onChange={event => setPage(event.target.value)}>{lectureInputExamples.map(example => <option key={example.page} value={example.page}>{example.label}</option>)}</select>
      <button className="button secondary" onClick={() => { const example = lectureInputExamples.find(e => String(e.page) === page)!; change({ ...draftFromRequest(example), algorithm: 'MLQ' }); setPolicies(previous => ({ ...previous, [example.config.algorithm]: applyConfiguration(previous[example.config.algorithm], example.config) })); setOverrides(previous => { const next = { ...previous }; delete next[example.config.algorithm]; return next }) }}>Load Lecture Example</button>
      <p>Examples load editable inputs, never precomputed answers. Whole-number CPU times are required.</p>
    </section>
    <section className="panel training-panel"><h2>Algorithms to compare</h2>
      <div className="training-actions"><button className="button secondary" aria-pressed={mode === 'all'} onClick={() => { setMode('all'); select(allAlgorithms) }}>Compare All Algorithms</button><button className="button secondary" aria-pressed={mode === 'specific'} onClick={() => setMode('specific')}>Select Specific Algorithms</button><button className="button secondary small" onClick={() => select(allAlgorithms)}>Select all</button><button className="button secondary small" onClick={() => { setMode('specific'); select([]) }}>Deselect all</button></div>
      {mode === 'specific' && <div className="comparison-policy-picker">{algorithms.map(algorithm => <label key={algorithm.id} className="training-checkbox"><input type="checkbox" checked={selected.includes(algorithm.id)} onChange={event => select(event.target.checked ? allAlgorithms.filter(id => id === algorithm.id || selected.includes(id)) : selected.filter(id => id !== algorithm.id))} />Include {algorithm.id}<span>{algorithm.name}</span></label>)}</div>}
      <p>Select at least two. Changing algorithms preserves the shared process values and each policy's settings.</p>
    </section>
    <div id="comparison-inputs"><ProcessEditor metadataMode showPriority={showPriority} showQueues={showQueues} draft={draft} errors={errors} onChange={change} /></div>
    <section id="comparison-settings" className="panel training-panel"><h2>Algorithm-specific settings</h2><p>Settings start with the calculator's explicit defaults. Open a policy to edit its existing controls. Only one settings form is open at a time.</p>
      <div className="comparison-configs">{algorithms.filter(a => selected.includes(a.id)).map(algorithm => <details key={algorithm.id} open={settingsFor === algorithm.id}>
        <summary onClick={event => { event.preventDefault(); setSettingsFor(current => current === algorithm.id ? null : algorithm.id) }}>{algorithm.id} · {algorithm.name}</summary>
        {settingsFor === algorithm.id && <>
          <fieldset className="comparison-settings-fieldset" disabled={overrides[algorithm.id] !== undefined}><SchedulingSettings draft={{ ...policies[algorithm.id], processes: draft.processes }} errors={preparedPolicies[algorithm.id].errors} onChange={value => { invalidate(); setPolicies(previous => ({ ...previous, [algorithm.id]: value })) }} /></fieldset>
          <details><summary>Advanced JSON configuration for {algorithm.id}</summary><label>Configuration for {algorithm.id}<textarea rows={8} value={configurations.find(c => c.algorithm === algorithm.id)!.json} onChange={event => { invalidate(); setOverrides(previous => ({ ...previous, [algorithm.id]: event.target.value })) }} /></label></details>
          {overrides[algorithm.id] !== undefined && <p className="training-notice">Advanced JSON overrides this policy's form settings. <button className="button secondary small" onClick={() => restoreForm(algorithm.id)}>Use {algorithm.id} form settings</button></p>}
          <button className="button secondary small" onClick={() => { const example = lectureInputExamples.find(e => e.config.algorithm === algorithm.id)!; invalidate(); setPolicies(previous => ({ ...previous, [algorithm.id]: applyConfiguration(previous[algorithm.id], example.config) })); setOverrides(previous => { const next = { ...previous }; delete next[algorithm.id]; return next }) }}>Use {algorithm.id} lecture configuration</button>
        </>}
      </details>)}</div>
      {Object.entries(errors).filter(([key]) => key.startsWith('configuration.')).map(([key, value]) => <p className="error-note" key={key}>{value}</p>)}
      {error && <p role="alert" className="error-note">{error}</p>}
      <p role="status" aria-label="Comparison status">{busy ? 'Running independent calculations on one shared workload.' : dirty && entries.length ? 'Previous comparison is outdated. Run again to update all results.' : entries.length ? `${results.length} of ${entries.length} selected algorithms calculated successfully.` : 'Ready to compare the selected algorithms.'}</p>
    </section>
    {dirty && entries.length > 0 && <p role="status" className="training-notice">Inputs or policies changed. Previous comparison is outdated; exports and playback are disabled until comparison completes again.</p>}
    {entries.map(entry => entry.error && <p role="alert" className="training-notice error-note" key={entry.algorithm}>{entry.algorithm}: {entry.error}</p>)}
    {results.length > 0 && <div className={dirty ? 'comparison-stale' : ''}>
      <section id="comparison-report" className="panel training-panel"><h2>SCHEDULING PERFORMANCE REPORT</h2>
        <p>AT means Arrival Time. Average TT is Average Turnaround Time (ATT / average TAT), not arrival time. CPU utilization = busy time / elapsed time × 100; throughput = completed processes / elapsed time. The observation begins at 0 and includes idle time; context-switch overhead is excluded.</p>
        <label htmlFor="comparison-goal">Optimization goal</label><select id="comparison-goal" value={goal} onChange={event => setGoal(event.target.value as ComparisonMetric)}>{comparisonMetrics.map(([metric, label, , maximize]) => <option key={metric} value={metric}>{maximize ? 'Maximize' : 'Minimize'} {label}</option>)}</select>
        <p>Best for this objective: {winners.join(', ')}. {winners.length === results.length && results.length > 1 ? 'All successful algorithms tie; there is no unique winner.' : 'Different objectives can favor different algorithms.'}</p>
        <div className="training-table-scroll" tabIndex={0}><table className="training-table"><caption>Successful results from one shared dataset{dirty ? ' — outdated' : ''}</caption><thead><tr><th scope="col">Algorithm</th>{comparisonMetrics.map(([metric, label, unit, maximize]) => <th scope="col" aria-sort={sort === metric ? reverse ? 'descending' : 'ascending' : 'none'} key={metric}><button title={`${unit}; ${maximize ? 'higher' : 'lower'} is better`} onClick={() => { setSort(metric); setReverse(sort === metric ? !reverse : false) }}>{label} {sort === metric ? reverse ? '↓' : '↑' : ''}<small>{maximize ? 'Higher' : 'Lower'} is better</small></button></th>)}<th scope="col">Busy</th><th scope="col">Idle</th></tr></thead><tbody>{[...results].sort((a, b) => (reverse ? -1 : 1) * (a.metrics[sort] - b.metrics[sort])).map(result => <tr key={result.algorithm} className={winners.includes(result.algorithm) ? 'comparison-winner' : ''}>
          <th scope="row"><button disabled={dirty} onClick={() => jumpTo(result.algorithm)}>{result.algorithm}{winners.includes(result.algorithm) ? ' · goal best' : ''}</button></th>{comparisonMetrics.map(([metric]) => <td key={metric} title={`Unrounded value: ${result.metrics[metric]}`}>{formatComparisonValue(result.metrics[metric])}</td>)}<td>{result.metrics.totalBusyTime}</td><td>{result.metrics.totalIdleTime}</td>
        </tr>)}</tbody></table></div>
        <div className="training-actions"><button className="button secondary" disabled={dirty} onClick={() => { const text = comparisonCsv(results); setCopy(text); void navigator.clipboard?.writeText(text).catch(() => setError('Clipboard unavailable. Copy from the text field below.')) }}>Copy results</button><button className="button secondary" disabled={dirty} onClick={() => safeExport(() => downloadBlob(new Blob([comparisonCsv(results)], { type: 'text/csv' }), 'cpu-comparison.csv'))}>Export comparison CSV</button><button className="button secondary" disabled={dirty} onClick={() => safeExport(async () => { const { downloadReport } = await import('../utils/reportExport'); downloadReport(results) })}>DOWNLOAD COMPARISON REPORT (PDF)</button></div>
        {copy && <textarea aria-label="Copyable comparison results" readOnly value={copy} rows={5} />}
      </section>
      <section className="panel training-panel"><h2>Visual metric comparison</h2><label htmlFor="comparison-chart-metric">Metric to visualize</label><select id="comparison-chart-metric" value={chartMetric} onChange={event => setChartMetric(event.target.value as ComparisonMetric | 'all')}><option value="all">All metrics</option>{comparisonMetrics.map(([metric, label]) => <option key={metric} value={metric}>{label}</option>)}</select></section>
      <Suspense fallback={<p role="status">Loading performance charts…</p>}><PerformanceCharts results={results} metric={chartMetric} /></Suspense>
      <ComparisonAnalysis results={results} />
      <PerProcessComparison results={results} selectedId={currentProcess} onSelect={setProcessId} />
      <section className="panel training-panel"><h2>EXECUTION TIMELINE COMPARISON</h2><p>Each chart below uses its actual calculated execution slices and a proportional CPU scale. Every interval and repeated process block stays intact. MLFQ includes its combined CPU timeline and synchronized queue charts.</p><div className="training-actions">{results.map(result => <button className="button secondary small" key={result.algorithm} disabled={dirty} onClick={() => jumpTo(result.algorithm)}>Inspect {result.algorithm} timeline</button>)}</div></section>
      {results.map(result => <article className="comparison-algorithm-result panel training-panel" id={`comparison-result-${result.algorithm}`} key={result.algorithm} aria-label={`${result.algorithm} calculated results`}>
        <h2>{result.algorithm} — {algorithms.find(a => a.id === result.algorithm)?.name}</h2>
        {dirty && <p className="training-notice">Previous calculation — outdated.</p>}
        <dl className="comparison-result-metrics">{comparisonMetrics.map(([metric, label, unit]) => <div key={metric}><dt>{label}</dt><dd title={`Unrounded value: ${result.metrics[metric]}`}>{formatComparisonValue(result.metrics[metric])} <small>{unit}</small></dd></div>)}</dl>
        <details><summary>Calculated configuration for {result.algorithm}</summary><pre>{JSON.stringify(result.config, null, 2)}</pre></details>
        <SchedulingGanttChart result={result} outdated={dirty} />
        <ComparisonProcessResults result={result} />
        <details><summary>Average calculations for {result.algorithm}</summary>{comparisonMetrics.slice(0, 3).map(([metric, label]) => {
          const key = metric === 'averageWaitingTime' ? 'waitingTime' : metric === 'averageTurnaroundTime' ? 'turnaroundTime' : 'responseTime'
          return <p key={metric}>{label} = ({result.processes.map(p => p[key]).join(' + ')}) / {result.processes.length} = <span title={`Unrounded value: ${result.metrics[metric]}`}>{formatComparisonValue(result.metrics[metric])}</span></p>
        })}</details>
      </article>)}
    </div>}
  </div>
}
