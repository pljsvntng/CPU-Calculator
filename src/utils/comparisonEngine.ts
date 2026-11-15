import type { AlgorithmId, CalculatorDraft, ProcessInput } from '../types'
import type { SchedulingProcess, SchedulingResult } from '../types/scheduling'
import { runSimulation } from '../services/schedulerClient'
import { prepareRequest, type FormErrors } from './calculator'
import { integerError } from './validation'
import { assertResultConsistent } from './resultConsistency'
export const comparisonMetrics = [
  ['averageWaitingTime', 'Average WT', 'CPU units', false], ['averageTurnaroundTime', 'Average TT', 'CPU units', false],
  ['averageResponseTime', 'Average RT', 'CPU units', false], ['cpuUtilization', 'CPU utilization', '%', true],
  ['throughput', 'Throughput', 'processes / CPU unit', true], ['observationEndTime', 'Makespan', 'CPU units', false],
] as const
export type ComparisonMetric = typeof comparisonMetrics[number][0]
export interface ComparisonEntry { algorithm: AlgorithmId; result: SchedulingResult | null; error: string }
export async function compareAlgorithms(processes: SchedulingProcess[], configurations: { algorithm: AlgorithmId; json: string }[], signal: AbortSignal): Promise<ComparisonEntry[]> {
  if (configurations.length < 2 || new Set(configurations.map(c => c.algorithm)).size !== configurations.length) throw new Error('Choose at least two distinct algorithms.')
  const snapshot = structuredClone(processes)
  const entries: ComparisonEntry[] = []
  for (const item of structuredClone(configurations)) {
    if (signal.aborted) throw new DOMException('Comparison cancelled.', 'AbortError')
    try {
      const config = JSON.parse(item.json)
      if (config?.algorithm !== item.algorithm) throw new Error('Configuration algorithm must match the selected policy.')
      if (['NPP', 'PP', 'MLQ'].includes(item.algorithm) && !['lower-first', 'higher-first'].includes(config.priorityDirection)) throw new Error('Explicit priorityDirection is required.')
      if (['MLQ', 'MLFQ'].includes(item.algorithm) && typeof config.interqueuePreemption !== 'boolean') throw new Error('Explicit interqueuePreemption is required.')
      // Queue metadata belongs to queue exercises; preserve it in the shared
      // dataset, but omit it at the single-queue engine boundary.
      const inputs = snapshot.map(p => { const { queueLevel, ...rest } = p; return ['MLQ', 'MLFQ'].includes(item.algorithm) ? { ...rest, ...(queueLevel === undefined ? {} : { queueLevel }) } : rest })
      const request = { processes: inputs, config }
      const result = await runSimulation(request, signal)
      assertResultConsistent(result, request)
      entries.push({ algorithm: item.algorithm, result, error: '' })
    } catch (error) {
      if (signal.aborted) throw error
      entries.push({ algorithm: item.algorithm, result: null, error: error instanceof Error ? error.message : 'Invalid configuration.' })
    }
  }
  return entries
}
export function comparisonWinners(results: SchedulingResult[], metric: ComparisonMetric) {
  if (!results.length) return []
  const maximize = comparisonMetrics.find(m => m[0] === metric)![3], values = results.map(r => r.metrics[metric])
  const best = maximize ? Math.max(...values) : Math.min(...values)
  return results.filter(r => comparisonEqual(r.metrics[metric], best)).map(r => r.algorithm)
}

/** Float tolerance scales down for tiny throughput values and is capped for large times. */
export function comparisonEqual(a: number, b: number) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.min(1e-9, 16 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b))))
}
export function formatComparisonValue(value: number) {
  return value !== 0 && (Math.abs(value) < 0.0001 || Math.abs(value) >= 1e9) ? value.toPrecision(6) : value.toFixed(4)
}

/** Parse one editable workload; policy-specific validation remains in the existing engine. */
export function prepareComparisonProcesses(draft: CalculatorDraft, priorityRequired: boolean | ((row: ProcessInput) => boolean), queuesRequired: boolean) {
  const base = prepareRequest({ ...draft, algorithm: 'FCFS' })
  const errors: FormErrors = { ...base.errors }
  if (!base.request) return { processes: null, errors }
  const processes = base.request.processes.map((process, index) => {
    const row = draft.processes[index], prefix = `process.${row.id}`
    if ((typeof priorityRequired === 'function' ? priorityRequired(row) : priorityRequired) && integerError(row.priority, 0)) errors[`${prefix}.priority`] = 'A non-negative safe-integer priority is required by the selected policies.'
    if (queuesRequired && integerError(row.queue, 1)) errors[`${prefix}.queue`] = 'A positive safe-integer queue assignment is required.'
    return { ...process,
      ...(!integerError(row.priority, 0) ? { priority: Number(row.priority) } : {}),
      ...(queuesRequired && !integerError(row.queue, 1) ? { queueLevel: Number(row.queue) } : {}),
    }
  })
  return { processes: Object.keys(errors).length ? null : processes, errors }
}

export type ComparisonClassification = 'Identical Results' | 'Same Average Metrics' | 'Same Execution Order' | 'Different Results'
export interface ComparisonMatch {
  left: AlgorithmId; right: AlgorithmId; classification: ComparisonClassification
  sameWorkload: boolean; sameProcesses: boolean; sameAverages: boolean; sameExecutionOrder: boolean; sameBoundaries: boolean
  matchingMetrics: ComparisonMetric[]; explanation: string
}
const processFields = ['arrivalTime', 'burstTime', 'firstStartTime', 'completionTime', 'turnaroundTime', 'waitingTime', 'responseTime'] as const
const averageFields = ['averageWaitingTime', 'averageTurnaroundTime', 'averageResponseTime'] as const
const executionOrder = (result: SchedulingResult) => result.segments.map(s => s.processId).filter((id, index, order) => index === 0 || id !== order[index - 1])

/** Ignore trace IDs, but retain every chronological execution boundary and queue assignment. */
export function compareResults(a: SchedulingResult, b: SchedulingResult): ComparisonMatch {
  const byId = new Map(b.processes.map(p => [p.id, p]))
  const sameWorkload = a.processes.length === b.processes.length && a.processes.every(p => {
    const other = byId.get(p.id)
    return !!other && comparisonEqual(p.arrivalTime, other.arrivalTime) && comparisonEqual(p.burstTime, other.burstTime)
  })
  const sameProcesses = sameWorkload && a.processes.every(p => processFields.every(field => comparisonEqual(p[field], byId.get(p.id)![field])))
  const matchingMetrics = comparisonMetrics.filter(([metric]) => comparisonEqual(a.metrics[metric], b.metrics[metric])).map(([metric]) => metric)
  const sameAverages = sameWorkload && averageFields.every(metric => comparisonEqual(a.metrics[metric], b.metrics[metric]))
  const orderA = executionOrder(a), orderB = executionOrder(b)
  const sameExecutionOrder = sameWorkload && orderA.length === orderB.length && orderA.every((id, index) => id === orderB[index])
  const sameBoundaries = sameWorkload && a.segments.length === b.segments.length && a.segments.every((segment, index) => {
    const other = b.segments[index]
    return segment.processId === other.processId && segment.isIdle === other.isIdle && segment.queueLevel === other.queueLevel
      && comparisonEqual(segment.startTime, other.startTime) && comparisonEqual(segment.endTime, other.endTime) && comparisonEqual(segment.duration, other.duration)
  })
  const sameMetrics = (Object.keys(a.metrics) as (keyof SchedulingResult['metrics'])[]).every(metric => comparisonEqual(a.metrics[metric], b.metrics[metric]))
  const classification: ComparisonClassification = sameProcesses && sameMetrics && sameBoundaries ? 'Identical Results'
    : sameAverages ? 'Same Average Metrics' : sameExecutionOrder ? 'Same Execution Order' : 'Different Results'
  const names = `${a.algorithm} and ${b.algorithm}`
  const explanation = !sameWorkload ? `${names} do not have the same process IDs, arrival times and bursts; they are not a controlled workload comparison.`
    : classification === 'Identical Results' ? `${names} have identical average waiting, turnaround, and response times for this input. All per-process timings, aggregate metrics, and execution boundaries (including queues) also match.`
    : sameAverages ? `${names} have identical average waiting, turnaround, and response times for this input. ${sameProcesses ? 'Per-process timings match' : 'Per-process timings differ'}; ${sameBoundaries ? 'execution boundaries match' : 'execution boundaries or queue assignments differ'}.`
    : sameExecutionOrder ? `${names} have the same process execution order after collapsing adjacent repeats for order comparison only. Their timings, metrics or recorded execution boundaries differ.`
    : `${names} have different scheduling results. ${matchingMetrics.length ? `Matching metrics: ${matchingMetrics.map(metric => comparisonMetrics.find(m => m[0] === metric)![1]).join(', ')}.` : 'No summary metrics match.'}`
  return { left: a.algorithm, right: b.algorithm, classification, sameWorkload, sameProcesses, sameAverages, sameExecutionOrder, sameBoundaries, matchingMetrics, explanation }
}
export function comparisonMatches(results: SchedulingResult[]) {
  return results.flatMap((result, index) => results.slice(index + 1).map(other => compareResults(result, other)))
}

export function comparisonExplanations(results: SchedulingResult[]) {
  const explanations: string[] = []
  const find = (id: AlgorithmId) => results.find(r => r.algorithm === id)
  const fcfs = find('FCFS'), sjf = find('SJF'), rr = find('RR'), srtf = find('SRTF'), pp = find('PP'), mlq = find('MLQ'), mlfq = find('MLFQ')
  if (fcfs && sjf) {
    const difference = sjf.metrics.averageWaitingTime - fcfs.metrics.averageWaitingTime
    explanations.push(`SJF's average waiting time is ${formatComparisonValue(sjf.metrics.averageWaitingTime)}, ${comparisonEqual(sjf.metrics.averageWaitingTime, fcfs.metrics.averageWaitingTime) ? 'equal to' : difference < 0 ? 'lower than' : 'higher than'} FCFS's ${formatComparisonValue(fcfs.metrics.averageWaitingTime)} for this workload. SJF chooses the shortest ready burst at each non-preemptive dispatch; future arrivals cannot interrupt that choice.`)
  }
  if (rr?.config.algorithm === 'RR') explanations.push(`RR used quantum ${rr.config.quantum} and recorded ${rr.events.filter(e => e.type === 'quantum-expired').length} quantum expirations.${fcfs ? ` Its average response time is ${formatComparisonValue(rr.metrics.averageResponseTime)}, compared with FCFS's ${formatComparisonValue(fcfs.metrics.averageResponseTime)}.` : ''} Response time counts only the delay to a process's first CPU turn.`)
  if (srtf) {
    const count = srtf.events.filter(e => e.type === 'process-preempted').length
    explanations.push(`SRTF recorded ${count} actual preemption${count === 1 ? '' : 's'}. ${count ? 'A ready process with strictly less remaining work interrupted the running process.' : 'No arrival displaced the running process for this workload.'} Arrival re-evaluations can still produce separate adjacent slices of the same process.`)
  }
  if (pp?.config.algorithm === 'PP') explanations.push(`Preemptive Priority recorded ${pp.events.filter(e => e.type === 'process-preempted').length} preemptions with ${pp.config.priorityDirection === 'higher-first' ? 'higher' : 'lower'} priority numbers preferred. Equal priorities retain the running process; non-preemptive Priority waits for the current burst to finish.`)
  if (mlq?.config.algorithm === 'MLQ') explanations.push(`MLQ used ${mlq.config.queues.length} fixed queues with ${mlq.config.interqueuePreemption === false ? 'deferred' : 'strict'} interqueue preemption. Queue priority chooses the eligible queue, and its own policy chooses the process; jobs retain their assigned queue.`)
  if (mlfq?.config.algorithm === 'MLFQ') explanations.push(`MLFQ used ${mlfq.config.levels.length} configurable levels and recorded ${mlfq.events.filter(e => e.type === 'process-demoted').length} demotions and ${mlfq.events.filter(e => e.type === 'process-promoted').length} promotions. The timelines show the actual queue for each CPU slice; interrupted turns retain unused budgets under the configured rules.`)
  const sameAverages = comparisonMatches(results).find(pair => pair.sameAverages && !pair.sameBoundaries)
  if (sameAverages) explanations.push(`${sameAverages.left} and ${sameAverages.right} illustrate why equal averages do not prove equal Gantt charts: averaging does not retain process ownership, dispatch boundaries or queue assignments.`)
  return explanations
}
export function comparisonInsights(results: SchedulingResult[]) {
  return comparisonMetrics.map(([metric, label, unit]) => { const winners = comparisonWinners(results, metric); const value = results.find(r => r.algorithm === winners[0])?.metrics[metric]; return `${label}: ${winners.join(', ')} ${winners.length > 1 ? 'tie at' : 'achieves'} ${value?.toFixed(4) ?? 'no result'} ${unit} for this dataset and configuration.` })
}
