export const GANTT_LEFT = 38
export const GANTT_RIGHT = 38
export const GANTT_Y = 78
export const GANTT_HEIGHT = 230

/** One linear scale for blocks, ticks, pointer and exports. No schedule changes. */
export function ganttScale(origin: number, end: number, width: number) {
  const left = Math.max(GANTT_LEFT, String(origin).length * 3.7 + 10)
  const right = Math.max(GANTT_RIGHT, String(end).length * 3.7 + 10)
  const plotWidth = Math.max(1, width - left - right)
  const pixelsPerUnit = plotWidth / (end > origin ? end - origin : 1)
  return { pixelsPerUnit, left, right, x: (time: number) => left + (time - origin) * pixelsPerUnit,
    durationWidth: (duration: number) => duration * pixelsPerUnit }
}

export function ganttWidth(duration: number, available: number, zoom: number, fit: boolean, minimumDuration = 1, minimumSegmentWidth = 56, origin = 0) {
  const minimum = Math.max(280, available)
  // The shortest actual slice determines readability; long runs stay single blocks.
  const padding = Math.max(GANTT_LEFT, String(origin).length * 3.7 + 10) + Math.max(GANTT_RIGHT, String(origin + duration).length * 3.7 + 10)
  const ratio = duration / minimumDuration
  const plotWidth = Math.max(minimum - padding, ratio * (fit ? 56 : 64))
  return Math.max(minimum, ratio * minimumSegmentWidth + padding, plotWidth * (fit ? 1 : zoom) + padding)
}

export function lastIndexAtOrBefore<T>(items: readonly T[], time: number, timestamp: (item: T) => number) {
  let low = 0, high = items.length - 1, found = -1
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    if (timestamp(items[middle]) <= time) { found = middle; low = middle + 1 }
    else high = middle - 1
  }
  return found
}
