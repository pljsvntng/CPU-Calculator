import { processColor } from './simulationView'
import { executionTimeline, segmentRanges } from './ganttTimeline'
import type { SchedulingResult } from '../types/scheduling'
import { jsPDF } from 'jspdf'
import { resultCalculationText } from './resultFormatting'
import { comparisonMetrics } from './comparisonEngine'
export function buildReport(results: SchedulingResult[], generated = new Date()) {
  if (!results.length) throw new Error('Calculate a successful result first.')
  if (results.length > 8 || results.reduce((sum,r)=>sum+r.segments.length,0)>2000) throw new Error('PDF reports support up to eight results and 2,000 total intervals. Export CSV or SVG for larger schedules.')
  const workload = (r: SchedulingResult) => JSON.stringify(r.processes.map(p=>[p.id,p.arrivalTime,p.burstTime,p.originalInputOrder]))
  if (results.some(r=>workload(r)!==workload(results[0]))) throw new Error('A comparison report requires the same process workload for every algorithm.')
  const doc = new jsPDF(), width = 178
  let y = 22
  const line = (text: string, size = 10) => {
    doc.setFontSize(size)
    const lines: string[] = doc.splitTextToSize(text.replaceAll('−', '-').replaceAll('Σ', 'sum').replaceAll('×', 'x').replaceAll('≈', '~').replaceAll('–', '-').replaceAll('·', '/'), width)
    for (const value of lines) { if (y > 276) { doc.addPage(); y = 22 } doc.text(value, 16, y); y += size * 0.5 + 2 }
  }
  line('CPU Scheduling Lab / Mission Report', 18)
  line(`Generated: ${generated.toLocaleString('en-PH', { timeZone: 'Asia/Manila' })} Asia/Manila`)
  line('CPU-only model. Observation starts at 0. Context-switch overhead excluded. No context-switch count is reported.')
  if (results.length > 1) {
    line('SCHEDULING PERFORMANCE REPORT', 14)
    const tableRow = (values: string[]) => {
      doc.setFontSize(8)
      const cells = values.map(value => doc.splitTextToSize(value, 23) as string[])
      const height = Math.max(...cells.map(c=>c.length)) * 4 + 3
      if (y + height > 276) { doc.addPage(); y = 22 }
      cells.forEach((cell,i)=>doc.text(cell,16+i*25,y)); y += height
    }
    tableRow(['Algorithm','Avg WT','Avg TT','Avg RT','CPU %','Throughput','Makespan'])
    results.forEach(r=>tableRow([r.algorithm,...comparisonMetrics.map(m=>r.metrics[m[0]].toFixed(4))]))
    for (const [metric, label, unit] of comparisonMetrics) {
      if (y + 12 + results.length * 16 > 276) { doc.addPage(); y = 22 }
      line(`${label} (${unit})`, 12)
      const max = Math.max(...results.map(r => r.metrics[metric]), 1)
      for (const r of results) { if (y > 266) { doc.addPage(); y = 22 } line(`${r.algorithm}: ${r.metrics[metric].toFixed(4)}`); doc.setFillColor(37, 99, 235); doc.rect(16, y, 160 * r.metrics[metric] / max, 3, 'F'); y += 8 }
    }
  }
  for (const [index, r] of results.entries()) {
    if (index > 0 || results.length > 1) { doc.addPage(); y = 22 }
    line(`${r.algorithm} / Inputs and configuration`, 16)
    line(`Configuration: ${JSON.stringify(r.config)}`)
    const inputHeader = 'Process | AT | BT | priority | initial queue'
    if (y > 245) { doc.addPage(); y = 22 }
    line(inputHeader)
    r.processes.forEach(p => {
      if (y > 245) { doc.addPage(); y = 22; line(inputHeader) }
      line(`${p.id} | ${p.arrivalTime} | ${p.burstTime} | ${p.priority ?? '-'} | ${p.queueLevel ?? '-'}`)
    })
    line('Gantt chart / original execution slices', 14)
    line('Block widths show duration; timestamps mark actual slice boundaries. Queue membership is retained.', 9)
    const timeline = executionTimeline(r), slices = timeline.slice(0, timeline.count)
    const minimumCell = Math.max(24, String(r.metrics.observationEndTime).length * 1.8 + 4)
    for (const range of segmentRanges(slices, 2000, width / minimumCell)) {
      if (y > 250) { doc.addPage(); y = 22 }
      const span = range.endTime - range.startTime
      const x = (time: number) => 16 + (time - range.startTime) / span * width
      const row = slices.slice(range.first, range.last)
      row.forEach(s => {
        doc.setDrawColor(100)
        const color = s.isIdle ? '#68758a' : processColor(s.processId!).value
        const tint = (offset: number) => Math.round((parseInt(color.slice(offset, offset + 2), 16) + 255) / 2)
        doc.setFillColor(tint(1), tint(3), tint(5))
        const left = x(s.startTime), blockWidth = s.duration / span * width
        doc.rect(left, y, blockWidth, 15, 'FD')
        doc.setFontSize(8)
        doc.text(`${s.processId ?? 'IDLE'}${s.queueLevel ? ` Q${s.queueLevel}` : ''}`, left + blockWidth / 2, y + 9, { align: 'center' })
      })
      for (const time of new Set(row.flatMap(s => [s.startTime, s.endTime]))) {
        doc.line(x(time), y + 15, x(time), y + 17)
        doc.text(String(time), x(time), y + 21, { align: 'center' })
      }
      y += 29
    }
    line('Complete results and mathematical solutions', 14)
    for (const text of resultCalculationText(r).split('\n')) line(text)
    line('Assumptions: arrival then input-order dispatch ties; equal running priority/remaining-time ties retain the running process. RR admits boundary arrivals before requeue. Queue policies and interruption behavior are defined by the configuration above.')
  }
  return doc
}
export function downloadReport(results: SchedulingResult[]) { buildReport(results).save('cpu-mission-report.pdf') }
