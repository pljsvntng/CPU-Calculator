import type { SchedulingResult } from '../types/scheduling'
import { lastIndexAtOrBefore } from './ganttScale'
import type { SegmentDetails } from './simulationView'

export const SEGMENT_WINDOW_SIZE = 2048
export const MIN_SEGMENT_PIXELS = 64
export type ExecutionSegment = SegmentDetails & { sourceIndex: number; segmentId: string }

/** Decimal subtraction without cumulative floating-point additions or endpoint rounding. */
function difference(end: number, start: number) {
  if (Number.isInteger(end) && Number.isInteger(start)) return end - start
  const decimal = (value: number) => {
    const [mantissa, exponent = '0'] = value.toString().split('e')
    const [whole, fraction = ''] = mantissa.split('.')
    return { integer: BigInt(whole + fraction), places: fraction.length - Number(exponent) }
  }
  const a = decimal(end), b = decimal(start), places = Math.max(a.places, b.places)
  const integer = a.integer * 10n ** BigInt(places - a.places) - b.integer * 10n ** BigInt(places - b.places)
  return Number(`${integer}e${-places}`)
}

/** One visual block per original engine slice, in chronological order. */
export function executionTimeline(result: SchedulingResult) {
  const processes = new Map(result.processes.map(process => [process.id, process]))
  const remaining = new Map(result.processes.map(process => [process.id, process.burstTime]))
  const sources: SegmentDetails[] = result.segments.map((source, index) => {
    if (!Number.isFinite(source.startTime) || !Number.isFinite(source.endTime) || source.endTime < source.startTime) throw new RangeError('Gantt intervals require finite, ordered endpoints.')
    let remainingAfter: number | null = null
    if (source.processId) {
      remainingAfter = difference(remaining.get(source.processId)!, difference(source.endTime, source.startTime))
      remaining.set(source.processId, remainingAfter)
    }
    return { ...source, duration: difference(source.endTime, source.startTime), index, remainingAfter, process: source.processId ? processes.get(source.processId) : undefined }
  }).filter(source => source.endTime > source.startTime)
  const count = sources.length
  const at = (index: number): ExecutionSegment | undefined => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= count) return undefined
    return { ...sources[index], index, sourceIndex: sources[index].index, segmentId: sources[index].segmentId ?? `segment-${sources[index].index}` }
  }
  const indexAtTime = (time: number) => count ? Math.max(0, lastIndexAtOrBefore(sources, time, source => source.startTime)) : -1
  const slice = (start: number, end: number) => sources.slice(Math.max(0, start), Math.min(count, end)).map((source, offset) => ({ ...source, sourceIndex: source.index, index: Math.max(0, start) + offset, segmentId: source.segmentId ?? `segment-${source.index}` }))
  // Bound count and duration ratios without cutting a real execution slice.
  const windows = segmentRanges(sources, SEGMENT_WINDOW_SIZE, 3000)
  const pageAtIndex = (index: number) => Math.max(0, lastIndexAtOrBefore(windows, index, window => window.first))
  return { count, at, indexAtTime, slice, windows, pageAtIndex }
}
export type ExecutionTimeline = ReturnType<typeof executionTimeline>

export function segmentRanges(segments: readonly { startTime: number; endTime: number }[], maxCount: number, maxRatio: number) {
  const ranges: { first: number; last: number; startTime: number; endTime: number; minimumDuration: number }[] = []
  let first = 0
  while (first < segments.length) {
    let last = first + 1
    const startTime = segments[first].startTime
    let endTime = segments[first].endTime, minimumDuration = difference(endTime, startTime)
    while (last < segments.length && last - first < maxCount) {
      const next = segments[last], minimum = Math.min(minimumDuration, difference(next.endTime, next.startTime))
      if ((next.endTime - startTime) / minimum > maxRatio) break
      minimumDuration = minimum
      endTime = next.endTime
      last++
    }
    ranges.push({ first, last, startTime, endTime, minimumDuration })
    first = last
  }
  return ranges
}
export function executionWindow(timeline: ExecutionTimeline, page: number) {
  return timeline.windows[Math.max(0, Math.min(timeline.windows.length - 1, page))] ?? { first: 0, last: 0, startTime: 0, endTime: 0, minimumDuration: 1 }
}
