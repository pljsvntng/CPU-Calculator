# Complete algorithm comparison enhancement

## Scope and project inspection

The existing `/compare` route was enhanced in place. The application still uses its eight implemented algorithms: FCFS, SJF, SRTF, Round Robin, non-preemptive Priority (NPP), preemptive Priority (PP), MLQ and MLFQ. No algorithm, scheduling formula, queue policy, navigation, theme or unrelated page was replaced.

The inspection covered the project structure, shared scheduler and all algorithm policies, process editor, calculator drafts/configuration validation, worker execution and consistency checks, execution-slice Gantt components, per-process formulas, metrics, storage/archive flow, comparison exports and existing tests. The engine remains the single calculation source for the calculator, comparison page, lessons and practice exercises. Saved missions remain input-only records that recalculate on load; the comparison workspace remains route-local state.

The previous comparison page defaulted to FCFS/SJF, required manual JSON configurations for other policies, displayed compact overview charts with only one full interactive inspector, and lacked complete process tables, per-process cross-policy comparison and matching-result classifications.

## One shared workload and independent settings

All eight algorithms are selected by default. Users can choose specific algorithms or select/deselect all. One Run All Algorithms / Run Comparison action validates the shared process editor, prepares the selected configurations, and runs each policy through the existing worker-backed scheduling service.

Process IDs, original input order, arrivals and bursts are retained. Every run snapshots the shared workload and configurations; each algorithm receives its own projected process array. Priorities remain shared metadata. Queue assignments apply to MLQ and to initial MLFQ levels, and are omitted at single-queue engine boundaries. When both multilevel policies are selected, assignments must refer to levels valid for both configurations.

The existing process editor supports adding, editing, removing, resetting, loading examples and undoing replacements. Calculator inputs can be reused, and random/lecture input loaders remain available. Duplicate IDs, missing fields, empty workloads, unsafe values and non-integer CPU times are validated. Priority and queue fields are hidden when irrelevant while retaining their raw values for later policy selection.

Each policy has its own settings draft. The comparison page reuses `SchedulingSettings` and the extracted existing configuration builder for RR quantum, priority convention, MLQ queues/ranks/policies, and all existing MLFQ level policies, quanta, service/dispatch demotion rules, interqueue preemption, aging and boosting. Only one settings form is open at a time. Advanced JSON remains available as an explicitly indicated override, with a button to return to form settings. Defaults are the calculator's actual defaults; no output is fabricated from example answers.

Editing processes, selected algorithms or settings cancels an active run and marks previous results outdated. Playback and exports are disabled until recalculation. Invalid policy configurations report their own errors and never contribute placeholder scores or fabricated schedules. Successful policies can still be inspected when another policy fails.

## Complete results and execution charts

Every successful algorithm has an individual result card with averages, CPU utilization, throughput, makespan, its calculated configuration, an interactive execution-slice chart, and a complete process table. MLFQ also retains all configured queue projections and its combined CPU clock.

The existing Gantt renderer consumes the engine's original chronological slices. It does not merge repeated processes or insert time-unit subdivisions. Widths are proportional, timestamps mark only actual boundaries, process colors remain consistent, and long timelines scroll/window within their cards. Multiple mounted charts now use unique SVG pattern IDs and playback label IDs, preventing cross-chart reference and accessibility collisions.

Process tables include ID, AT, BT, ST, CT, TAT, WT and RT, plus priority and initial/final queue information when present. Expandable calculation steps reuse the project's exact formulas and substitutions. Per-algorithm average calculations show the actual process values being summed and divided.

| Term | Existing definition retained |
| --- | --- |
| AT | Arrival Time |
| BT | Burst Time |
| ST | First CPU start |
| CT / ET | Final completion timestamp |
| TT / TAT | CT − AT |
| WT | TAT − BT |
| RT | ST − AT |
| ATT / Average TT | Sum of process turnaround times / process count |
| Average WT / RT | Sum of the corresponding process times / process count |
| CPU utilization | Busy time / observed elapsed time × 100 |
| Throughput | Completed processes / observed elapsed time |

The observation begins at zero and includes initial/intermediate idle periods. No I/O or context-switch overhead is introduced. WTT is not a defined project metric and was not invented or added.

## Matching and per-process comparisons

The summary table contains real engine metrics, supports sorting in either direction, explains whether lower or higher is preferable, and retains CSV/copy/PDF actions. Selecting a process produces a cross-algorithm table of its original input and calculated timing values. Cells indicate agreement across all policies, partial matches, or unique values.

Each algorithm pair receives the strongest applicable classification:

1. **Identical Results:** all per-process input/timing fields, all aggregate metrics, and normalized chronological execution histories match. Normalization ignores trace IDs while retaining every slice boundary, idle interval and queue assignment.
2. **Same Average Metrics:** average waiting, turnaround and response times all match, even when individual process values, queue assignments or charts differ.
3. **Same Execution Order:** the sequence of process visits matches, while other timing/results information differs. Adjacent repeats are collapsed only for this order comparison, never in the renderer or execution history.
4. **Different Results:** none of those stronger conditions holds.

The pair table separately reports matching summary metrics, execution-order equality and exact boundary/queue equality. Processes are matched by ID, rather than their display/table sort order. Comparisons use unrounded values. The tolerance is approximately 16 floating-point ULPs, capped at 1e-9: it tolerates representation noise without treating tiny but proportionally different throughput values or distinct large integer times as equal.

## Charts, winners and educational analysis

The metric selector shows one comparison bar chart or all six existing metrics: average WT, average TT, average RT, CPU utilization, throughput and makespan. Horizontal bars keep all selected algorithm labels readable on mobile. Accessible values and tooltips accompany actual numerical scales.

Algorithm Performance Analysis lists all tied best performers for every metric and explicitly states when all successful policies tie or only one policy succeeded. It makes no universal-best claim. Result-dependent explanations describe actual SJF/FCFS waiting-time differences, RR quantum expirations and response times, recorded SRTF/Priority preemptions, fixed MLQ membership, and actual MLFQ promotions/demotions. It also explains when equal averages coexist with different Gantt histories.

New layout styles are scoped to the comparison workspace. Existing colors, typography, navigation and themes are retained. The run action remains accessible in a sticky comparison toolbar; tables and long charts scroll internally rather than expanding the webpage.

## Modified files

| File | Change |
| --- | --- |
| `src/pages/AlgorithmComparison.tsx` | All-eight workflow, independent settings, loaders, validation/stale handling, complete report/cards and interaction wiring. |
| `src/utils/comparisonEngine.ts` | Shared-input preparation, independent run snapshots, result consistency checks, raw-value matching, classifications, tie handling and calculated explanations. |
| `src/utils/calculator.ts` | Extracts the existing configuration builder for reuse; retains calculator request validation and scheduling behavior. |
| `src/components/ProcessEditor.tsx` | Optional comparison-only field visibility and clear shared queue labels. Existing calculator defaults remain unchanged. |
| `src/components/comparison/ComparisonAnalysis.tsx` | Metric-specific performance and matching-results analysis. |
| `src/components/comparison/ComparisonProcessResults.tsx` | Complete per-policy process tables/calculation steps and per-process cross-policy comparison. |
| `src/components/comparison/PerformanceCharts.tsx` | Metric filtering and mobile-friendly horizontal comparison bars. |
| `src/components/gantt/SchedulingGanttChart.tsx` | Unique idle-pattern IDs for concurrently mounted charts. |
| `src/components/gantt/GanttSegment.tsx` | Uses its owning chart's idle pattern. |
| `src/components/gantt/GanttPlayback.tsx` | Unique label/input IDs for independent chart playback. |
| `src/styles/comparison.css` | Scoped comparison layout, sticky action, responsive cards/tables, matching cells and calculation details. |
| `src/main.tsx` | Loads the scoped stylesheet. |
| `src/tests/comparisonAnalysis.test.ts` | Independent eight-policy arithmetic, result classifications, raw-number tolerance, quantum changes, idle/tie and validation tests. |
| `src/tests/comparisonUI.test.tsx` | All-eight UI, process inspection, formulas, sorting/metric selection, setting changes, advanced errors and stale handling. |
| `src/tests/phase7.test.tsx` | Updates comparison integration checks to the all-eight default and selectable chart metrics; retains archive regression coverage. |
| `README.md` | Updates comparison feature and limits documentation. |
| `docs/comparison-enhancement.md` | This implementation and verification report. |

## Verification

- Full `npm run check`: all 22 test files / **506 tests** passed, including scheduling, configurable MLFQ, execution traces, teacher-reference Gantt rendering, calculator, lessons/practice, exports, archive and comparison tests; typecheck, lint and production build passed.
- After the selector-label correction, both focused UI/integration suites passed again: **7 tests**.
- Browser validation passed at 320, 360, 390, 430, 768, 1024 and 1440 pixels in both themes: **14 layout checks**, each verifying all eight actual Gantt charts and process tables, proportional widths, exact timestamps, stable colors, unique IDs, MLFQ clock alignment and one queue owner per CPU slice. No page overflow or browser runtime errors occurred.
- Browser interaction checks passed all six metric charts with eight bars each; process selection; sorting and ties; pair classifications; independent RR/Priority settings; MLFQ policy/service-budget changes; preserving hidden input values; CSV download; single-process idle intervals; empty-input validation; and stale export/playback protection.
- The final production build was tested through Vite preview: eight real charts, eight process tables, three MLFQ queue charts and the lazy-loaded metric chart passed, with no duplicate IDs, page overflow or runtime errors.
- Independent hand calculations for the shared workload AT=[0,1,2,3], BT=[5,3,4,2], priority=[2,1,3,2], queues=[1,1,2,2] agree for every algorithm's CT/TAT/WT/RT, averages, utilization, throughput, busy time and makespan.

Local evidence is retained under `.qa/comparison-final-check.txt`, `.qa/comparison-final-ui-check.txt`, `.qa/comparison-analysis-tests.txt`, `.qa/comparison-browser-results.json`, `.qa/comparison-final-build.txt` and `.qa/comparison-production-smoke.txt`, with mobile screenshots alongside them.

## Remaining limits

- At least two distinct policies must be selected; the input editor retains its 20-process and safe-integer time limits.
- WTT is not supported by the existing educational definitions and is intentionally absent.
- Comparison state remains in memory and resets when leaving/reloading the route. Saved missions and exports retain their existing behavior.
- Existing engine and export limits still apply. Dense charts use bounded windows. SVG/PNG exports support up to 20,000 intervals, PDF reports up to eight results / 2,000 intervals, and PNGs have a pixel limit.
- The production build retains the existing non-blocking bundle-size warning. No deployment or GitHub push was performed.
