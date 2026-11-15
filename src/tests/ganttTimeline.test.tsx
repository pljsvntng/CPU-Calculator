import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { schedule } from '../engine/scheduler'
import type { GanttSegment, SchedulingResult } from '../types/scheduling'
import { executionTimeline, executionWindow } from '../utils/ganttTimeline'
import { SchedulingGanttChart } from '../components/gantt/SchedulingGanttChart'
import { buildGanttSvg } from '../utils/ganttExport'
import { ComparisonOverview } from '../components/comparison/ComparisonOverview'

const run = (burstTime = 4, arrivalTime = 0) => schedule([{ id: 'P1', arrivalTime, burstTime, originalInputOrder: 0 }], { algorithm: 'FCFS' })
const cells = (r: SchedulingResult) => { const model = executionTimeline(r); return model.slice(0, model.count) }
const referenceSlices = [
  ['P3', 0, 2], ['P5', 2, 4], ['P5', 4, 5], ['P2', 5, 6], ['P2', 6, 7],
  ['P4', 7, 9], ['P4', 9, 11], ['P1', 11, 13], ['P3', 13, 18],
] as const
const reference = () => {
  const result = schedule([2, 2, 7, 4, 3].map((burstTime, i) => ({ id: `P${i + 1}`, burstTime, arrivalTime: 0, originalInputOrder: i })), { algorithm: 'FCFS' })
  return { ...result, segments: referenceSlices.map(([processId, startTime, endTime]) => ({ processId, startTime, endTime, duration: endTime - startTime, isIdle: false })) }
}
const markers = (root: Element | Document) => [...root.querySelectorAll('[data-time-marker]')].map(e => Number(e.getAttribute('data-time-marker')))
const fractional = (ranges: [number, number][]) => {
  const r = run(), burstTime = ranges.at(-1)![1]
  return { ...r, processes: [{ ...r.processes[0], burstTime }], segments: ranges.map(([startTime, endTime]): GanttSegment => ({ processId: 'P1', startTime, endTime, duration: endTime - startTime, isIdle: false })), metrics: { ...r.metrics, observationEndTime: burstTime } }
}

describe('original execution-slice visualization', () => {
  it('matches the teacher reference: nine blocks, ten exact timestamps, order, colors and proportional widths', () => {
    const result = reference(), before = structuredClone(result)
    const { container } = render(<SchedulingGanttChart result={result} />)
    const blocks = [...container.querySelectorAll('[data-gantt-segment]')]
    expect(blocks.map(e => [e.getAttribute('data-process'), Number(e.getAttribute('data-start')), Number(e.getAttribute('data-end'))])).toEqual(referenceSlices)
    expect(markers(container)).toEqual([0, 2, 4, 5, 6, 7, 9, 11, 13, 18])
    const widths = blocks.map(e => Number(e.querySelector('.segment-block')!.getAttribute('width')))
    widths.forEach((width, i) => expect(width / widths[0]).toBeCloseTo((referenceSlices[i][2] - referenceSlices[i][1]) / 2))
    for (const e of container.querySelectorAll('[data-time-marker]')) {
      const time = Number(e.getAttribute('data-time-marker'))
      const left = blocks.find(b => Number(b.getAttribute('data-start')) === time)
      const last = blocks.at(-1)!.querySelector('.segment-block')!
      const expected = left ? Number(left.querySelector('.segment-block')!.getAttribute('x')) : Number(last.getAttribute('x')) + Number(last.getAttribute('width'))
      expect(Number(e.querySelector('text')!.getAttribute('x'))).toBeCloseTo(expected)
    }
    expect(blocks[1].querySelector('rect')!.getAttribute('fill')).toBe(blocks[2].querySelector('rect')!.getAttribute('fill'))
    expect(result).toEqual(before)
  })

  it('exports the same nine slices and ten timestamps without inserted integer ticks', () => {
    const doc = new DOMParser().parseFromString(buildGanttSvg(reference(), 1400), 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.querySelectorAll('[data-execution-block]')).toHaveLength(9)
    expect(markers(doc)).toEqual([0, 2, 4, 5, 6, 7, 9, 11, 13, 18])
    expect([...doc.querySelectorAll('[data-execution-block] title')].map(e => e.textContent)).toEqual(referenceSlices.map(([id, start, end]) => `${id}: ${start}–${end}; duration ${end - start}`))
  })

  it('renders one FCFS burst as one block in the chart and comparison overview', () => {
    const result = run(), { container } = render(<><SchedulingGanttChart result={result} /><ComparisonOverview result={result} domainEnd={4} /></>)
    expect(container.querySelectorAll('[data-gantt-segment]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-execution-block]')).toHaveLength(1)
    expect(markers(screen.getByRole('group', { name: 'FCFS Gantt chart' }))).toEqual([0, 4])
    expect(cells(result)[0].remainingAfter).toBe(0)
  })

  it('preserves consecutive RR quantum slices even when only one process is ready', () => {
    const result = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 5, originalInputOrder: 0 }], { algorithm: 'RR', quantum: 2 })
    const { container } = render(<SchedulingGanttChart result={result} />)
    expect(cells(result).map(s => [s.startTime, s.endTime, s.remainingAfter])).toEqual([[0, 2, 3], [2, 4, 1], [4, 5, 0]])
    expect(container.querySelectorAll('[data-gantt-segment]')).toHaveLength(3)
    expect(markers(container)).toEqual([0, 2, 4, 5])
    expect(result.events.filter(e => e.type === 'process-selected')).toHaveLength(3)
  })

  it('keeps preemptive priority dispatch boundaries and arrival decisions that retain the running process', () => {
    const result = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 8, priority: 3, originalInputOrder: 0 }, { id: 'P2', arrivalTime: 2, burstTime: 2, priority: 1, originalInputOrder: 1 }], { algorithm: 'PP' })
    expect(cells(result).map(s => [s.processId, s.startTime, s.endTime])).toEqual([['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 10]])
    const uninterrupted = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 4, originalInputOrder: 0 }, { id: 'P2', arrivalTime: 1, burstTime: 8, originalInputOrder: 1 }], { algorithm: 'SRTF' })
    expect(cells(uninterrupted).map(s => [s.startTime, s.endTime])).toEqual([[0, 1], [1, 4], [4, 12]])
    expect(uninterrupted.segments[0].dispatchId).toBe(uninterrupted.segments[1].dispatchId)
  })

  it('preserves idle intervals and exact fractional boundaries without inserting integer ticks', () => {
    expect(cells(run(2, 3)).map(s => [s.processId, s.startTime, s.endTime])).toEqual([[null, 0, 3], ['P1', 3, 5]])
    const result = fractional([[0, 0], [0, 0.3], [0.3, 1.2], [1.2, 2.5]])
    expect(cells(result).map(s => [s.startTime, s.endTime, s.duration, s.remainingAfter])).toEqual([[0, 0.3, 0.3, 2.2], [0.3, 1.2, 0.9, 1.3], [1.2, 2.5, 1.3, 0]])
    expect(cells(result).map(s => s.sourceIndex)).toEqual([1, 2, 3])
    expect(() => run(2.5)).toThrow(/integer/)
  })

  it('keeps every fractional timestamp legible at its actual coordinate when fitting and zooming out on mobile', () => {
    const { container } = render(<SchedulingGanttChart result={fractional([[0, 0.001], [0.001, 0.0011], [0.0011, 0.002]])} />)
    const scroller = container.querySelector('.gantt-scroll')!
    Object.defineProperty(scroller, 'clientWidth', { value: 320 })
    fireEvent.click(screen.getByRole('button', { name: 'Fit to Screen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom Out' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom Out' }))
    const labels = [...container.querySelectorAll('.gantt-axis text')]
    expect(labels.map(e => e.textContent)).toEqual(['0', '0.001', '0.0011', '0.002'])
    labels.slice(1).forEach((label, index) => {
      const previous = labels[index]
      expect(Number(label.getAttribute('x')) - Number(previous.getAttribute('x'))).toBeGreaterThan(((label.textContent!.length + previous.textContent!.length) * 7.4) / 2 + 12)
    })
  })

  it('keeps long absolute timestamps readable near the maximum supported CPU time', () => {
    const result = schedule([{ id: 'P1', arrivalTime: Number.MAX_SAFE_INTEGER - 3, burstTime: 3, originalInputOrder: 0 }], { algorithm: 'RR', quantum: 1 })
    const { container } = render(<SchedulingGanttChart result={result} />)
    fireEvent.change(screen.getByLabelText('Inspect interval'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fit to Screen' }))
    const labels = [...container.querySelectorAll('.gantt-axis text')]
    expect(labels).toHaveLength(4)
    labels.slice(1).forEach((label, index) => expect(Number(label.getAttribute('x')) - Number(labels[index].getAttribute('x'))).toBeGreaterThan(16 * 7.4 + 12))
    expect(labels.at(-1)).toHaveTextContent(String(Number.MAX_SAFE_INTEGER))
  })

  it('projects every MLFQ slice into one queue and shares all CPU boundary coordinates', () => {
    const result = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 12, originalInputOrder: 0 }, { id: 'P2', arrivalTime: 8, burstTime: 1, originalInputOrder: 1 }], { algorithm: 'MLFQ', levels: [{ level: 1, policy: { algorithm: 'RR', quantum: 2 } }, { level: 2, policy: { algorithm: 'RR', quantum: 4 } }, { level: 3, policy: { algorithm: 'FCFS' } }] })
    const before = structuredClone(result), { container } = render(<SchedulingGanttChart result={result} />)
    const cpu = screen.getByRole('group', { name: 'MLFQ Gantt chart' })
    for (const slice of cells(result)) {
      const projected = container.querySelectorAll(`[data-queue-interval][data-start="${slice.startTime}"]`)
      expect(projected).toHaveLength(1)
      expect(projected[0]).toHaveAttribute('data-queue-interval', String(slice.queueLevel))
      expect(projected[0]).toHaveAttribute('data-end', String(slice.endTime))
      expect(projected[0].querySelector('rect')!.getAttribute('x')).toBe(cpu.querySelector(`[data-gantt-segment="${slice.index}"] .segment-block`)!.getAttribute('x'))
    }
    for (const queue of container.querySelectorAll('.queue-timeline')) {
      expect(markers(queue)).toEqual(markers(cpu))
      expect([...queue.querySelectorAll('.gantt-axis text')].map(e => e.getAttribute('x'))).toEqual([...cpu.querySelectorAll('.gantt-axis text')].map(e => e.getAttribute('x')))
    }
    fireEvent.change(screen.getByLabelText('Seek simulation time'), { target: { value: '8.5' } })
    expect(container.querySelectorAll('.active-segment')).toHaveLength(1)
    expect(container.querySelector('.active-segment')).toHaveAttribute('data-process', 'P2')
    expect(result).toEqual(before)
  })

  it('renders and exports a million-unit burst as one original slice', () => {
    const result = run(1_000_000), timeline = executionTimeline(result)
    expect(timeline.count).toBe(1)
    expect(timeline.at(0)).toMatchObject({ startTime: 0, endTime: 1_000_000, remainingAfter: 0 })
    expect(timeline.at(-1)).toBeUndefined()
    expect(timeline.at(1)).toBeUndefined()
    const { container } = render(<SchedulingGanttChart result={result} />)
    expect(container.querySelectorAll('[data-gantt-segment]')).toHaveLength(1)
    expect(markers(container)).toEqual([0, 1_000_000])
    expect(buildGanttSvg(result)).toContain('P1: 0–1000000; duration 1000000')
  })

  it('navigates dense schedules through original-slice windows and follows playback back to the first window', () => {
    const result = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 2100, originalInputOrder: 0 }], { algorithm: 'RR', quantum: 1 })
    const timeline = executionTimeline(result), { container } = render(<SchedulingGanttChart result={result} />)
    expect(executionWindow(timeline, 1)).toMatchObject({ first: 2048, last: 2100, startTime: 2048, endTime: 2100 })
    fireEvent.change(screen.getByLabelText('Inspect interval'), { target: { value: '2100' } })
    expect(container.querySelector('[data-gantt-segment="2099"]')).toHaveAttribute('data-end', '2100')
    expect(screen.getByRole('group', { name: 'Timeline time window' })).toHaveTextContent('2,100 execution / idle intervals')
    fireEvent.click(screen.getByRole('button', { name: 'Previous window' }))
    expect(container.querySelector('[data-gantt-segment="0"]')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Inspect interval'), { target: { value: '2100' } })
    fireEvent.change(screen.getByLabelText('Seek simulation time'), { target: { value: '1' } })
    expect(container.querySelector('[data-gantt-segment="1"]')).toBeInTheDocument()
  })

  it('windows extreme duration ratios without compressing or subdividing either interval', () => {
    const result = run(1, 1_000_000), { container } = render(<SchedulingGanttChart result={result} />)
    expect(executionTimeline(result).count).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Next window' }))
    expect(container.querySelector('[data-gantt-segment="1"]')).toHaveAttribute('data-start', '1000000')
    expect(within(screen.getByRole('region', { name: 'Interval details' })).getByText('P1')).toBeInTheDocument()
    expect(Number(container.querySelector('.segment-block')!.getAttribute('width'))).toBeGreaterThan(56)
  })

  it('wraps dense SVG exports only between slices, preserving every quantum and timestamp label', () => {
    const result = schedule([{ id: 'P1', arrivalTime: 0, burstTime: 600, originalInputOrder: 0 }], { algorithm: 'RR', quantum: 1 })
    const doc = new DOMParser().parseFromString(buildGanttSvg(result), 'image/svg+xml')
    expect(doc.querySelectorAll('[data-execution-block]')).toHaveLength(600)
    expect(doc.querySelector('[data-execution-block="599"] title')?.textContent).toContain('599–600')
    expect(doc.querySelectorAll('[data-time-marker] text').length).toBe(doc.querySelectorAll('[data-time-marker]').length)
    const widths = [...doc.querySelectorAll('[data-execution-block] > rect:first-of-type')].map(e => Number(e.getAttribute('width')))
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(64)
  })

  it('applies export limits to slice count rather than elapsed CPU time', () => {
    const result = run(), segment = result.segments[0]
    result.segments = Array.from({ length: 20001 }, (_, index) => ({ ...segment, startTime: index, endTime: index + 1, duration: 1 }))
    expect(() => buildGanttSvg(result)).toThrow('20,000 execution intervals')
  })
})
