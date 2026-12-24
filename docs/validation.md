# Validation

Use `pnpm test` for the deterministic regression suite and `pnpm benchmark` for the browser-independent numerical benchmark. Run with the pinned Node version in `.nvmrc` for CI parity. The benchmark writes its environment, inputs and results as JSON. It uses an exact event-jumping version of the same fixed-step mechanics and process model.

## Reproducible experiments

| Demonstration | Benchmark observation |
| --- | --- |
| The Perfect Machine | The five-toy Goldberg order completes in 27.17 s. |
| One Small Mistake | Increased ramp friction moves completion to 27.35 s. |
| The Silent Sensor | The untreated order dispatches zero correct toys. A €51 calibration at 14 s restores all five in 27.18 s. |
| The Cascading Failure | The untreated order dispatches zero correct toys. Rebalancing the elevator and activating the reserve gauge at 14 s costs €86 and restores all five in 47.53 s. |
| The Unnecessarily Complicated Factory | With the same nominal locomotive order, Simple takes 23.58 s and 1,085 J, Goldberg 27.17 s and 1,384 J, and Absurd 34.29 s and 1,640 J. |

The held-out diagnostic suite scores 50/72 exact top-1 and 53/72 exact top-3, versus 24/72 for the first-symptom baseline. The top-ranked hypothesis identifies all correct stations in 51/72 trials. There are 26 ambiguous cases by score gap. The benchmark measures model behaviour with controlled observations and some telemetry removal.

## Reliability and budget

| Scenario and plan | Trials | Reliability | 95% Wilson interval |
| --- | ---: | ---: | ---: |
| Five rocking horses, cascading faults, no repairs | 1,000 | 0.00% | 0.00–0.38% |
| Same order, automated €86 plan | 1,000 | 95.80% | 94.37–96.88% |
| One locomotive, Simple layout, 60 s deadline, €0 plan | 10,000 | 99.46% | 99.30–99.59% |
| Ten rocking horses, cascading faults, 18 s deadline, automated €100 plan | 1,000 | 0.00% | 0.00–0.38% |

In the cascade comparison, the plan yields 6.19 correct toys per minute and cuts mean downtime from 76.05 to 12.34 s. The one-toy scenario supports the target within the model and the reported interval. Both tested strategies in the tight-deadline order fail in all trials. To reproduce either case in the UI, configure the order quantity and deadline under Configuration & replay, enable the corresponding layout or demonstration, and run Compare repair plans.

The 1,000-seed five-locomotive layout comparison yields 97.7%, 97.4% and 96.5% for Simple, Goldberg and Absurd respectively. Their marginal intervals overlap. These averages and the successful cascade recovery illustrate different reliability trade-offs.

## Runtime and regression coverage

A physical Intel Core i7‑6820HQ MacBook running macOS 12.7.6 and Node 18.13.0 processed 32,600 fixed ticks, including a display snapshot every four ticks, in 1.19 s. The 1,000 paired cascade trials ran in 2.85 s and 10,000 paired one-toy trials in 2.13 s. These are single-run elapsed measurements, with headless data preparation and no SVG painting. Browser regression uses production Vite output in Chromium and covers viewport layout, sharing, mechanical triggers, diagnosis, recovery, cancellation and configuration round-trip.
