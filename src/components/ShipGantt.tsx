import { getCrewColor } from '../data/crew'
import type { GanttSegment, SchedulingEvent, SchedulingResult } from '../types/scheduling'
import type { ShipStage } from '../data/shipStages'
import { CrewAvatar } from './CrewAvatar'

interface ShipGanttProps {
  result: SchedulingResult
  stage: ShipStage
}

function processNum(processId: string | null): number {
  if (!processId) return 1
  const n = Number.parseInt(processId.replace(/\D/g, ''), 10)
  return Number.isNaN(n) || n < 1 ? 1 : n
}

function activeProcessesAtTime(events: readonly SchedulingEvent[], time: number): string[] {
  let latest: SchedulingEvent | undefined
  for (const ev of events) {
    if (ev.timestamp === time) {
      latest = ev
    } else if (ev.timestamp > time) {
      break
    }
  }
  if (!latest) return []

  const list: string[] = []
  const seen = new Set<string>()
  for (const queue of latest.readyQueues) {
    for (const pid of queue.processIds) {
      if (!seen.has(pid)) {
        seen.add(pid)
        list.push(pid)
      }
    }
  }
  if (latest.runningProcessId && !seen.has(latest.runningProcessId)) {
    seen.add(latest.runningProcessId)
    list.push(latest.runningProcessId)
  }
  return list
}

function queueProcessesAtTime(
  events: readonly SchedulingEvent[],
  time: number,
  queueLevel: number,
  seg: GanttSegment,
  isRR: boolean,
): string[] {
  let latest: SchedulingEvent | undefined
  for (const ev of events) {
    if (ev.timestamp === time) {
      latest = ev
    } else if (ev.timestamp > time) {
      break
    }
  }
  if (!latest) return []

  const list: string[] = []
  const seen = new Set<string>()
  const matchingQueues = isRR
    ? latest.readyQueues
    : latest.readyQueues.filter((q) => q.queueLevel === queueLevel)

  for (const q of matchingQueues) {
    for (const pid of q.processIds) {
      if (!seen.has(pid)) {
        seen.add(pid)
        list.push(pid)
      }
    }
  }

  const runningInQueue = !seg.isIdle && (isRR || seg.queueLevel === queueLevel)
  if (runningInQueue && seg.processId && !seen.has(seg.processId)) {
    seen.add(seg.processId)
    list.push(seg.processId)
  }
  return list
}

export function ShipGantt({ result, stage }: ShipGanttProps) {
  // Keep every segment as its own column so repeated/re-evaluated process slices
  // (e.g., P1 | P1 | P1 on arrival-recheck or quantum-expired) each get a distinct column.
  const segments: readonly GanttSegment[] = result.segments
  const isRR = result.algorithm === 'RR'
  const isMultiQueue = result.algorithm === 'MLQ' || result.algorithm === 'MLFQ'
  const showQueueTracks = isRR || isMultiQueue
  const queueLevels = isMultiQueue
    ? result.config.algorithm === 'MLQ'
      ? result.config.queues.map((q) => q.level)
      : result.config.algorithm === 'MLFQ'
        ? result.config.levels.map((l) => l.level)
        : []
    : isRR
      ? [1]
      : []

  const queueSublabel = (level?: number): string => {
    if (!level) return ''
    if (result.config.algorithm === 'MLQ') {
      const q = result.config.queues.find((item) => item.level === level)
      return q ? `Q${level}·${q.policy.algorithm}` : `Q${level}`
    }
    if (result.config.algorithm === 'MLFQ') {
      const l = result.config.levels.find((item) => item.level === level)
      return l ? `Q${level}·${l.policy.algorithm}` : `Q${level}`
    }
    return ''
  }

  const endTime = segments.at(-1)?.endTime ?? 0

  return (
    <section className="skeld-console skeld-telemetry-console" aria-label="Task Telemetry and Gantt Chart">
      <div className="skeld-console-head">
        <div className="skeld-console-title-group">
          <span className="skeld-led skeld-led-green" aria-hidden="true" />
          <h2 className="skeld-console-title">
            TASK TELEMETRY — {stage.shortName}
          </h2>
        </div>
        <span className="skeld-completion-chip">
          {result.processes.length} CREW • TET {result.metrics.observationEndTime}
        </span>
      </div>

      {/* Unified 4-metric HUD Strip */}
      <div className="skeld-hud-grid">
        <div className="skeld-hud-stat">
          <span className="skeld-hud-label">AVG WAITING (AWT)</span>
          <strong className="skeld-hud-value">{result.metrics.averageWaitingTime.toFixed(2)}</strong>
        </div>
        <div className="skeld-hud-stat">
          <span className="skeld-hud-label">AVG TURNAROUND (ATT)</span>
          <strong className="skeld-hud-value">{result.metrics.averageTurnaroundTime.toFixed(2)}</strong>
        </div>
        <div className="skeld-hud-stat">
          <span className="skeld-hud-label">AVG RESPONSE (ART)</span>
          <strong className="skeld-hud-value">{result.metrics.averageResponseTime.toFixed(2)}</strong>
        </div>
        <div className="skeld-hud-stat">
          <span className="skeld-hud-label">CPU UTIL • THRU</span>
          <strong className="skeld-hud-value skeld-hud-cyan">
            {result.metrics.cpuUtilization.toFixed(1)}%
            <small> · {result.metrics.throughput.toFixed(2)}/t</small>
          </strong>
        </div>
      </div>

      {/* Connected Column Gantt Chart (each segment = its own column, hatched idle, ready-queue stacks below ticks) */}
      <div className="skeld-gantt-viewport">
        <div className="skeld-gantt-track" role="img" aria-label="CPU Scheduling Gantt Chart">
          {segments.map((seg, idx) => {
            const color = seg.isIdle ? null : getCrewColor(processNum(seg.processId))
            const isPreempt = seg.boundaryReason === 'preemption' || seg.boundaryReason === 'quantum-expired'
            const isLast = idx === segments.length - 1
            const minWidthPx = Math.max(58, Math.min(140, seg.duration * 26))
            const sub =
              result.config.algorithm === 'RR'
                ? `Q=${result.config.quantum}`
                : queueSublabel(seg.queueLevel)
            const tickProcesses = activeProcessesAtTime(result.events, seg.startTime)

            return (
              <div
                key={seg.segmentId ?? `${seg.processId ?? 'idle'}-${seg.startTime}-${idx}`}
                className="skeld-gantt-col"
                style={{ flexGrow: seg.duration, minWidth: `${minWidthPx}px` }}
                data-gantt-column={seg.isIdle ? 'IDLE' : (seg.processId ?? 'IDLE')}
              >
                <div className="skeld-preempt-slot">
                  {isPreempt && !seg.isIdle && (
                    <span className="skeld-preempt-pill">PREEMPT</span>
                  )}
                </div>

                <div
                  className={`skeld-gantt-block${seg.isIdle ? ' is-idle' : ''}${idx === 0 ? ' is-first' : ''}${isLast ? ' is-last' : ''}`}
                  style={
                    color
                      ? { backgroundColor: color.value, borderBottomColor: color.shade }
                      : undefined
                  }
                  title={
                    seg.isIdle
                      ? `Idle (${seg.startTime}–${seg.endTime})`
                      : `${seg.processId} (${seg.startTime}–${seg.endTime}, burst ${seg.duration})`
                  }
                >
                  {!seg.isIdle && (
                    <CrewAvatar processId={processNum(seg.processId)} size={18} />
                  )}
                  <span className="skeld-gantt-pid">{seg.isIdle ? '' : seg.processId}</span>
                  {sub && !seg.isIdle && <span className="skeld-gantt-sub">{sub}</span>}
                </div>

                {/* Boundary tick + ready-queue stack underneath (like notebook trace) */}
                <div className="skeld-gantt-boundary-row">
                  <div className="skeld-tick-col">
                    <span className="skeld-tick-num">{seg.startTime}</span>
                    {tickProcesses.length > 0 && (
                      <div className="skeld-tick-queue" aria-label={`Ready at ${seg.startTime}`}>
                        {tickProcesses.map((pid) => (
                          <span key={pid}>{pid}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  {isLast && (
                    <div className="skeld-tick-col skeld-tick-end">
                      <span className="skeld-tick-num">{endTime}</span>
                      <span className="skeld-tet-label">↑ TET</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Queue Tracks (RR, MLQ, MLFQ) with per-tick process queues */}
      {showQueueTracks && queueLevels.length > 0 && (
        <div className="skeld-mq-panel">
          <div className="skeld-mq-title">
            {isRR && result.config.algorithm === 'RR'
              ? `RR QUEUE TRACKS (Q=${result.config.quantum})`
              : `${result.algorithm} QUEUE TRACKS`}
          </div>

          <div className="skeld-mq-row">
            <div className="skeld-mq-label">
              <strong>CPU</strong>
              <span>Overall</span>
            </div>
            <div className="skeld-mq-scroll">
              <div className="skeld-mq-track">
                {segments.map((seg, idx) => {
                  const color = seg.isIdle ? null : getCrewColor(processNum(seg.processId))
                  const isLast = idx === segments.length - 1
                  const minWidthPx = Math.max(46, Math.min(120, seg.duration * 22))
                  const tickProcesses = activeProcessesAtTime(result.events, seg.startTime)
                  return (
                    <div
                      key={`cpu-${idx}`}
                      className="skeld-mq-col"
                      style={{ flexGrow: seg.duration, minWidth: `${minWidthPx}px` }}
                    >
                      <div
                        className={`skeld-mq-seg${seg.isIdle ? ' is-idle' : ''}${idx === 0 ? ' is-first' : ''}${isLast ? ' is-last' : ''}`}
                        style={{ backgroundColor: color ? color.value : undefined }}
                      >
                        {seg.isIdle ? '—' : seg.processId}
                      </div>
                      <div className="skeld-gantt-boundary-row">
                        <div className="skeld-tick-col">
                          <span className="skeld-tick-num">{seg.startTime}</span>
                          {tickProcesses.length > 0 && (
                            <div className="skeld-tick-queue">
                              {tickProcesses.map((pid) => (
                                <span key={pid}>{pid}</span>
                              ))}
                            </div>
                          )}
                        </div>
                        {isLast && (
                          <div className="skeld-tick-col skeld-tick-end">
                            <span className="skeld-tick-num">{endTime}</span>
                            <span className="skeld-tet-label">↑ TET</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {queueLevels.map((lvl) => (
            <div key={lvl} className="skeld-mq-row">
              <div className="skeld-mq-label">
                <strong>Queue {lvl}</strong>
                <span>
                  {isRR && result.config.algorithm === 'RR'
                    ? `RR (Q=${result.config.quantum})`
                    : lvl === 1
                      ? 'High'
                      : lvl === queueLevels.length
                        ? 'Low'
                        : 'Mid'}
                </span>
              </div>
              <div className="skeld-mq-scroll">
                <div className="skeld-mq-track">
                  {segments.map((seg, bIdx) => {
                    const activeHere = !seg.isIdle && (isRR || seg.queueLevel === lvl)
                    const color = activeHere ? getCrewColor(processNum(seg.processId)) : null
                    const isLast = bIdx === segments.length - 1
                    const minWidthPx = Math.max(46, Math.min(120, seg.duration * 22))
                    const tickProcesses = queueProcessesAtTime(
                      result.events,
                      seg.startTime,
                      lvl,
                      seg,
                      isRR,
                    )
                    return (
                      <div
                        key={`q${lvl}-${bIdx}`}
                        className="skeld-mq-col"
                        style={{ flexGrow: seg.duration, minWidth: `${minWidthPx}px` }}
                      >
                        <div
                          className={`skeld-mq-seg${activeHere ? '' : ' is-idle'}${bIdx === 0 ? ' is-first' : ''}${isLast ? ' is-last' : ''}`}
                          style={{ backgroundColor: color ? color.value : undefined }}
                        >
                          {activeHere ? seg.processId : '—'}
                        </div>
                        <div className="skeld-gantt-boundary-row">
                          <div className="skeld-tick-col">
                            <span className="skeld-tick-num">{seg.startTime}</span>
                            {tickProcesses.length > 0 && (
                              <div className="skeld-tick-queue">
                                {tickProcesses.map((pid) => (
                                  <span key={pid}>{pid}</span>
                                ))}
                              </div>
                            )}
                          </div>
                          {isLast && (
                            <div className="skeld-tick-col skeld-tick-end">
                              <span className="skeld-tick-num">{endTime}</span>
                              <span className="skeld-tet-label">↑ TET</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Crewmate Task Log Table */}
      <div className="skeld-table-wrap">
        <table className="skeld-table">
          <thead>
            <tr>
              <th>CREW</th>
              <th>AT</th>
              <th>BT</th>
              <th>CT</th>
              <th>TAT</th>
              <th>WT</th>
              <th>RT</th>
            </tr>
          </thead>
          <tbody>
            {result.processes.map((proc) => (
              <tr key={proc.id}>
                <td>
                  <div className="skeld-proc-cell">
                    <CrewAvatar processId={processNum(proc.id)} size={20} />
                    <strong>{proc.id}</strong>
                  </div>
                </td>
                <td>{proc.arrivalTime}</td>
                <td>{proc.burstTime}</td>
                <td>{proc.completionTime}</td>
                <td>{proc.turnaroundTime}</td>
                <td>{proc.waitingTime}</td>
                <td>{proc.responseTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
