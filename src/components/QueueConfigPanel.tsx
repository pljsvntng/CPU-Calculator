import type { DemotionRule, PriorityDirection, QueueAlgorithm } from '../types/scheduling'
import type { MLFQLevelConfigRow, MLQQueueConfigRow } from '../data/shipStages'

const QUEUE_POLICIES: { value: QueueAlgorithm; label: string }[] = [
  { value: 'FCFS', label: 'FCFS' },
  { value: 'SJF', label: 'SJF' },
  { value: 'SRTF', label: 'SRTF' },
  { value: 'NPP', label: 'Non-Preemptive Priority' },
  { value: 'PP', label: 'Preemptive Priority' },
  { value: 'RR', label: 'Round Robin (RR)' },
]

interface MLQConfigPanelProps {
  queues: MLQQueueConfigRow[]
  priorityDirection: PriorityDirection
  interqueuePreemption: boolean
  onChangeCount: (count: number) => void
  onChangePriorityDirection: (dir: PriorityDirection) => void
  onChangePreemption: (enabled: boolean) => void
  onChangeQueue: (level: number, patch: Partial<MLQQueueConfigRow>) => void
}

export function MLQConfigPanel({
  queues,
  priorityDirection,
  interqueuePreemption,
  onChangeCount,
  onChangePriorityDirection,
  onChangePreemption,
  onChangeQueue,
}: MLQConfigPanelProps) {
  return (
    <div className="ship-subpanel">
      <div className="ship-subpanel-title">MLQ QUEUE CONFIGURATION</div>
      <div className="ship-config-grid-3">
        <div className="ship-field">
          <label className="ship-label" htmlFor="mlq-queue-count">
            NUMBER OF QUEUES
          </label>
          <select
            id="mlq-queue-count"
            className="ship-select"
            value={queues.length}
            onChange={(e) => onChangeCount(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'Queue' : 'Queues'}
              </option>
            ))}
          </select>
        </div>

        <div className="ship-field">
          <label className="ship-label" htmlFor="mlq-priority-dir">
            PRIORITY CONVENTION
          </label>
          <select
            id="mlq-priority-dir"
            className="ship-select"
            value={priorityDirection}
            onChange={(e) => onChangePriorityDirection(e.target.value as PriorityDirection)}
          >
            <option value="lower-first">Lower number = Higher priority</option>
            <option value="higher-first">Higher number = Higher priority</option>
          </select>
        </div>

        <div className="ship-field">
          <label className="ship-label" htmlFor="mlq-preempt">
            PREEMPT LOWER QUEUES
          </label>
          <select
            id="mlq-preempt"
            className="ship-select"
            value={interqueuePreemption ? 'on' : 'off'}
            onChange={(e) => onChangePreemption(e.target.value === 'on')}
          >
            <option value="on">On (Preemptive)</option>
            <option value="off">Off (Non-Preemptive)</option>
          </select>
        </div>
      </div>

      <div className="ship-queue-rows">
        {queues.map((q) => (
          <div key={q.level} className="ship-queue-row">
            <span className="ship-queue-tag">Q{q.level}</span>
            <div className="ship-field">
              <label className="ship-label" htmlFor={`mlq-policy-${q.level}`}>
                POLICY
              </label>
              <select
                id={`mlq-policy-${q.level}`}
                className="ship-select"
                value={q.policy}
                onChange={(e) => onChangeQueue(q.level, { policy: e.target.value as QueueAlgorithm })}
              >
                {QUEUE_POLICIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="ship-field">
              <label className="ship-label" htmlFor={`mlq-prio-${q.level}`}>
                QUEUE PRIORITY
              </label>
              <input
                id={`mlq-prio-${q.level}`}
                type="number"
                min={0}
                className="ship-input"
                value={q.priority}
                onChange={(e) => onChangeQueue(q.level, { priority: e.target.value })}
              />
            </div>
            {q.policy === 'RR' && (
              <div className="ship-field">
                <label className="ship-label" htmlFor={`mlq-q-${q.level}`}>
                  QUANTUM
                </label>
                <input
                  id={`mlq-q-${q.level}`}
                  type="number"
                  min={1}
                  className="ship-input"
                  value={q.quantum}
                  onChange={(e) => onChangeQueue(q.level, { quantum: e.target.value })}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

interface MLFQConfigPanelProps {
  levels: MLFQLevelConfigRow[]
  interqueuePreemption: boolean
  onChangeCount: (count: number) => void
  onChangePreemption: (enabled: boolean) => void
  onChangeLevel: (level: number, patch: Partial<MLFQLevelConfigRow>) => void
}

export function MLFQConfigPanel({
  levels,
  interqueuePreemption,
  onChangeCount,
  onChangePreemption,
  onChangeLevel,
}: MLFQConfigPanelProps) {
  return (
    <div className="ship-subpanel">
      <div className="ship-subpanel-title">MLFQ QUEUE CONFIGURATION</div>
      <div className="ship-config-grid-2">
        <div className="ship-field">
          <label className="ship-label" htmlFor="mlfq-level-count">
            NUMBER OF QUEUES
          </label>
          <select
            id="mlfq-level-count"
            className="ship-select"
            value={levels.length}
            onChange={(e) => onChangeCount(Number(e.target.value))}
          >
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} Queues
              </option>
            ))}
          </select>
        </div>

        <div className="ship-field">
          <label className="ship-label" htmlFor="mlfq-preempt">
            PREEMPT LOWER QUEUES
          </label>
          <select
            id="mlfq-preempt"
            className="ship-select"
            value={interqueuePreemption ? 'on' : 'off'}
            onChange={(e) => onChangePreemption(e.target.value === 'on')}
          >
            <option value="on">On (Preemptive)</option>
            <option value="off">Off (Non-Preemptive)</option>
          </select>
        </div>
      </div>

      <div className="ship-queue-rows">
        {levels.map((lvl, idx) => {
          const isLowest = idx === levels.length - 1
          return (
            <div key={lvl.level} className="ship-queue-row">
              <span className="ship-queue-tag">Q{lvl.level}</span>
              <div className="ship-field">
                <label className="ship-label" htmlFor={`mlfq-policy-${lvl.level}`}>
                  POLICY
                </label>
                <select
                  id={`mlfq-policy-${lvl.level}`}
                  className="ship-select"
                  value={lvl.policy}
                  onChange={(e) => onChangeLevel(lvl.level, { policy: e.target.value as QueueAlgorithm })}
                >
                  {QUEUE_POLICIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ship-field">
                <label className="ship-label" htmlFor={`mlfq-q-${lvl.level}`}>
                  {lvl.policy === 'RR' ? 'TIME QUANTUM' : 'DEMOTION BUDGET'}
                </label>
                <input
                  id={`mlfq-q-${lvl.level}`}
                  type="number"
                  min={1}
                  className="ship-input"
                  value={lvl.policy === 'RR' ? lvl.quantum : lvl.serviceBudget}
                  disabled={isLowest && lvl.policy !== 'RR'}
                  onChange={(e) =>
                    onChangeLevel(
                      lvl.level,
                      lvl.policy === 'RR' ? { quantum: e.target.value } : { serviceBudget: e.target.value },
                    )
                  }
                />
              </div>

              <div className="ship-field">
                <label className="ship-label" htmlFor={`mlfq-demote-${lvl.level}`}>
                  DEMOTION RULE
                </label>
                <select
                  id={`mlfq-demote-${lvl.level}`}
                  className="ship-select"
                  value={isLowest ? 'none' : lvl.demotionKind}
                  disabled={isLowest}
                  onChange={(e) =>
                    onChangeLevel(lvl.level, { demotionKind: e.target.value as DemotionRule['kind'] })
                  }
                >
                  <option value="quantum">After full quantum</option>
                  <option value="service">After configured duration</option>
                  <option value="none">No automatic demotion</option>
                </select>
              </div>
              {!isLowest && lvl.policy === 'RR' && lvl.demotionKind === 'service' && (
                <div className="ship-field">
                  <label className="ship-label" htmlFor={`mlfq-budget-${lvl.level}`}>DEMOTION BUDGET</label>
                  <input
                    id={`mlfq-budget-${lvl.level}`}
                    type="number"
                    min={1}
                    className="ship-input"
                    value={lvl.serviceBudget}
                    onChange={(e) => onChangeLevel(lvl.level, { serviceBudget: e.target.value })}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
