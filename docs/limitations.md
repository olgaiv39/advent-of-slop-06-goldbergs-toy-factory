# Limitations

This is an illustrative engineering simulation. No industrial test data, production equipment parameters or measured failure distributions were used. Reliability and costs describe model assumptions. The calculated energy is a proxy for comparing layouts.

The marble and spring have constrained one-coordinate motion and quantised transitions. Contact friction outside the incline, gear meshing, actual conveyor belt slip, flexible bodies, wear and electrical transients are outside the model. The other stations use stochastic timed processes. Fault changes interrupt and retry work at a station. A retry of a physical mechanism starts a newly energised attempt.

Pulse-like fault arrivals are one opportunity per station and stochastic faults share no empirical covariance model. Explicit shared power interruption affects connected drive resources. Rendering playback may pause at a stall, while headless trials continue through the remaining horizon or scheduled repair.

Diagnosis can confuse faults with indistinguishable telemetry. Its accuracy benchmark uses synthetic cases from the same model family. The planner searches a bounded set of up to two interventions and predicts a fresh order. It may fail to resolve a fault or recommend a plan that performs poorly on the live work in progress. Evaluation seeds are held out from plan selection. The Wilson interval measures finite trial uncertainty for this model.

The preview uses a replaceable schematic and movement bench. It contains no final workshop illustration or full multiphysics scene. The browser saves configurations only when requested. Workpiece and causal history remain downloadable through a result export.
