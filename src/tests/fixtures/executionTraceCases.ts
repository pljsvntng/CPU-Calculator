import type { SchedulingConfig, SchedulingProcess } from '../../types/scheduling'

export type TraceSlice = [string | null, number, number, number?]
export interface ExecutionTraceCase {
  algorithm: SchedulingConfig['algorithm']
  config: SchedulingConfig
  processes: SchedulingProcess[]
  slices: TraceSlice[]
  /** Completion, turnaround, waiting and response, in input order. */
  timings: number[][]
}
const jobs = (arrivals: number[], bursts: number[], priorities?: number[], queues?: number[]): SchedulingProcess[] => arrivals.map((arrivalTime, i) => ({
  id: `P${i + 1}`, arrivalTime, burstTime: bursts[i], originalInputOrder: i,
  ...(priorities ? { priority: priorities[i] } : {}), ...(queues ? { queueLevel: queues[i] } : {}),
}))

/** Independent trace and arithmetic expectations, including decisions to keep running. */
export const executionTraceCases: ExecutionTraceCase[] = [
  {
    algorithm: 'FCFS', config: { algorithm: 'FCFS' }, processes: jobs([0, 2], [5, 3]),
    slices: [['P1', 0, 5], ['P2', 5, 8]], timings: [[5, 5, 0, 0], [8, 6, 3, 3]],
  },
  {
    algorithm: 'SJF', config: { algorithm: 'SJF' }, processes: jobs([0, 1, 0], [8, 1, 3]),
    slices: [['P3', 0, 3], ['P2', 3, 4], ['P1', 4, 12]], timings: [[12, 12, 4, 4], [4, 3, 2, 2], [3, 3, 0, 0]],
  },
  {
    algorithm: 'SRTF', config: { algorithm: 'SRTF' }, processes: jobs([0, 2, 4], [6, 9, 1]),
    slices: [['P1', 0, 2], ['P1', 2, 4], ['P3', 4, 5], ['P1', 5, 7], ['P2', 7, 16]], timings: [[7, 7, 1, 0], [16, 14, 5, 5], [5, 1, 0, 0]],
  },
  {
    algorithm: 'RR', config: { algorithm: 'RR', quantum: 2 }, processes: jobs([0, 0], [5, 2]),
    slices: [['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 6], ['P1', 6, 7]], timings: [[7, 7, 2, 0], [4, 4, 2, 2]],
  },
  {
    algorithm: 'NPP', config: { algorithm: 'NPP' }, processes: jobs([2, 3, 2], [4, 1, 2], [2, 0, 1]),
    slices: [[null, 0, 2], ['P3', 2, 4], ['P2', 4, 5], ['P1', 5, 9]], timings: [[9, 7, 3, 3], [5, 2, 1, 1], [4, 2, 0, 0]],
  },
  {
    algorithm: 'PP', config: { algorithm: 'PP' }, processes: jobs([0, 2, 4], [6, 9, 1], [1, 2, 0]),
    slices: [['P1', 0, 2], ['P1', 2, 4], ['P3', 4, 5], ['P1', 5, 7], ['P2', 7, 16]], timings: [[7, 7, 1, 0], [16, 14, 5, 5], [5, 1, 0, 0]],
  },
  {
    algorithm: 'MLQ', config: { algorithm: 'MLQ', queues: [{ level: 1, priority: 0, policy: { algorithm: 'RR', quantum: 2 } }, { level: 2, priority: 1, policy: { algorithm: 'PP' } }] },
    processes: jobs([0, 2, 3], [5, 2, 1], [1, 0, 2], [2, 1, 2]),
    slices: [['P1', 0, 2, 2], ['P2', 2, 4, 1], ['P1', 4, 7, 2], ['P3', 7, 8, 2]], timings: [[7, 7, 2, 0], [4, 2, 0, 0], [8, 5, 4, 4]],
  },
  {
    algorithm: 'MLFQ', config: { algorithm: 'MLFQ', levels: [{ level: 1, policy: { algorithm: 'RR', quantum: 2 } }, { level: 2, policy: { algorithm: 'RR', quantum: 4 } }, { level: 3, policy: { algorithm: 'FCFS' } }] },
    processes: jobs([0, 8], [12, 1]),
    slices: [['P1', 0, 2, 1], ['P1', 2, 6, 2], ['P1', 6, 8, 3], ['P2', 8, 9, 1], ['P1', 9, 13, 3]], timings: [[13, 13, 1, 0], [9, 1, 0, 0]],
  },
]
