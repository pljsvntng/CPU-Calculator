# Gantt execution trace across all eight algorithms

The supported algorithms remain FCFS, SJF, SRTF, Round Robin, non-preemptive Priority (NPP), preemptive Priority (PP), MLQ and MLFQ.

## Cause and correction

The renderer already preserved each supplied interval. The remaining loss happened earlier, in the shared engine recorder: it coalesced adjacent work with the same process, queue and dispatch. That correctly kept non-preemptive bursts and RR quanta intact across irrelevant clock events, but also erased SRTF and PP arrival re-evaluations when the running process remained the best candidate.

The recorder now closes a decision interval when an arrival or promotion introduces a candidate into the active SRTF/PP queue. A later preemption, completion, quantum expiration or service-budget exhaustion records the corresponding closing reason. Closed intervals cannot be coalesced into later work. Non-preemptive execution, irrelevant lower-queue arrivals, and uninterrupted RR quanta retain their existing boundaries. No one-unit slices are generated for display.

| Algorithm | Preserved execution boundaries |
| --- | --- |
| FCFS | Dispatch, completion and actual idle periods; ordinary arrivals do not split the running burst. |
| SJF | Each uninterrupted selected burst, completion and idle periods. |
| SRTF | Arrivals that re-evaluate the active ready queue, preemptions, resumed dispatches and completion. A decision to continue is still a distinct slice. |
| RR | Every quantum and redispatch, including consecutive turns of the same process. Arrivals inside a quantum do not split it. |
| NPP | Complete priority-selected bursts and idle periods; higher-priority arrivals wait without splitting the burst. |
| PP | Priority re-evaluations at new candidate arrivals, actual preemptions, resumed dispatches and completion, under either priority convention. |
| MLQ | The selected queue's policy, fixed queue ownership, and configured interqueue preemption; preemptive queue policies retain their decision slices. |
| MLFQ | The selected queue's policy, dispatches, quanta, service budgets, promotions, demotions and actual preemptions. Queue settings and budget accounting are unchanged. |

## Trace identity and rendering

Engine-produced intervals include `segmentId`, `dispatchId` and `boundaryReason` in addition to the existing process, start/end, duration, idle and queue fields. `boundaryReason` describes the event ending the interval. Busy segments have a positive dispatch ID; idle intervals have a null dispatch ID.

Two adjacent slices can have the same process ID and dispatch ID when a scheduling decision kept the process running. They have different segment IDs. Separate RR turns have different dispatch IDs as well as different segment IDs. Each process's detached `executionHistory` mirrors the CPU history, including this metadata.

The combined chart and queue projections key blocks by segment identity. Older saved results and renderer fixtures without metadata receive a source-index identity in the visualization adapter. Playback still uses the original event log and CPU clock. No dispatch or preemption events are fabricated for a decision that kept running.

The teacher's nine-block example remains an independent renderer fixture, rather than an asserted schedule for arbitrary inputs. The renderer preserves its ten boundaries, durations, process order and adjacent repeated process blocks. Queue projections retain the same absolute timestamps and horizontal scale as the combined timeline.

## Modified files

| File | Purpose |
| --- | --- |
| `src/types/scheduling.ts` | Defines optional metadata and closing reasons, preserving compatibility with older results. |
| `src/engine/policy.ts` | Adds internal segment identity and boundary metadata. |
| `src/engine/simulation.ts` | Preserves meaningful preemptive decision intervals and mirrors metadata into process histories without changing scheduling decisions. |
| `src/utils/ganttTimeline.ts` | Supplies stable identities for original and older execution traces. |
| `src/components/gantt/SchedulingGanttChart.tsx` | Uses segment IDs as rendering keys. |
| `src/components/gantt/GanttSegment.tsx` | Exposes segment, dispatch and boundary identity for inspection and verification. |
| `src/components/gantt/QueueTimelines.tsx` | Uses the same segment identities in synchronized queue projections. |
| `src/tests/fixtures/executionTraceCases.ts` | Independently specified traces and completion/turnaround/waiting/response values for all eight algorithms. |
| `src/tests/executionTrace.test.tsx` | Tests exact traces, metadata, arithmetic, rendering, queue ownership, promotion rechecks and playback. |
| `src/tests/scheduling.test.ts` | Updates retained-running tie expectations to preserve decision boundaries while verifying no false preemption. |
| `src/tests/ganttTimeline.test.tsx` | Verifies arrival re-evaluation slices while retaining the existing reference, fractional-rendering and responsive tests. |
| `docs/gantt-execution-trace.md` | This audit and implementation summary. |

## Validation and limits

The before/after numerical audit uses 80 cases: all 16 lecture inputs and eight varied workloads for each of the eight algorithms. It compares every process result other than the deliberately changed execution history, all aggregate metrics, the entire event log (including queues and remaining work), and continuous CPU/queue ownership. The local audit script and results are under `.qa/eight-algorithms-*`.

Automated tests cover independent traces and timing arithmetic for all eight algorithms, equal-ranked arrivals, true preemption, repeated RR turns, initial idle periods, queue policies and transitions, simultaneous arrivals, promotion rechecks, and active-slice playback. Existing teacher-reference, fractional renderer, export and mobile-spacing tests remain in place.

Final verification passed:

- `npm run check`: TypeScript checking, lint, all 20 test files / 488 tests, and the production build.
- 80 before/after numerical and event-log comparisons across all eight algorithms.
- 72 browser checks: the teacher fixture and all eight independent algorithm fixtures at 320, 390, 768 and 1440 pixels in light and dark themes. These check exact slices and timestamps, proportional widths, unique segment identities, aligned labels, horizontal scrolling and MLFQ queue ownership/synchronization.
- Real calculator FCFS and SRTF calculations, expected SRTF timing values, and PNG download.
- `git diff --check`.

Detailed local evidence: `.qa/eight-algorithms-final-check.txt`, `.qa/eight-algorithms-numerical-regression.json`, and `.qa/eight-algorithms-browser.json`.

The calculator still accepts safe integer CPU times; fractional renderer fixtures do not add decimal scheduling support. Existing resource limits remain: large interactive traces use bounded windows, SVG/PNG exports support up to 20,000 intervals, PDFs support up to 2,000 intervals across eight results, and PNG export has a pixel limit. Older saved results whose boundaries were already lost must be recalculated to produce the richer trace.

No UI layout, colors, typography, navigation, themes, algorithm selection rules, queue configurations, or scheduling budget rules were changed. Nothing was pushed or deployed.
