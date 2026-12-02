import { useState } from 'react'
import { Volume2, VolumeX, Plus, RotateCcw, Trash2, Play, Siren } from 'lucide-react'
import { CrewAvatar } from './components/CrewAvatar'
import { MLFQConfigPanel, MLQConfigPanel } from './components/QueueConfigPanel'
import { ShipChampionship, type ChampionshipRow } from './components/ShipChampionship'
import { ShipGantt } from './components/ShipGantt'
import {
  DEFAULT_MLFQ_LEVELS,
  DEFAULT_MLQ_QUEUES,
  SAMPLE_PROCESSES,
  SHIP_STAGES,
  buildShipConfig,
  getShipStage,
  type MLFQLevelConfigRow,
  type MLQQueueConfigRow,
  type ShipProcessRow,
  type ShipStage,
} from './data/shipStages'
import { schedule } from './engine/scheduler'
import type { AlgorithmId } from './types'
import type { PriorityDirection, SchedulingConfig, SchedulingProcess, SchedulingResult } from './types/scheduling'
import { playShipSound } from './utils/soundEffects'

function parseProcessesForAlgorithm(
  rows: ShipProcessRow[],
  config: SchedulingConfig,
  maxQueueLevel: number,
): SchedulingProcess[] {
  if (rows.length === 0) {
    throw new Error('Add at least one crewmate process to run the schedule.')
  }

  const algorithm = config.algorithm
  const needsPriority = algorithm === 'NPP' || algorithm === 'PP' ||
    (config.algorithm === 'MLQ' && config.queues.some((q) => q.policy.algorithm === 'NPP' || q.policy.algorithm === 'PP')) ||
    (config.algorithm === 'MLFQ' && config.levels.some((q) => q.policy.algorithm === 'NPP' || q.policy.algorithm === 'PP'))
  const needsQueue = algorithm === 'MLQ'

  return rows.map((row, index) => {
    const arrivalTime = Number(row.arrival)
    const burstTime = Number(row.burst)
    if (row.arrival.trim() === '' || !Number.isInteger(arrivalTime) || arrivalTime < 0) {
      throw new Error(`P${row.id}: Arrival Time must be a non-negative integer.`)
    }
    if (row.burst.trim() === '' || !Number.isInteger(burstTime) || burstTime < 1) {
      throw new Error(`P${row.id}: Burst Time must be a positive integer.`)
    }

    const base: SchedulingProcess = {
      id: `P${row.id}`,
      arrivalTime,
      burstTime,
      originalInputOrder: index,
    }

    let process = base
    if (needsPriority) {
      const priority = Number(row.priority)
      if (row.priority.trim() === '' || !Number.isInteger(priority) || priority < 0) {
        throw new Error(`P${row.id}: Priority must be a non-negative integer.`)
      }
      process = { ...base, priority }
    }

    if (needsQueue) {
      const queueLevel = Number(row.queue)
      if (row.queue.trim() === '' || !Number.isInteger(queueLevel) || queueLevel < 1 || queueLevel > maxQueueLevel) {
        throw new Error(`P${row.id}: Queue must be between 1 and ${maxQueueLevel}.`)
      }
      return { ...process, queueLevel }
    }

    return process
  })
}

export default function App() {
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('FCFS')
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [rows, setRows] = useState<ShipProcessRow[]>(SAMPLE_PROCESSES)
  const [nextId, setNextId] = useState(5)
  const [quantum, setQuantum] = useState('2')
  const [priorityDirection, setPriorityDirection] = useState<PriorityDirection>('lower-first')
  const [mlqQueues, setMlqQueues] = useState<MLQQueueConfigRow[]>(DEFAULT_MLQ_QUEUES)
  const [mlqPreemption, setMlqPreemption] = useState(true)
  const [mlfqLevels, setMlfqLevels] = useState<MLFQLevelConfigRow[]>(DEFAULT_MLFQ_LEVELS)
  const [mlfqPreemption, setMlfqPreemption] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [championshipRows, setChampionshipRows] = useState<ChampionshipRow[] | null>(null)

  const [result, setResult] = useState<SchedulingResult | null>(() => {
    const procs = parseProcessesForAlgorithm(SAMPLE_PROCESSES, { algorithm: 'FCFS' }, DEFAULT_MLQ_QUEUES.length)
    return schedule(procs, { algorithm: 'FCFS' })
  })

  const activeStage = getShipStage(algorithm)

  // Inputs are drafts: never present a previous run as the result of edited data.
  const invalidateResults = () => {
    setResult(null)
    setChampionshipRows(null)
    setError(null)
  }

  const runSchedule = (targetAlgo: AlgorithmId = algorithm, targetRows: ShipProcessRow[] = rows) => {
    try {
      const config = buildShipConfig(targetAlgo, {
        quantum,
        priorityDirection,
        mlqQueues,
        mlqPreemption,
        mlfqLevels,
        mlfqPreemption,
      })
      const procs = parseProcessesForAlgorithm(targetRows, config, mlqQueues.length)
      setResult(schedule(procs, config))
      setError(null)
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : 'Unable to compute schedule.')
    }
  }

  const handleSelectStage = (stage: ShipStage) => {
    playShipSound('click', soundEnabled)
    setAlgorithm(stage.id)
    runSchedule(stage.id)
  }

  const handleAddProcess = () => {
    if (rows.length >= 20) return
    invalidateResults()
    playShipSound('add', soundEnabled)
    const newRow: ShipProcessRow = {
      id: nextId,
      arrival: String(rows.length),
      burst: String(Math.max(2, ((nextId * 3) % 7) + 2)),
      priority: String((rows.length % 4) + 1),
      queue: String((rows.length % mlqQueues.length) + 1),
    }
    setRows((prev) => [...prev, newRow])
    setNextId((prev) => prev + 1)
  }

  const handleRemoveProcess = (id: number) => {
    invalidateResults()
    playShipSound('click', soundEnabled)
    setRows((prev) => prev.filter((row) => row.id !== id))
  }

  const handleGenerateSample = () => {
    invalidateResults()
    playShipSound('add', soundEnabled)
    setRows(SAMPLE_PROCESSES)
    setNextId(5)
    runSchedule(algorithm, SAMPLE_PROCESSES)
  }

  const handleClearAll = () => {
    playShipSound('clear', soundEnabled)
    const single: ShipProcessRow[] = [{ id: 1, arrival: '0', burst: '4', priority: '1', queue: '1' }]
    setRows(single)
    setNextId(2)
    setChampionshipRows(null)
    runSchedule(algorithm, single)
  }

  const handleRowChange = (id: number, field: keyof Omit<ShipProcessRow, 'id'>, value: string) => {
    invalidateResults()
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  }

  const handleMlqQueueCount = (count: number) => {
    invalidateResults()
    setMlqQueues((prev) => {
      if (count <= prev.length) return prev.slice(0, count)
      const extra: MLQQueueConfigRow[] = []
      for (let lvl = prev.length + 1; lvl <= count; lvl += 1) {
        extra.push({ level: lvl, policy: 'FCFS', priority: String(lvl), quantum: '2' })
      }
      return [...prev, ...extra]
    })
  }

  const handleMlfqLevelCount = (count: number) => {
    invalidateResults()
    setMlfqLevels((prev) => {
      if (count <= prev.length) {
        return prev.slice(0, count).map((lvl, idx, arr) =>
          idx === arr.length - 1 ? { ...lvl, demotionKind: 'none' } : lvl,
        )
      }
      const next = prev.map((lvl) =>
        lvl.demotionKind === 'none' ? { ...lvl, demotionKind: 'quantum' as const } : lvl,
      )
      for (let lvl = prev.length + 1; lvl <= count; lvl += 1) {
        const isLast = lvl === count
        next.push({
          level: lvl,
          policy: isLast ? 'FCFS' : 'RR',
          quantum: String(lvl * 2),
          demotionKind: isLast ? 'none' : 'quantum',
          serviceBudget: String(lvl * 2),
        })
      }
      return next
    })
  }

  const handleRunChampionship = () => {
    playShipSound('championship', soundEnabled)
    try {
      const comparison: ChampionshipRow[] = SHIP_STAGES.map((stage) => {
        const config = buildShipConfig(stage.id, {
          quantum,
          priorityDirection,
          mlqQueues,
          mlqPreemption,
          mlfqLevels,
          mlfqPreemption,
        })
        const procs = parseProcessesForAlgorithm(rows, config, mlqQueues.length)
        return { stage, result: schedule(procs, config) }
      })
      setChampionshipRows(comparison)
      setError(null)
    } catch (err) {
      setChampionshipRows(null)
      setError(err instanceof Error ? err.message : 'Unable to compare all 8 algorithms.')
    }
  }

  const mlqUsesPriority = mlqQueues.some((q) => q.policy === 'NPP' || q.policy === 'PP')
  const mlfqUsesPriority = mlfqLevels.some((l) => l.policy === 'NPP' || l.policy === 'PP')
  const showPriorityCol = Boolean(
    activeStage.needsPriority ||
      (activeStage.isMLQ && mlqUsesPriority) ||
      (activeStage.isMLFQ && mlfqUsesPriority),
  )
  const showQueueCol = activeStage.isMLQ || activeStage.isMLFQ

  return (
    <div className="skeld-viewport">
      <div className="skeld-starfield" aria-hidden="true" />
      <div className="skeld-nebula" aria-hidden="true" />

      <div className="skeld-shell">
        {/* Compact Cockpit Top Bar */}
        <header className="skeld-cockpit-bar">
          <div className="skeld-brand">
            <div className="skeld-visor-emblem" style={{ borderColor: activeStage.badgeColor }}>
              <CrewAvatar processId={activeStage.crewProcessId} size={34} />
            </div>
            <div>
              <h1 className="skeld-title">THE SKELD // CPU DISPATCH</h1>
              <p className="skeld-subtitle">
                <span className="skeld-pulse-dot" />
                {activeStage.roomName.toUpperCase()} • {activeStage.shortName}
              </p>
            </div>
          </div>

          <div className="skeld-bar-controls">
            <button
              type="button"
              className="skeld-icon-pill"
              onClick={() => {
                const next = !soundEnabled
                setSoundEnabled(next)
                playShipSound('click', next)
              }}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span>{soundEnabled ? 'SFX ON' : 'SFX OFF'}</span>
            </button>
          </div>
        </header>

        {/* Tactical 8-Room Ship Deck Selector (single source of truth, no duplicate dropdown) */}
        <nav className="skeld-deck-nav" aria-label="Select Scheduling Room">
          {SHIP_STAGES.map((stage) => {
            const isActive = stage.id === algorithm
            return (
              <button
                key={stage.id}
                type="button"
                className={`skeld-room-tile${isActive ? ' is-active' : ''}`}
                style={
                  isActive
                    ? { borderColor: stage.badgeColor, boxShadow: `0 4px 0 #050911, 0 0 18px ${stage.badgeColor}33` }
                    : undefined
                }
                onClick={() => handleSelectStage(stage)}
                aria-pressed={isActive}
              >
                <div className="skeld-room-top">
                  <span
                    className="skeld-room-accent"
                    style={{ backgroundColor: stage.badgeColor }}
                  />
                  <span className="skeld-room-name">{stage.roomName}</span>
                  <CrewAvatar processId={stage.crewProcessId} size={18} />
                </div>
                <div className="skeld-room-algo">{stage.shortName}</div>
              </button>
            )
          })}
        </nav>

        {/* Split-Cockpit Workspace */}
        <div className="skeld-workspace">
          {/* Left Console: Crewmate Manifest & Policy Settings */}
          <section className="skeld-console" aria-label="Crewmate Manifest">
            <div className="skeld-console-head">
              <div className="skeld-console-title-group">
                <span
                  className="skeld-led"
                  style={{ backgroundColor: activeStage.badgeColor }}
                  aria-hidden="true"
                />
                <h2 className="skeld-console-title">CREWMATE MANIFEST</h2>
              </div>

              <div className="skeld-mini-actions">
                <button type="button" className="skeld-chip-btn" onClick={handleAddProcess} disabled={rows.length >= 20}>
                  <Plus size={14} /> Add
                </button>
                <button type="button" className="skeld-chip-btn" onClick={handleGenerateSample}>
                  <RotateCcw size={13} /> Sample
                </button>
                <button type="button" className="skeld-chip-btn skeld-chip-danger" onClick={handleClearAll}>
                  <Trash2 size={13} /> Clear
                </button>
              </div>
            </div>

            <p className="skeld-rule-note">{activeStage.description}</p>

            {/* Conditional Algorithm-Specific Controls */}
            {(activeStage.needsQuantum ||
              activeStage.id === 'NPP' ||
              activeStage.id === 'PP' ||
              activeStage.isMLQ ||
              activeStage.isMLFQ) && (
                <div className="skeld-policy-box">
                  {activeStage.needsQuantum && (
                    <div className="ship-field">
                      <label className="ship-label" htmlFor="rr-quantum-input">
                        TIME QUANTUM
                      </label>
                      <input
                        id="rr-quantum-input"
                        type="number"
                        min={1}
                        step={1}
                        className="ship-input"
                        value={quantum}
                        onChange={(e) => { invalidateResults(); setQuantum(e.target.value) }}
                      />
                    </div>
                  )}

                  {(activeStage.id === 'NPP' || activeStage.id === 'PP') && (
                    <div className="ship-field">
                      <label className="ship-label" htmlFor="priority-dir-select">
                        PRIORITY RULE
                      </label>
                      <select
                        id="priority-dir-select"
                        className="ship-select"
                        value={priorityDirection}
                        onChange={(e) => { invalidateResults(); setPriorityDirection(e.target.value as PriorityDirection) }}
                      >
                        <option value="lower-first">Lower number = Higher priority (1 = High)</option>
                        <option value="higher-first">Higher number = Higher priority</option>
                      </select>
                    </div>
                  )}

                  {activeStage.isMLQ && (
                    <MLQConfigPanel
                      queues={mlqQueues}
                      priorityDirection={priorityDirection}
                      interqueuePreemption={mlqPreemption}
                      onChangeCount={handleMlqQueueCount}
                      onChangePriorityDirection={(value) => { invalidateResults(); setPriorityDirection(value) }}
                      onChangePreemption={(value) => { invalidateResults(); setMlqPreemption(value) }}
                      onChangeQueue={(level, patch) => {
                        invalidateResults()
                        setMlqQueues((prev) =>
                          prev.map((q) => (q.level === level ? { ...q, ...patch } : q)),
                        )
                      }}
                    />
                  )}

                  {activeStage.isMLFQ && (
                    <MLFQConfigPanel
                      levels={mlfqLevels}
                      interqueuePreemption={mlfqPreemption}
                      onChangeCount={handleMlfqLevelCount}
                      onChangePreemption={(value) => { invalidateResults(); setMlfqPreemption(value) }}
                      onChangeLevel={(level, patch) => {
                        invalidateResults()
                        setMlfqLevels((prev) =>
                          prev.map((lvl) => (lvl.level === level ? { ...lvl, ...patch } : lvl)),
                        )
                      }}
                    />
                  )}
                </div>
              )}

            <div className="skeld-table-wrap">
              <table className="skeld-table">
                <thead>
                  <tr>
                    <th>CREW</th>
                    <th>AT</th>
                    <th>BT</th>
                    {showQueueCol && (
                      <th>Q (1–{activeStage.isMLQ ? mlqQueues.length : mlfqLevels.length})</th>
                    )}
                    {showPriorityCol && <th>PRIO</th>}
                    <th aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="skeld-proc-cell">
                          <CrewAvatar processId={row.id} size={22} />
                          <strong>P{row.id}</strong>
                        </div>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          className="skeld-num-input"
                          aria-label={`P${row.id} Arrival Time`}
                          value={row.arrival}
                          onChange={(e) => handleRowChange(row.id, 'arrival', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          className="skeld-num-input"
                          aria-label={`P${row.id} Burst Time`}
                          value={row.burst}
                          onChange={(e) => handleRowChange(row.id, 'burst', e.target.value)}
                        />
                      </td>
                      {showQueueCol && (
                        <td>
                          <input
                            type="number"
                            min={1}
                            max={activeStage.isMLQ ? mlqQueues.length : mlfqLevels.length}
                            step={1}
                            className="skeld-num-input"
                            aria-label={`P${row.id} Queue`}
                            value={activeStage.isMLFQ ? '1' : row.queue}
                            disabled={activeStage.isMLFQ}
                            title={activeStage.isMLFQ ? 'MLFQ starts all crewmates in Queue 1' : undefined}
                            onChange={(e) => handleRowChange(row.id, 'queue', e.target.value)}
                          />
                        </td>
                      )}
                      {showPriorityCol && (
                        <td>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            className="skeld-num-input"
                            aria-label={`P${row.id} Priority`}
                            value={row.priority}
                            onChange={(e) => handleRowChange(row.id, 'priority', e.target.value)}
                          />
                        </td>
                      )}
                      <td>
                        <button
                          type="button"
                          className="skeld-del-btn"
                          aria-label={`Remove P${row.id}`}
                          disabled={rows.length <= 1}
                          onClick={() => handleRemoveProcess(row.id)}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="skeld-dispatch-row">
              <button
                type="button"
                className="skeld-btn skeld-btn-dispatch"
                onClick={() => {
                  playShipSound('calculate', soundEnabled)
                  runSchedule()
                }}
              >
                <Play size={15} fill="currentColor" />
                DISPATCH CPU
              </button>

              <button
                type="button"
                className="skeld-btn skeld-btn-emergency"
                onClick={handleRunChampionship}
              >
                <Siren size={16} />
                EMERGENCY MEETING
              </button>
            </div>

            {error && (
              <div className="skeld-error-bar" role="alert">
                {error}
              </div>
            )}
          </section>

          {/* Right Console: Unified Telemetry, Gantt Chart, Queue Tracks & Task Log */}
          {result && <ShipGantt result={result} stage={activeStage} />}
        </div>

        {/* Emergency Meeting — All 8 Algorithms Comparison */}
        {championshipRows && (
          <ShipChampionship
            rows={championshipRows}
            onClose={() => setChampionshipRows(null)}
            onSelectStage={(stage) => handleSelectStage(stage)}
          />
        )}
      </div>
    </div>
  )
}
