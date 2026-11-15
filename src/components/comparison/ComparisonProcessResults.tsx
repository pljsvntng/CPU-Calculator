import type { SchedulingResult } from '../../types/scheduling'
import { hasPriority, hasQueues, processFormulas } from '../../utils/resultFormatting'
import { processColor } from '../../utils/simulationView'
import { comparisonEqual } from '../../utils/comparisonEngine'

const fields = ['arrivalTime', 'burstTime', 'firstStartTime', 'completionTime', 'turnaroundTime', 'waitingTime', 'responseTime'] as const
const labels = ['AT', 'BT', 'ST', 'CT', 'TAT', 'WT', 'RT']

export function ComparisonProcessResults({ result }: { result: SchedulingResult }) {
  const priority = hasPriority(result), queues = hasQueues(result)
  return <section className="comparison-process-results" aria-label={`${result.algorithm} process calculations`}>
    <h3>Process results and calculations</h3>
    <p>ST is the first CPU start. TAT = CT − AT, WT = TAT − BT, RT = ST − AT. Expand a process's calculation to see its actual substituted values.</p>
    <div className="training-table-scroll" tabIndex={0} role="region" aria-label={`${result.algorithm} process results, scroll horizontally`}>
      <table className="training-table"><caption>{result.algorithm} calculated process results</caption><thead><tr><th scope="col">Process</th>{labels.map(label => <th scope="col" key={label}>{label}</th>)}{priority && <th scope="col">Priority</th>}{queues && <><th scope="col">Initial queue</th><th scope="col">Final queue</th></>}<th scope="col">Steps</th></tr></thead>
        <tbody>{result.processes.map(process => <tr key={process.id}>
          <th scope="row" style={{ borderLeft: `3px solid ${processColor(process.id).value}` }}>{process.id}</th>
          {fields.map(field => <td key={field}>{process[field]}</td>)}{priority && <td>{process.priority ?? '—'}</td>}{queues && <><td>{process.queueLevel ?? 1}</td><td>{process.currentQueueLevel}</td></>}
          <td><details className="comparison-process-steps"><summary>Calculate {process.id}</summary><div>
            <p>ST = first recorded CPU start = {process.firstStartTime}. CT = final execution end = {process.completionTime}.</p>
            {processFormulas(process).map(formula => <div key={formula.id}><strong>{formula.title}</strong><p>{formula.formula}</p><p>{formula.substitution}</p><p>{formula.exact}</p></div>)}
          </div></details></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}

export function PerProcessComparison({ results, selectedId, onSelect }: { results: SchedulingResult[]; selectedId: string; onSelect: (id: string) => void }) {
  const rows = results.flatMap(result => {
    const process = result.processes.find(p => p.id === selectedId)
    return process ? [{ algorithm: result.algorithm, process }] : []
  })
  return <section className="panel training-panel" aria-label="Per-process comparison">
    <h2>Compare the same process</h2><label htmlFor="comparison-process">Process to compare</label><select id="comparison-process" value={selectedId} onChange={event => onSelect(event.target.value)}>{results[0]?.processes.map(p => <option key={p.id} value={p.id}>{p.id}</option>)}</select>
    <p>AT = arrival, BT = burst, ST = first start, CT = completion, TAT = turnaround, WT = waiting, RT = response. “All match” means every successful algorithm agrees for that cell; “Unique” marks a value with no match.</p>
    <div className="training-table-scroll" tabIndex={0}><table className="training-table"><caption>{selectedId} across selected algorithms</caption><thead><tr><th scope="col">Algorithm</th>{labels.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
      {rows.map(({ algorithm, process }) => <tr key={algorithm}><th scope="row">{algorithm}</th>{fields.map(field => {
        const matches = rows.filter(row => row.algorithm !== algorithm && comparisonEqual(row.process[field], process[field])).map(row => row.algorithm)
        const status = rows.length < 2 ? 'Only result' : matches.length === rows.length - 1 ? 'All match' : matches.length ? `Matches ${matches.join(', ')}` : 'Unique'
        return <td key={field} className={matches.length ? 'comparison-matching-cell' : 'comparison-different-cell'} data-match={status} title={`${field}: ${process[field]}. ${status}`}><span>{process[field]}</span><small className="comparison-cell-note">{status}</small></td>
      })}</tr>)}
    </tbody></table></div>
  </section>
}
