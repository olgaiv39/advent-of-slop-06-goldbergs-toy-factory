# Rendering performance

The browser caches the static installation, procedural wheel sprites and unpacked WebP assets. A world-space visibility check skips painting machinery outside the viewport. The framebuffer caps device pixel ratio at 1.55 on desktop and 1.35 on smaller screens. Sustained expensive frames reduce the scale to 1 and skip status bloom. A hidden tab suspends both visual painting and simulation playback. Motion remains indexed by the engine's integer clock.

The browser regression suite records elapsed time, browser animation-frame frequency, actual workshop drawing frequency and mean Canvas draw time. The review workflow includes the environment name and test viewport, and its performance JSON comes from a 3.8 s sample during a running Goldberg order at 1440 × 900. A hosted Chromium result characterises that runner. It cannot establish performance on a specific physical GPU.

The headless engineering benchmark remains independent of the renderer. The review workflow runs it on Phase 1 and Phase 2, then compares every numerical result excluding the runtime and environment fields.
