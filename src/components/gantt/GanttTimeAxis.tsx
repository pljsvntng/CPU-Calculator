import { memo } from 'react'
import { GANTT_Y } from '../../utils/ganttScale'
export const GanttTimeAxis = memo(function GanttTimeAxis({ times, x, blockBottom = GANTT_Y + 70 }: {
  times: number[]; x: (time: number) => number; blockBottom?: number
}) {
  return <g className="gantt-axis" aria-label="Time axis">
    {times.map(time => <g key={time} data-time-marker={time}>
      <title>Time {time}</title><line x1={x(time)} x2={x(time)} y1={blockBottom} y2={blockBottom + 9} stroke="#bcc9db" />
      <text x={x(time)} y={blockBottom + 30} textAnchor="middle" fill="#e2e8f0" fontFamily="monospace" fontSize={12}>{time}</text>
    </g>)}
  </g>
})
