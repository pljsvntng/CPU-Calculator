import { describe, expect, it } from 'vitest'
import { schedule } from '../engine/scheduler'
import { createCalculatorDraft, prepareConfiguration } from '../utils/calculator'
import { algorithms } from '../data/algorithms'
import { compareAlgorithms, compareResults, comparisonEqual, comparisonMatches, comparisonWinners, prepareComparisonProcesses } from '../utils/comparisonEngine'
import { workload } from './fixtures/lectureExamples'

const signal = () => new AbortController().signal
const configurations = () => algorithms.map(a => ({ algorithm: a.id, json: JSON.stringify(prepareConfiguration({ ...createCalculatorDraft(), algorithm: a.id }).config) }))
const shared = () => workload([0, 1, 2, 3], [5, 3, 4, 2], [2, 1, 3, 2], [1, 1, 2, 2])
// Independently hand-calculated CT, TAT, WT and RT, in original input order.
const expected = {
  FCFS: [[5,5,0,0], [8,7,4,4], [12,10,6,6], [14,11,9,9]],
  SJF: [[5,5,0,0], [10,9,6,6], [14,12,8,8], [7,4,2,2]],
  SRTF: [[10,10,5,0], [4,3,0,0], [14,12,8,8], [6,3,1,1]],
  RR: [[14,14,9,0], [11,10,7,1], [13,11,7,2], [10,7,5,5]],
  NPP: [[5,5,0,0], [8,7,4,4], [14,12,8,8], [10,7,5,5]],
  PP: [[8,8,3,0], [4,3,0,0], [14,12,8,8], [10,7,5,5]],
  MLQ: [[5,5,0,0], [8,7,4,4], [14,12,8,8], [10,7,5,5]],
  MLFQ: [[11,11,6,0], [14,13,10,1], [8,6,2,2], [13,10,8,8]],
}

describe('shared eight-policy comparison arithmetic', () => {
  it('matches independently calculated process values and averages for all eight policies on one workload', async () => {
    const input = shared(), before = structuredClone(input)
    input.forEach(Object.freeze); Object.freeze(input)
    const entries = await compareAlgorithms(input, configurations(), signal())
    expect(entries).toHaveLength(8)
    for (const entry of entries) {
      expect(entry.error).toBe('')
      const result = entry.result!, timings = expected[entry.algorithm]
      expect(result.processes.map(p => [p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime])).toEqual(timings)
      expect(result.metrics.averageTurnaroundTime).toBe(timings.reduce((n,p) => n + p[1], 0) / 4)
      expect(result.metrics.averageWaitingTime).toBe(timings.reduce((n,p) => n + p[2], 0) / 4)
      expect(result.metrics.averageResponseTime).toBe(timings.reduce((n,p) => n + p[3], 0) / 4)
      expect(result.metrics).toMatchObject({ totalBusyTime: 14, totalIdleTime: 0, observationEndTime: 14, cpuUtilization: 100, throughput: 4 / 14 })
    }
    expect(input).toEqual(before)
    const feedback = entries.find(e => e.algorithm === 'MLFQ')!.result!
    expect(feedback.events.filter(e => e.type === 'process-demoted')).toHaveLength(2)
    expect(feedback.segments.map(s => [s.processId,s.startTime,s.endTime,s.queueLevel])).toEqual([['P1',0,2,1],['P2',2,4,1],['P3',4,8,2],['P1',8,11,2],['P4',11,13,2],['P2',13,14,2]])
  })

  it('handles a single initially idle process across all eight algorithms and identifies metric ties', async () => {
    const entries = await compareAlgorithms(workload([3],[5],[2],[1]), configurations(), signal())
    const results = entries.map(e => e.result!)
    expect(entries.every(e => !e.error)).toBe(true)
    for (const result of results) {
      expect(result.processes[0]).toMatchObject({ firstStartTime: 3, completionTime: 8, turnaroundTime: 5, waitingTime: 0, responseTime: 0 })
      expect(result.metrics).toMatchObject({ averageTurnaroundTime: 5, averageWaitingTime: 0, averageResponseTime: 0, cpuUtilization: 62.5, throughput: 1 / 8, totalIdleTime: 3 })
    }
    expect(comparisonWinners(results, 'averageWaitingTime')).toHaveLength(8)
    expect(compareResults(results.find(r=>r.algorithm==='FCFS')!, results.find(r=>r.algorithm==='RR')!)).toMatchObject({ classification: 'Same Average Metrics', sameProcesses: true, sameBoundaries: false, sameExecutionOrder: true })
  })

  it('recomputes RR after quantum changes without changing other policies or input', async () => {
    const initial = configurations(), input = shared()
    const first = await compareAlgorithms(input, initial, signal())
    const changed = initial.map(c => c.algorithm === 'RR' ? { ...c, json: JSON.stringify({ algorithm: 'RR', quantum: 20 }) } : c)
    const second = await compareAlgorithms(input, changed, signal())
    expect(second.find(e=>e.algorithm==='RR')!.result!.processes.map(p=>p.completionTime)).toEqual([5,8,12,14])
    expect(first.find(e=>e.algorithm==='RR')!.result!.processes.map(p=>p.completionTime)).toEqual([14,11,13,10])
    for (const entry of first.filter(e=>e.algorithm!=='RR')) expect(second.find(e=>e.algorithm===entry.algorithm)).toEqual(entry)
  })
})

describe('accurate scheduling-result classifications', () => {
  it('recognizes full equality independently of trace IDs and per-process array order', () => {
    const input = workload([0,0],[2,2])
    const fcfs = schedule(input,{algorithm:'FCFS'}), sjf = schedule(input,{algorithm:'SJF'})
    sjf.processes.reverse()
    sjf.segments = sjf.segments.map(s => ({ ...s, segmentId: `other-${s.segmentId}`, dispatchId: 999 }))
    expect(compareResults(fcfs,sjf).classification).toBe('Identical Results')
  })

  it('distinguishes identical averages from swapped per-process values and execution order', () => {
    const input = workload([0,0],[2,2],[2,1])
    const fcfs = schedule(input,{algorithm:'FCFS'}), npp = schedule(input,{algorithm:'NPP'})
    expect(compareResults(fcfs,npp)).toMatchObject({ classification:'Same Average Metrics', sameAverages:true, sameProcesses:false, sameExecutionOrder:false, sameBoundaries:false })
    expect(fcfs.processes.map(p=>p.waitingTime)).toEqual([0,2])
    expect(npp.processes.map(p=>p.waitingTime)).toEqual([2,0])
  })

  it('preserves RR slices when comparing histories even if the CPU never changes process', () => {
    const input = workload([0],[4])
    const pair = compareResults(schedule(input,{algorithm:'FCFS'}),schedule(input,{algorithm:'RR',quantum:2}))
    expect(pair).toMatchObject({ classification:'Same Average Metrics', sameProcesses:true, sameExecutionOrder:true, sameBoundaries:false })
  })

  it('distinguishes equal process order from unequal averages and boundaries', () => {
    const input = workload([0,0],[5,5])
    const rr = schedule(input,{algorithm:'RR',quantum:3})
    const feedback = schedule(input,{algorithm:'MLFQ',levels:[{level:1,policy:{algorithm:'RR',quantum:4},demotion:{kind:'none'}},{level:2,policy:{algorithm:'FCFS'}}]})
    expect(compareResults(rr,feedback)).toMatchObject({ classification:'Same Execution Order', sameExecutionOrder:true, sameAverages:false, sameBoundaries:false })
  })

  it('does not call different queue assignments or different workloads identical', () => {
    const input = workload([0],[2],[1],[1])
    const fcfs = schedule(input,{algorithm:'FCFS'})
    const mlq = schedule(input,{algorithm:'MLQ',queues:[{level:1,priority:0,policy:{algorithm:'FCFS'}}]})
    expect(compareResults(fcfs,mlq).classification).toBe('Same Average Metrics')
    const other = schedule(workload([0],[3]),{algorithm:'SJF'})
    expect(compareResults(fcfs,other)).toMatchObject({ classification:'Different Results', sameWorkload:false })
  })

  it('does not infer equality from one matching average or rounded display values', () => {
    const fcfs = schedule(workload([0,0],[2,2]),{algorithm:'FCFS'})
    const changed = { ...fcfs, algorithm:'SJF' as const, metrics:{...fcfs.metrics,averageResponseTime:fcfs.metrics.averageResponseTime+0.00004} }
    expect(changed.metrics.averageResponseTime.toFixed(4)).toBe(fcfs.metrics.averageResponseTime.toFixed(4))
    expect(compareResults(fcfs,changed)).toMatchObject({ sameAverages:false, classification:'Same Execution Order' })
  })

  it('uses a small float tolerance without collapsing tiny throughput differences or large integer differences', () => {
    expect(comparisonEqual(0.1+0.2,0.3)).toBe(true)
    expect(comparisonEqual(1e-14,2e-14)).toBe(false)
    expect(comparisonEqual(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER-1)).toBe(false)
    expect(comparisonEqual(1,1.00004)).toBe(false)
    expect(comparisonEqual(NaN,NaN)).toBe(false)
  })

  it('generates one classification for each pair without changing result arrays', () => {
    const input=workload([0,0],[3,1]), results=[schedule(input,{algorithm:'FCFS'}),schedule(input,{algorithm:'SJF'}),schedule(input,{algorithm:'RR',quantum:2})]
    const before=structuredClone(results)
    expect(comparisonMatches(results)).toHaveLength(3)
    expect(results).toEqual(before)
  })
})

describe('comparison shared-field validation', () => {
  it('rejects empty, duplicate, missing, unsafe and fractional input without mutating the draft', () => {
    const draft = createCalculatorDraft()
    expect(prepareComparisonProcesses(draft,true,true).processes).toBeNull()
    expect(prepareComparisonProcesses({...draft,processes:[]},false,false).errors.processes).toContain('Add')
    const row={id:1,arrival:'0',burst:'2',priority:'1',queue:'1'}
    expect(prepareComparisonProcesses({...draft,processes:[row,{...row}]},true,true).errors['process.1.id']).toContain('unique')
    for (const burst of ['1.5','0','-1','9007199254740992']) expect(prepareComparisonProcesses({...draft,processes:[{...row,burst}]},true,true).processes).toBeNull()
    const before=structuredClone(draft)
    prepareComparisonProcesses(draft,true,true)
    expect(draft).toEqual(before)
  })
  it('only requires priority for the relevant selected queue policy and preserves valid metadata', () => {
    const draft={...createCalculatorDraft(),processes:[{id:1,arrival:'0',burst:'2',priority:'',queue:'2'}]}
    expect(prepareComparisonProcesses(draft,row=>row.queue==='1',true).processes).toMatchObject([{queueLevel:2}])
    expect(prepareComparisonProcesses(draft,true,true).errors['process.1.priority']).toContain('priority')
  })
})
