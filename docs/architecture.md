# Engine architecture

A browser session owns a `FactoryEngine`. The engine validates initial configuration, assembles the shared topology, and advances an integer clock at 120 ticks per simulated second. The UI accumulates rendering time independently and may request one tick, a paced batch of ticks or a deterministic replay. An exact event jump skips idle tick intervals in headless mode. The mechanical integration and transition logic are shared.

| Module | Responsibility |
| --- | --- |
| `engine/factory.ts` | Stations, dependencies, alternatives and recipes |
| `engine/mechanics.ts` | Constrained rolling, impact and hinge integration |
| `engine/production.ts` | Orders, clocks, workpieces, resources, inspection, service and event trace |
| `engine/reliability.ts` | Fault catalog, compatibility and synthetic seeded arrivals |
| `engine/diagnostics.ts` | Rank candidate causes from a public observation snapshot |
| `engine/planner.ts` | Enumerate bounded plans and simulate counterfactual orders |
| `engine/experiments.ts` | Paired experiments, benchmark scenarios and statistics |
| `engine/config.ts`, `engine/record.ts` | Versioned validation, export and browser-local save |
| `workshop/`, `main.ts` | Replaceable Canvas renderer with accessible camera and inspection controls |
| `worker.ts` | Parallel-to-UI planning and batched experiments with progress and termination |

Configuration v1 stores the topology ID, toy, quantities, unsigned 32-bit seed, six mechanical parameters, explicit faults, repair budget, interventions and an integer horizon. All event times use ticks. Result JSON adds the topology including edges, workpiece histories, current tick, metrics and causal trace. Experiment JSON retains the parent configuration and the evaluated interventions and statistics. Its inputs can be reloaded through the same configuration importer.

Equivalent inputs reproduce integer outcomes and event times. Floating energy is accumulated in a different order between clocks and is compared at an absolute tolerance of 10⁻⁸ J in the replay regression. Renderer state, browser frame times and explicit local saves have no effect on workpiece transitions. Live interventions and fault injections enter the calendar on a future tick so replay processes the same order of transitions.
