# Rendering performance

The browser caches the static installation, procedural wheel sprites and unpacked WebP assets. A world-space visibility check skips painting machinery outside the viewport. The framebuffer caps device pixel ratio at 1.55 on desktop and 1.35 on smaller screens. Sustained expensive frames reduce the scale to 1 and skip status bloom. A hidden tab suspends both visual painting and simulation playback. Motion remains indexed by the engine's integer clock.

The browser regression suite records elapsed time, browser animation-frame frequency, actual workshop drawing frequency and mean Canvas draw time. The review workflow includes the environment name and test viewport, and its performance JSON comes from a 3.8 s sample during a running Goldberg order at 1440 × 900. A hosted Chromium result characterises that runner. It cannot establish performance on a specific physical GPU.

The headless engineering benchmark remains independent of the renderer. The review workflow runs it on Phase 1 and Phase 2, then compares every numerical result excluding the runtime and environment fields.

## Phase 2 measurements

Hosted Chromium 159 recorded 59.19 workshop draws per second over 3.80 seconds at 1440 × 900. Mean Canvas callback time was 0.78 ms. The Azure Linux runner reported an AMD EPYC 9V45 processor with four logical cores. Another hosted run on a four-core Intel Xeon Platinum 8370C recorded 35.66 workshop draws per second and 1.25 ms mean draw time. These measurements include different host conditions.

On a physical Intel Core i7‑6820HQ MacBook running Node 18.13.0 on Darwin 21.6.0, the unchanged engine evaluated 32,600 fixed simulation ticks and sampled displays in 1.49 seconds. The 1,000 paired cascade trials ran in 3.23 seconds. These are headless measurements on that hardware. Browser frame rates on the Intel MacBook remain unmeasured.
