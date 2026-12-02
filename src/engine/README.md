# Scheduling engine

The public pure TypeScript API is `schedule(processes, config)` in `scheduler.ts`. Runtime validation precedes immutable, event-driven simulation. Single-policy and multilevel schedulers share one clock, execution history, event log, and metric calculation. The Skeld UI invokes this API directly; the former worker wrapper was removed with the previous interface.

See [original engine audit](../../docs/phase-2-engine.md) and [current configurable MLFQ and mobile redesign](../../docs/mobile-mlfq-redesign.md). The latter supersedes the original restrictions on feedback policies.
