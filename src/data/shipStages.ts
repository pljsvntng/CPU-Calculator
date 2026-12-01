import type { AlgorithmId } from '../types'
import type { DemotionRule, PriorityDirection, QueueAlgorithm, SchedulingConfig } from '../types/scheduling'

export interface ShipStage {
  id: AlgorithmId
  sectorCode: string
  roomName: string
  shortName: string
  fullTitle: string
  badgeColor: string
  badgeTextColor?: string
  modeLabel: string
  description: string
  crewProcessId: number
  needsPriority?: boolean
  needsQuantum?: boolean
  isMLQ?: boolean
  isMLFQ?: boolean
}

export const SHIP_STAGES: ShipStage[] = [
  {
    id: 'FCFS',
    sectorCode: 'SECTOR 1-1',
    roomName: 'Cafeteria',
    shortName: 'FCFS',
    fullTitle: 'First-Come, First-Served (FCFS) — Cafeteria',
    badgeColor: '#E53935',
    modeLabel: 'Cafeteria • Non-Preemptive',
    description: 'Executes crewmate tasks strictly in arrival order without interruption.',
    crewProcessId: 1,
  },
  {
    id: 'SJF',
    sectorCode: 'SECTOR 1-2',
    roomName: 'Electrical',
    shortName: 'SJF',
    fullTitle: 'Shortest Job First (SJF) — Electrical',
    badgeColor: '#22C55E',
    modeLabel: 'Electrical • Non-Preemptive',
    description: 'Selects the ready crewmate with the shortest CPU burst time and runs it to completion.',
    crewProcessId: 3,
  },
  {
    id: 'SRTF',
    sectorCode: 'SECTOR 1-3',
    roomName: 'MedBay',
    shortName: 'SRTF',
    fullTitle: 'Shortest Remaining Time First (SRTF) — MedBay',
    badgeColor: '#2563EB',
    modeLabel: 'MedBay • Preemptive',
    description: 'Preempts the running crewmate whenever a newly arrived task has strictly less remaining time.',
    crewProcessId: 2,
  },
  {
    id: 'NPP',
    sectorCode: 'SECTOR 2-1',
    roomName: 'Admin',
    shortName: 'Non-Preemptive Priority',
    fullTitle: 'Non-Preemptive Priority (NPP) — Admin',
    badgeColor: '#A855F7',
    modeLabel: 'Admin • Non-Preemptive',
    description: 'Dispatches the highest-priority ready crewmate and lets it finish before switching.',
    crewProcessId: 8,
    needsPriority: true,
  },
  {
    id: 'PP',
    sectorCode: 'SECTOR 2-2',
    roomName: 'Reactor',
    shortName: 'Preemptive Priority',
    fullTitle: 'Preemptive Priority (PP) — Reactor',
    badgeColor: '#F97316',
    modeLabel: 'Reactor • Preemptive',
    description: 'Immediately interrupts the active crewmate if a higher-priority emergency arrives.',
    crewProcessId: 7,
    needsPriority: true,
  },
  {
    id: 'RR',
    sectorCode: 'SECTOR 3-1',
    roomName: 'Navigation',
    shortName: 'Round Robin',
    fullTitle: 'Round Robin (RR) — Navigation',
    badgeColor: '#EC4899',
    modeLabel: 'Navigation • Preemptive',
    description: 'Cycles through ready crewmates in FIFO order using a fixed Time Quantum.',
    crewProcessId: 5,
    needsQuantum: true,
  },
  {
    id: 'MLQ',
    sectorCode: 'SECTOR 4-1',
    roomName: 'Security',
    shortName: 'MLQ',
    fullTitle: 'Multilevel Queue (MLQ) — Security',
    badgeColor: '#06B6D4',
    modeLabel: 'Security • Fixed Queues',
    description: 'Partitions crewmates into permanent priority queues, each running its own scheduling policy.',
    crewProcessId: 6,
    needsPriority: true,
    isMLQ: true,
  },
  {
    id: 'MLFQ',
    sectorCode: 'SECTOR STAR',
    roomName: 'Weapons',
    shortName: 'MLFQ',
    fullTitle: 'Multilevel Feedback Queue (MLFQ) — Weapons',
    badgeColor: '#FACC15',
    badgeTextColor: '#101827',
    modeLabel: 'Weapons • Adaptive Feedback',
    description: 'Dynamically moves crewmates between priority queues based on CPU burst usage and demotion rules.',
    crewProcessId: 4,
    isMLFQ: true,
  },
]

export interface ShipProcessRow {
  id: number
  arrival: string
  burst: string
  priority: string
  queue: string
}

export interface MLQQueueConfigRow {
  level: number
  policy: QueueAlgorithm
  priority: string
  quantum: string
}

export interface MLFQLevelConfigRow {
  level: number
  policy: QueueAlgorithm
  quantum: string
  demotionKind: DemotionRule['kind']
  serviceBudget: string
}

export const SAMPLE_PROCESSES: ShipProcessRow[] = [
  { id: 1, arrival: '0', burst: '5', priority: '2', queue: '1' },
  { id: 2, arrival: '1', burst: '3', priority: '1', queue: '1' },
  { id: 3, arrival: '2', burst: '8', priority: '3', queue: '2' },
  { id: 4, arrival: '3', burst: '6', priority: '2', queue: '2' },
]

export const DEFAULT_MLQ_QUEUES: MLQQueueConfigRow[] = [
  { level: 1, policy: 'RR', priority: '1', quantum: '2' },
  { level: 2, policy: 'FCFS', priority: '2', quantum: '2' },
]

export const DEFAULT_MLFQ_LEVELS: MLFQLevelConfigRow[] = [
  { level: 1, policy: 'RR', quantum: '2', demotionKind: 'quantum', serviceBudget: '2' },
  { level: 2, policy: 'RR', quantum: '4', demotionKind: 'quantum', serviceBudget: '4' },
  { level: 3, policy: 'FCFS', quantum: '4', demotionKind: 'none', serviceBudget: '4' },
]

export function getShipStage(id: AlgorithmId): ShipStage {
  return SHIP_STAGES.find((s) => s.id === id) ?? SHIP_STAGES[0]
}

export function buildShipConfig(
  algorithm: AlgorithmId,
  options: {
    quantum: string
    priorityDirection: PriorityDirection
    mlqQueues: MLQQueueConfigRow[]
    mlqPreemption: boolean
    mlfqLevels: MLFQLevelConfigRow[]
    mlfqPreemption: boolean
  },
): SchedulingConfig {
  if (algorithm === 'RR') {
    const q = Number(options.quantum)
    if (!Number.isInteger(q) || q < 1) throw new Error('Round Robin Time Quantum must be a positive integer.')
    return { algorithm: 'RR', quantum: q }
  }
  if (algorithm === 'NPP' || algorithm === 'PP') {
    return { algorithm, priorityDirection: options.priorityDirection }
  }
  if (algorithm === 'MLQ') {
    const queues = options.mlqQueues.map((q) => {
      const priority = Number(q.priority)
      if (q.priority.trim() === '' || !Number.isInteger(priority) || priority < 0) throw new Error(`Queue ${q.level} priority must be a non-negative integer.`)
      if (q.policy === 'RR') {
        const quantum = Number(q.quantum)
        if (!Number.isInteger(quantum) || quantum < 1) throw new Error(`Queue ${q.level} quantum must be a positive integer.`)
        return { level: q.level, priority, policy: { algorithm: 'RR' as const, quantum } }
      }
      return { level: q.level, priority, policy: { algorithm: q.policy } }
    })
    return {
      algorithm: 'MLQ',
      queues,
      priorityDirection: options.priorityDirection,
      interqueuePreemption: options.mlqPreemption,
    }
  }
  if (algorithm === 'MLFQ') {
    const levels = options.mlfqLevels.map((lvl, idx) => {
      const isLowest = idx === options.mlfqLevels.length - 1
      let policy: { algorithm: Exclude<QueueAlgorithm, 'RR'> } | { algorithm: 'RR'; quantum: number }
      if (lvl.policy === 'RR') {
        const quantum = Number(lvl.quantum)
        if (!Number.isInteger(quantum) || quantum < 1) throw new Error(`Queue ${lvl.level} quantum must be a positive integer.`)
        policy = { algorithm: 'RR', quantum }
      } else {
        policy = { algorithm: lvl.policy }
      }

      let demotion: DemotionRule = { kind: 'none' }
      if (!isLowest) {
        if (lvl.demotionKind === 'quantum' && lvl.policy === 'RR') {
          demotion = { kind: 'quantum' }
        } else if (lvl.demotionKind === 'service') {
          const budget = Number(lvl.serviceBudget)
          if (!Number.isInteger(budget) || budget < 1) throw new Error(`Queue ${lvl.level} demotion duration must be a positive integer.`)
          demotion = { kind: 'service', budget }
        } else if (lvl.demotionKind === 'quantum' && lvl.policy !== 'RR') {
          const budget = Number(lvl.serviceBudget)
          if (!Number.isInteger(budget) || budget < 1) throw new Error(`Queue ${lvl.level} demotion duration must be a positive integer.`)
          demotion = { kind: 'service', budget }
        } else {
          demotion = { kind: 'none' }
        }
      }
      return { level: lvl.level, policy, demotion }
    })
    return {
      algorithm: 'MLFQ',
      levels,
      priorityDirection: options.priorityDirection,
      interqueuePreemption: options.mlfqPreemption,
    }
  }
  return { algorithm }
}
