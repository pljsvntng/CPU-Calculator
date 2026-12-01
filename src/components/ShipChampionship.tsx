import { CrewAvatar } from './CrewAvatar'
import type { SchedulingResult } from '../types/scheduling'
import type { ShipStage } from '../data/shipStages'

export interface ChampionshipRow {
  stage: ShipStage
  result: SchedulingResult
}

interface ShipChampionshipProps {
  rows: ChampionshipRow[]
  onClose: () => void
  onSelectStage: (stage: ShipStage) => void
}

export function ShipChampionship({ rows, onClose, onSelectStage }: ShipChampionshipProps) {
  const sorted = [...rows].sort(
    (a, b) =>
      a.result.metrics.averageWaitingTime - b.result.metrics.averageWaitingTime ||
      a.result.metrics.averageTurnaroundTime - b.result.metrics.averageTurnaroundTime,
  )

  const minWt = sorted[0]?.result.metrics.averageWaitingTime ?? 0
  const maxWt = sorted.at(-1)?.result.metrics.averageWaitingTime ?? 1

  const efficiencyPct = (wt: number) => {
    if (maxWt <= minWt) return 100
    const normalized = 1 - (wt - minWt) / (maxWt - minWt)
    return Math.round(28 + normalized * 72)
  }

  const rankBadge = (idx: number) => {
    if (idx === 0) return '👑 #1'
    if (idx === 1) return '🥈 #2'
    if (idx === 2) return '🥉 #3'
    return `#${idx + 1}`
  }

  return (
    <section className="skeld-console skeld-meeting-panel" aria-label="Emergency Meeting — All 8 Algorithms Comparison">
      <div className="skeld-console-head">
        <div className="skeld-console-title-group">
          <span className="skeld-led skeld-led-red" aria-hidden="true" />
          <h2 className="skeld-console-title">EMERGENCY MEETING — ALL 8 ALGORITHMS RANKED</h2>
        </div>
        <button type="button" className="skeld-btn skeld-btn-ghost skeld-btn-sm" onClick={onClose}>
          DISMISS
        </button>
      </div>

      <div className="skeld-table-wrap">
        <table className="skeld-table skeld-meeting-table">
          <thead>
            <tr>
              <th>RANK</th>
              <th>ROOM &amp; ALGORITHM</th>
              <th>AVG WT</th>
              <th>AVG TAT</th>
              <th>AVG RT</th>
              <th>UTIL • THRU</th>
              <th>EFFICIENCY</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((entry, idx) => {
              const eff = efficiencyPct(entry.result.metrics.averageWaitingTime)
              return (
                <tr key={entry.stage.id} className={idx === 0 ? 'is-winner' : undefined}>
                  <td className="skeld-rank-cell">{rankBadge(idx)}</td>
                  <td>
                    <button
                      type="button"
                      className="skeld-stage-link"
                      onClick={() => onSelectStage(entry.stage)}
                    >
                      <CrewAvatar processId={entry.stage.crewProcessId} size={18} />
                      <span
                        className="skeld-room-dot"
                        style={{ backgroundColor: entry.stage.badgeColor }}
                      />
                      <strong>{entry.stage.shortName}</strong>
                      <span className="skeld-muted-room">({entry.stage.roomName})</span>
                    </button>
                  </td>
                  <td>{entry.result.metrics.averageWaitingTime.toFixed(2)}</td>
                  <td>{entry.result.metrics.averageTurnaroundTime.toFixed(2)}</td>
                  <td>{entry.result.metrics.averageResponseTime.toFixed(2)}</td>
                  <td>
                    {entry.result.metrics.cpuUtilization.toFixed(1)}% ·{' '}
                    {entry.result.metrics.throughput.toFixed(2)}/t
                  </td>
                  <td>
                    <div className="skeld-eff-track" title={`${eff}% relative efficiency`}>
                      <div className="skeld-eff-fill" style={{ width: `${eff}%` }} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
