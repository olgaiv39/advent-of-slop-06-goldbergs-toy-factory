# The Machine That Fixes Itself

![The Christmas clockwork workshop](./public/preview.png)

An unnecessarily complicated Christmas factory for [Advent of AI Slop, Day 6](https://advent-of-slop.quesma.com). Bring an 1890 clockmaker’s workshop to life, follow wooden toys down the line, sabotage a mechanism and see whether an engine-generated repair plan restores production.

[Live application](https://olgaiv39.github.io/advent-of-slop-06-goldbergs-toy-factory/) · [Workshop guide](./docs/interaction.md) · [Engineering validation](./docs/validation.md) · [Phase 3 handoff](./PHASE-3.md)

- **Watch** the marble trigger and follow work through three layouts. Pan or zoom to inspect the mechanism.
- **Break** a station, then see the symptoms and dependency paths.
- **Repair** using ranked hypotheses and a costed plan. Open the **Engineering lab** for the event log, configuration exports, paired trials and the €500 challenge.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
pnpm benchmark
```

[Rendering](./docs/rendering.md) · [Performance](./docs/performance.md) · [Mechanics](./docs/mechanics.md) · [Recovery](./docs/recovery-planning.md) · [Statistics](./docs/statistical-methods.md)

## Credits

The workshop plates and sprites are original OpenAI ImageGen artwork. GPT‑6 in Codex implemented the workshop and test suite. Session token totals were unavailable. The Advent badge and Pages workflow originate in the [Quesma Advent template](https://github.com/QuesmaOrg/advent-of-slop-template). The engineering inputs and reliability estimates are illustrative.

## Docker

Run `docker compose up --build` to serve the production build locally. See the [Docker guide](docs/docker.md) for the port, development and validation commands.
