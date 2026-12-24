# The Machine That Fixes Itself

An unnecessarily complicated Christmas factory for [Advent of AI Slop, Day 6](https://advent-of-slop.quesma.com). This Phase 1 technical preview runs a deterministic reliability experiment in your browser. A marble releases a real simulated latch, toy orders compete for equipment, and a planner tries to recover production from the evidence you give it.

[Open the technical preview](https://olgaiv39.github.io/advent-of-slop-06-goldbergs-toy-factory/) · [Validation and benchmark](./docs/validation.md) · [Phase 2 handoff](./PHASE-2.md)

Start the machine, select a mechanism and inject a fault. Follow the event log, inspect the diagnostic hypotheses, then find and apply a repair plan. The €500 challenge compares your actions with the planner on held-out simulated trials. Configuration and run JSON support deterministic replay.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
pnpm benchmark
```

[Architecture](./docs/architecture.md) · [Mechanics](./docs/mechanics.md) · [Production](./docs/production-model.md) · [Diagnosis](./docs/fault-diagnosis.md) · [Recovery](./docs/recovery-planning.md) · [Statistics](./docs/statistical-methods.md) · [Limitations](./docs/limitations.md)

The schematic, equations and synthetic inputs were created for this project. The Advent badge and Pages workflow originate in the [Quesma Advent template](https://github.com/QuesmaOrg/advent-of-slop-template). The physics notes link to the two libraries evaluated during development. OpenAI GPT‑6 worked through Codex. Session token totals were unavailable.

All simulation, costs and fault rates are illustrative. No account, external data or network requests are needed to run experiments after the site loads.
