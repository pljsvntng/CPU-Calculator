# CPU Scheduling Calculator — The Skeld

An Among Us inspired, browser-local calculator for eight CPU scheduling algorithms. Built with React, TypeScript and Vite, with locally bundled fonts. No backend, account or API key is required.

## Supported algorithms and workflows

- FCFS, SJF, SRTF, non-preemptive priority (NPP), preemptive priority (PP), Round Robin (RR), Multilevel Queue (MLQ), and Multilevel Feedback Queue (MLFQ).
- Select a scheduling room, edit up to 20 processes, and use **Dispatch CPU** to calculate. **Sample** restores the four-process example; **Clear** starts with one editable process.
- Configure priority direction, RR quantum, up to eight queues, queue policies, preemption and MLFQ demotion. MLFQ starts every process in queue 1. Process priorities also apply to priority policies inside feedback queues.
- Inspect per-process CT, TAT, WT and RT, average timings, utilization, throughput, execution-slice Gantt columns, ready/running snapshots and multilevel queue tracks. Gantt columns preserve arrival and quantum boundaries; minimum readable widths mean column widths are not an exact time scale.
- Use **Emergency Meeting** to rank all eight algorithms by average waiting time, then turnaround time, using the current shared process inputs and each algorithm's settings. The relative efficiency bar scales waiting time across the displayed results; it is not CPU utilization.
- Draft edits clear previous telemetry and comparison results. Recalculate after editing. Inputs must be valid for all eight policies to compare; queue assignments are not silently changed.
- Optional synthesized sound effects start muted. Inputs and results are in memory and reset on reload.

The redesigned UI replaces the previous routed learning/practice/archive interface and export/playback tools. Documents in `docs/` describe historical development phases; they are not a list of current UI features. The verified scheduling engine and its independent regression tests are retained.

## Install and develop

Use **Node.js 24.x** and npm with the committed lockfile:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

## Validate and build

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run check` runs all four checks. `npm run test:watch` runs interactive tests. Production output is `dist/`; preview it locally with:

```sh
npm run preview -- --host 127.0.0.1 --port 5173
```

## Scheduling assumptions

The CPU-only model starts at time 0, includes idle periods and excludes I/O and context-switch overhead. Arrival time and original input order break dispatch ties. Equal running priority/remaining-time ties retain the running process. RR admits boundary arrivals before requeueing unfinished work. Runtime validation requires safe integer inputs and resource limits stop excessive schedules without returning partial results. Only displayed averages are rounded.

See [engine rules](src/engine/README.md), [algorithm adapters](src/algorithms/README.md), and the retained independent engine tests in `src/tests/scheduling.test.ts`.

## Static deployment

The existing Vercel and Netlify configurations build with `npm run build` and publish `dist/`. Use Node 24.x. Both preserve SPA fallback and security headers. Serve the app at the domain root; subdirectory hosting requires a Vite base adjustment. Assets and fonts under `/assets/` must retain their MIME types and remain reachable. The current app renders the same calculator at fallback URLs; it no longer uses client-side routing or a scheduler worker.

Deploying publicly is separate from building locally. Verify provider deployment logs, asset requests and page refreshes after deployment. No secrets belong in Vite client environment variables, since compiled assets are public.
