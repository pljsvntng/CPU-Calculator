import type { SchedulingResult } from '../types/scheduling'
import { GANTT_HEIGHT, GANTT_Y, ganttScale } from './ganttScale'
import { executionTimeline, MIN_SEGMENT_PIXELS, segmentRanges } from './ganttTimeline'
import { processColor } from './simulationView'

const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!)
export const MAX_EXPORT_SEGMENTS = 20_000
/** Wrap only at original execution boundaries; never split or merge a slice. */
export function buildGanttSvg(result: SchedulingResult, requestedWidth = 1200, sharedEnd = result.metrics.observationEndTime) {
  const timeline = executionTimeline(result), end = Math.max(sharedEnd, result.metrics.observationEndTime)
  if (timeline.count > MAX_EXPORT_SEGMENTS) throw new Error('SVG/PNG exports support up to 20,000 execution intervals. The interactive timeline and interval navigator still provide the complete schedule.')
  const minimumCell = Math.max(MIN_SEGMENT_PIXELS, String(end).length * 8 + 16, result.segments.reduce((max, s) => Math.max(max, String(s.startTime).length * 8 + 16, String(s.endTime).length * 8 + 16), 0), ...result.processes.map(p => p.id.length * 8 + 20))
  const width = Math.max(400, Math.min(16_000, requestedWidth))
  const cells = timeline.slice(0, timeline.count)
  const padding = Math.max(38, String(end).length * 3.7 + 10) * 2
  const ranges = segmentRanges(cells, MAX_EXPORT_SEGMENTS, (width - padding) / minimumCell)
  const rows = Math.max(1, ranges.length)
  const strips = ranges.map((range, row) => {
    const { startTime: from, endTime: to, minimumDuration } = range
    const domainEnd = ranges.length === 1 && (end - from) / minimumDuration * minimumCell <= width - padding ? end : to
    const scale = ganttScale(from, domainEnd, width)
    const rowCells = cells.slice(range.first, range.last)
    const boundaries = [...new Set(rowCells.flatMap(cell => [cell.startTime, cell.endTime]))]
    const blocks = rowCells.map(cell => {
      const x = scale.x(cell.startTime), blockWidth = scale.durationWidth(cell.duration), id = cell.processId ?? 'IDLE'
      return `<g data-execution-block="${cell.index}"${cell.queueLevel === undefined ? '' : ` data-queue-level="${cell.queueLevel}"`}><title>${escape(id)}: ${cell.startTime}–${cell.endTime}; duration ${cell.duration}${cell.queueLevel ? `; queue ${cell.queueLevel}` : ''}</title><rect x="${x}" y="${GANTT_Y}" width="${blockWidth}" height="70" fill="${cell.isIdle ? '#68758a' : processColor(id).value}" stroke="#0b1220" stroke-width="1"/>${blockWidth >= 36 ? `<rect x="${x + blockWidth / 2 - Math.min(33, blockWidth / 2 - 3)}" y="${GANTT_Y + 23}" width="${Math.min(66, blockWidth - 6)}" height="24" rx="3" fill="#f8fafc"/><text x="${x + blockWidth / 2}" y="${GANTT_Y + 39}" text-anchor="middle" fill="#0f172a" font-size="12">${escape(id)}</text>` : ''}</g>`
    }).join('')
    const ticks = boundaries.map(time => `<g data-time-marker="${time}"><title>Time ${time}</title><line x1="${scale.x(time)}" x2="${scale.x(time)}" y1="${GANTT_Y + 70}" y2="${GANTT_Y + 79}" stroke="#bcc9db"/><text x="${scale.x(time)}" y="${GANTT_Y + 100}" text-anchor="middle" font-size="12">${time}</text></g>`).join('')
    return `<g transform="translate(0 ${row * GANTT_HEIGHT})"><text x="38" y="27" font-size="16" font-weight="bold">CPU EXECUTION TIMELINE · ${result.algorithm}</text><text x="38" y="51" fill="#bcc9db" font-size="12">${from}–${to} CPU units · original execution slices · row ${row + 1}/${rows}</text>${blocks}${ticks}<text x="38" y="218" fill="#bcc9db" font-size="10">CPU Scheduling Lab · Full schedule · idle = gray</text></g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${GANTT_HEIGHT * rows}" viewBox="0 0 ${width} ${GANTT_HEIGHT * rows}" role="img"><title>${result.algorithm} CPU execution timeline</title><desc>Original execution and idle slices with exact boundary timestamps. Long timelines wrap only between slices.</desc><rect width="100%" height="100%" fill="#101827"/><g font-family="monospace" fill="#f8fafc">${strips}</g></svg>`
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = filename
  document.body.append(link); link.click(); link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Rasterize the actual standalone SVG; no external assets or placeholder image. */
export async function ganttPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('The chart image could not be rendered.')); image.src = url })
    if (image.naturalWidth * image.naturalHeight > 32_000_000) throw new Error('This chart exceeds the PNG pixel limit. Export SVG instead for the complete timeline.')
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('PNG export needs browser canvas support. SVG export is also available.')
    context.drawImage(image, 0, 0)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The PNG could not be encoded.')), 'image/png'))
  } finally { URL.revokeObjectURL(url) }
}

export async function exportGantt(result: SchedulingResult, type: 'svg' | 'png', width: number) {
  const svg = buildGanttSvg(result, width)
  const blob = type === 'svg' ? new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }) : await ganttPng(svg)
  downloadBlob(blob, `${result.algorithm.toLowerCase()}-cpu-timeline.${type}`)
}
