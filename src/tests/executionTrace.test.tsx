import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { schedule } from '../engine/scheduler'
import type { SchedulingConfig } from '../types/scheduling'
import { SchedulingGanttChart } from '../components/gantt/SchedulingGanttChart'
import { executionTraceCases } from './fixtures/executionTraceCases'
import { workload } from './fixtures/lectureExamples'

describe('all eight algorithms preserve actual decision and dispatch slices', () => {
  it.each(executionTraceCases)('$algorithm returns and renders the expected trace without changing arithmetic', fixture => {
    const before = structuredClone(fixture)
    const result = schedule(fixture.processes, fixture.config)
    expect(result.segments.map(s => [s.processId, s.startTime, s.endTime, ...(s.queueLevel === undefined ? [] : [s.queueLevel])])).toEqual(fixture.slices)
    expect(result.processes.map(p => [p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime])).toEqual(fixture.timings)
    expect(result.metrics.averageTurnaroundTime).toBe(fixture.timings.reduce((n, p) => n + p[1], 0) / fixture.timings.length)
    expect(result.metrics.averageWaitingTime).toBe(fixture.timings.reduce((n, p) => n + p[2], 0) / fixture.timings.length)
    expect(result.metrics.averageResponseTime).toBe(fixture.timings.reduce((n, p) => n + p[3], 0) / fixture.timings.length)
    expect(new Set(result.segments.map(s => s.segmentId)).size).toBe(result.segments.length)
    for (const process of result.processes) expect(process.executionHistory).toEqual(result.segments.filter(s => s.processId === process.id))
    result.segments.forEach(s => {
      expect(s.segmentId).toMatch(/^segment-\d+$/)
      expect(s.boundaryReason).toBeTruthy()
      if (s.isIdle) expect(s.dispatchId).toBeNull()
      else expect(s.dispatchId).toBeGreaterThan(0)
    })
    const { container } = render(<SchedulingGanttChart result={result} />)
    const cpu = screen.getByRole('group', { name: `${fixture.algorithm} Gantt chart` })
    const blocks = [...cpu.querySelectorAll('[data-gantt-segment]')]
    expect(blocks.map(e => e.getAttribute('data-segment-id'))).toEqual(result.segments.map(s => s.segmentId))
    expect(blocks.map(e => [e.getAttribute('data-process'), Number(e.getAttribute('data-start')), Number(e.getAttribute('data-end'))])).toEqual(fixture.slices.map(([id, start, end]) => [id ?? 'IDLE', start, end]))
    expect([...cpu.querySelectorAll('[data-time-marker]')].map(e => Number(e.getAttribute('data-time-marker')))).toEqual([...new Set(fixture.slices.flatMap(([, start, end]) => [start, end]))])
    const widths = blocks.map(e => Number(e.querySelector('.segment-block')!.getAttribute('width')))
    result.segments.forEach((s, i) => expect(widths[i] / s.duration).toBeCloseTo(widths[0] / result.segments[0].duration))
    if (fixture.algorithm === 'MLFQ') {
      result.segments.filter(s => !s.isIdle).forEach(s => {
        const projection = container.querySelectorAll(`[data-queue-interval][data-segment-id="${s.segmentId}"]`)
        expect(projection).toHaveLength(1)
        expect(projection[0]).toHaveAttribute('data-queue-interval', String(s.queueLevel))
      })
    }
    expect(fixture).toEqual(before)
  })

  it.each(['SRTF', 'PP'] as const)('%s retains a decision boundary without fabricating a redispatch or a preemption', algorithm => {
    const result = schedule(workload([0, 2, 2], [6, 8, 9], [1, 1, 2]), { algorithm })
    const [first, continued] = result.segments
    expect(first).toMatchObject({ processId: 'P1', startTime: 0, endTime: 2, boundaryReason: 'arrival-recheck' })
    expect(continued).toMatchObject({ processId: 'P1', startTime: 2, endTime: 6, boundaryReason: 'completion' })
    expect(first.segmentId).not.toBe(continued.segmentId)
    expect(first.dispatchId).toBe(continued.dispatchId)
    expect(result.events.filter(e => e.type === 'process-selected' && e.processId === 'P1')).toHaveLength(1)
    expect(result.events.filter(e => e.type === 'process-preempted')).toHaveLength(0)
    expect(result.segments.every(s => s.endTime > s.startTime)).toBe(true)
    const { container } = render(<SchedulingGanttChart result={result} />)
    fireEvent.change(screen.getByLabelText('Seek simulation time'), { target: { value: '3' } })
    expect(container.querySelectorAll('.active-segment')).toHaveLength(1)
    expect(container.querySelector('.active-segment')).toHaveAttribute('data-segment-id', continued.segmentId)
    expect(screen.getByRole('region', { name: 'MISSION STATUS' })).toHaveTextContent('CPU RUNNING')
  })

  it.each(['SRTF', 'PP'] as const)('preserves %s arrival decisions inside MLQ and MLFQ queues', algorithm => {
    const configs: SchedulingConfig[] = [
      { algorithm: 'MLQ', queues: [{ level: 1, priority: 0, policy: { algorithm } }, { level: 2, priority: 1, policy: { algorithm: 'FCFS' } }] },
      { algorithm: 'MLFQ', levels: [{ level: 1, policy: { algorithm }, demotion: { kind: 'none' } }, { level: 2, policy: { algorithm: 'RR', quantum: 4 } }, { level: 3, policy: { algorithm: 'FCFS' } }] },
    ]
    for (const config of configs) {
      const result = schedule(workload([0, 2], [5, 8], [1, 2], [1, 1]), config)
      expect(result.segments.slice(0, 2).map(s => [s.processId, s.startTime, s.endTime, s.queueLevel])).toEqual([['P1', 0, 2, 1], ['P1', 2, 5, 1]])
      expect(result.segments[0].dispatchId).toBe(result.segments[1].dispatchId)
      expect(result.segments[0].boundaryReason).toBe('arrival-recheck')
    }
  })

  it('retains promotion re-evaluations without splitting a non-preemptive queue', () => {
    const input = workload([0, 0], [6, 9], [1, 2], [1, 2])
    for (const algorithm of ['SRTF', 'FCFS'] as const) {
      const result = schedule(input, { algorithm: 'MLFQ', levels: [{ level: 1, policy: { algorithm }, demotion: { kind: 'none' } }, { level: 2, policy: { algorithm: 'FCFS' } }, { level: 3, policy: { algorithm: 'FCFS' } }], priorityPromotions: [{ time: 2, processId: 'P2', targetQueueLevel: 1 }] })
      expect(result.segments.filter(s => s.processId === 'P1').map(s => [s.startTime, s.endTime])).toEqual(algorithm === 'SRTF' ? [[0, 2], [2, 6]] : [[0, 6]])
      if (algorithm === 'SRTF') expect(result.segments[0].boundaryReason).toBe('priority-recheck')
    }
  })

  it('ignores lower-queue arrivals that do not affect the active queue decision', () => {
    const result = schedule(workload([0, 2], [5, 2], [1, 0], [1, 2]), { algorithm: 'MLQ', queues: [{ level: 1, priority: 0, policy: { algorithm: 'PP' } }, { level: 2, priority: 1, policy: { algorithm: 'FCFS' } }] })
    expect(result.segments.map(s => [s.processId, s.startTime, s.endTime])).toEqual([['P1', 0, 5], ['P2', 5, 7]])
  })
})
