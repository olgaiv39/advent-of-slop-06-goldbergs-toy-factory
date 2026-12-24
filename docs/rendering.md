# Workshop renderer

The clockwork workshop uses Canvas 2D for scenery, routing tracks, mechanisms and workpieces. Accessible HTML buttons share the same world-to-screen transform as the canvas. The simulation owns the 120 Hz clock. The renderer reads topology, station displays, event history and workpiece snapshots without calling simulation transitions.

The 1600 × 642 scene arranges stable station IDs in three levels. Each layout has its own station arrangement and draws routes from the actual topology. Mobile starts at the intake with a separate portrait workshop plate and level controls. Drag, pinch, wheel, keyboard and double-tap all use the same camera. Camera following reads current visual coordinates.

The ramp uses the measured 0.82 m travel, physical spin and latch angle. The spring uses the physical release angle. The other stations animate from observed state, progress and seeded speed readings. Gear pairs use matching pitch radii and tooth counts with opposite rotation. Belts, rollers and elevator ropes share geometry with their platforms. These are visual models of the corresponding discrete event stations. They have no effect on workpieces or timing.

Workpiece IDs drive the raw stock, assembled, painted and wrapped stages. On a station change, the renderer traces the connecting rails from the last observed position. Temporary handoff interpolation is bounded to 0.40 seconds of simulated time. Inspection stamps and dispatch notices follow the engine’s quality and completion flags. When paused, those transits pause with the simulation. The reduced-motion preference eliminates transfer tweening and automatic tracking.

The workshop plates, walnut sample, decorative backing, foreground still life, three finished toys and wrapped parcel are original OpenAI ImageGen artwork. The transparent images were cropped to their alpha boundaries and all nine assets were compressed to WebP. Dynamic gear teeth, tubes, glass, levers, coils, rollers, supports and indicator flags are drawn procedurally.
