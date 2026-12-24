# Recovery planning

The planner receives observable station readings plus public order, layout and budget parameters. It uses up to three leading diagnostic hypotheses as alternative fault worlds. Each candidate is replayed with the same optimisation seeds and evaluated for correct completion, throughput, active downtime, defects, elapsed time, cost and service duration. An intervention can score better by improving throughput or quality even if it cannot recover the whole order.

The bounded enumeration tests the empty plan, single actions and up to two actions affecting different stations. It considers at most 36 budget-compatible combinations. Each hypothesis is represented by a fresh-order simulation with inferred faults placed at time zero. Observed faults can differ in severity and duration, and work already on the line can change the outcome. These are bounded search results. The tool reports partial recovery, a recommendation to inspect, or an unresolved case where warranted.

| Intervention | Constraints and effect |
| --- | --- |
| Repair, replace | Any station. Mechanical repair clears compatible mechanical or process faults. Replacement also reduces future synthetic arrivals. |
| Friction adjustment, spring tension, counterweight balance | A compatible mechanism. Clears the targeted impairment. |
| Reduce line speed | Intake control only. Slower operation reduces nominal quality defect risk. |
| Activate alternate route | A secondary station in a redundant group. Enables and prefers that route. |
| Bypass | Optional stage only. Bypassing drying adds a finish defect risk. |
| Recalibrate | Inspection or reserve gauge. Clears delay, missing or misleading readings and inspection impairment. |
| Inspect | Any station. Takes a local probe reading and can support another diagnosis. |
| Preventive service | Any station. Reduces later synthetic fault arrivals. |

One service resource serialises interventions. Each entry has a displayed fictional cost and duration. Operational service interrupts the target station and consumes budget when work starts. Inspection leaves processing in place. The browser challenge evaluates manual and automated strategies with a €500 budget against the same seed stream. See [statistical methods](./statistical-methods.md).
