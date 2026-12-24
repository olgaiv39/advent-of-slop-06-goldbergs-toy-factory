# Phase 3 handoff

The engineering engine, recovery worker and benchmark remain the Phase 1 implementations. Their model assumptions and validation are documented in [mechanics](./docs/mechanics.md), [statistical methods](./docs/statistical-methods.md) and [validation](./docs/validation.md).

The Phase 2 workshop is in src/workshop. Scene positions and rail routing live in scene.ts. The camera owns only view state. The Workshop adapter reads stable station IDs and draws from engine snapshots and event history. Machinery geometry is in machinery.ts. The layout and inspection UI are composed in src/ui/layout.ts. Static original image assets are in public/workshop.

For Phase 3, start with the live Chromium regression suite and benchmark equivalence check. Prioritise lower-power GPU measurements on real Intel hardware, improve alternate-route and rework handoff choreography, and add an experiment export that packages run configurations with captured views. Keep forecasts separate from observed outcomes and retain reduced-motion controls.

The current gear, belt, domino and elevator motion illustrates discrete operations. Contact simulation is limited to the engine’s ramp, latch and spring model. The first dispatch shows the finished toy beside the wrapped parcel so results remain readable in the overview.
