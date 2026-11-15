import { useMemo } from 'react'
import type { SchedulingResult } from '../../types/scheduling'
import { comparisonExplanations, comparisonMatches, comparisonMetrics, comparisonWinners, formatComparisonValue } from '../../utils/comparisonEngine'

export function ComparisonAnalysis({ results }: { results: SchedulingResult[] }) {
  const pairs = useMemo(() => comparisonMatches(results), [results])
  return <>
    <section className="panel training-panel" aria-label="Algorithm Performance Analysis">
      <h2>Algorithm Performance Analysis</h2>
      <p>Performance depends on this workload, these configurations, and the chosen metric. A scheduling algorithm is not universally best. Only successful calculations are ranked.</p>
      <dl className="comparison-analysis-grid">{comparisonMetrics.map(([metric, label, unit, maximize]) => {
        const winners = comparisonWinners(results, metric), value = results.find(r => r.algorithm === winners[0])!.metrics[metric]
        return <div key={metric}><dt>{maximize ? 'Highest' : 'Lowest'} {label}</dt><dd><strong>{winners.join(', ')}</strong><span title={`Unrounded value: ${value}`}>{formatComparisonValue(value)} {unit}</span><small>{results.length < 2 ? 'Only one successful result; no comparative winner.' : winners.length === results.length ? 'All algorithms tie; no unique winner.' : winners.length > 1 ? 'Tied best performers for this metric.' : 'Best for this metric and input.'}</small></dd></div>
      })}</dl>
      <h3>What happened in this calculation?</h3><ul className="comparison-explanations">{comparisonExplanations(results).map(text => <li key={text}>{text}</li>)}</ul>
    </section>
    <section className="panel training-panel" aria-label="Matching results analysis">
      <h2>Matching and different results</h2>
      <p>We compare unrounded values with a small numerical tolerance, match processes by ID, and retain actual Gantt slice boundaries and queue assignments. Trace IDs are ignored. For execution order alone, adjacent repeats are treated as one continuous process visit.</p>
      <div className="comparison-classifications">{(['Identical Results', 'Same Average Metrics', 'Same Execution Order', 'Different Results'] as const).map(label => <span key={label}><strong>{pairs.filter(pair => pair.classification === label).length}</strong> {label}</span>)}</div>
      <p>Matching averages means all three averages—waiting, turnaround and response—match. It does not imply matching per-process timings or charts. The strongest matching category is shown for each pair.</p>
      <details open={results.length <= 3}><summary>Inspect {pairs.length} algorithm pair comparisons</summary>
        <div className="training-table-scroll" tabIndex={0}><table className="training-table comparison-pairs"><caption>Calculated algorithm pair classifications</caption><thead><tr><th scope="col">Algorithms</th><th scope="col">Classification</th><th scope="col">Matching summary metrics</th><th scope="col">Execution order</th><th scope="col">Exact slice boundaries / queues</th><th scope="col">Explanation</th></tr></thead><tbody>{pairs.map(pair => <tr key={`${pair.left}-${pair.right}`}>
          <th scope="row">{pair.left} / {pair.right}</th><td>{pair.classification}</td><td>{pair.matchingMetrics.map(metric => comparisonMetrics.find(m => m[0] === metric)![1]).join(', ') || 'None'}</td><td>{pair.sameExecutionOrder ? 'Same' : 'Different'}</td><td>{pair.sameBoundaries ? 'Same' : 'Different'}</td><td>{pair.explanation}</td>
        </tr>)}</tbody></table></div>
      </details>
    </section>
  </>
}
