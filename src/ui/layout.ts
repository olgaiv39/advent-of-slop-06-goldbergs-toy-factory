export const markup=`
  <header class="masthead">
    <div class="edition"><span>Goldberg’s toy factory</span><span class="edition-rule"></span><span>Christmas, 1890</span></div>
    <h1>The Machine That Fixes Itself</h1>
    <p class="subtitle">An unnecessarily complicated Christmas factory.</p>
    <div class="entry-actions">
      <button id="play" class="primary" type="button"><span class="play-icon" aria-hidden="true"></span><span id="play-label">Start the machine</span></button>
      <button id="explore" type="button">Explore the workshop</button>
      <button id="break-open" type="button">Break something</button>
      <button id="lab-open" type="button" aria-expanded="false" aria-controls="lab">Engineering lab</button>
    </div>
  </header>
  <section id="workshop" class="workshop" aria-label="Interactive clockwork factory">
    <div class="workshop-bar">
      <div class="modes" aria-label="Interaction mode">
        <button id="watch-mode" type="button" aria-pressed="true"><i></i>Watch</button>
        <button id="break-mode" type="button" aria-pressed="false"><i></i>Break</button>
        <button id="repair-mode" type="button" aria-pressed="false"><i></i>Repair</button>
      </div>
      <div class="workshop-index"><span id="workshop-layout">Goldberg</span><span class="index-separator"></span><span id="workshop-count">14 mechanisms</span></div>
      <button id="fullscreen" class="icon-button" type="button" aria-label="Fullscreen workshop" title="Fullscreen workshop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button>
    </div>
    <div id="room" class="room">
      <div class="room-back" aria-hidden="true">
        <i class="window-weather upper-window"></i><i class="window-weather west-window"></i><i class="window-weather east-window"></i>
      </div>
      <canvas id="factory-map" role="application" aria-label="Workshop camera. Use arrows to pan, plus and minus to zoom, or focus a station from the labels." tabindex="0"></canvas>
      <div id="station-labels" class="station-labels" aria-label="Workshop stations"></div>
      <div class="scene-hud">
        <div class="status-lamp"><i aria-hidden="true"></i><span id="active-stage">Line ready</span></div>
        <span class="stamp-stat"><output id="completed">0 / 5</output><span> dispatched</span><span class="meter-divider"></span><output id="clock">0.00 s</output></span>
      </div>
      <div class="camera-controls" aria-label="Camera">
        <button id="zoom-out" type="button" aria-label="Zoom out" title="Zoom out">−</button>
        <button id="zoom-in" type="button" aria-label="Zoom in" title="Zoom in">+</button>
        <button id="overview" type="button" title="Reset camera">Overview</button>
      </div>
      <button id="delivery" class="delivery" type="button" aria-expanded="false" aria-label="Inspect the last dispatched toy" hidden>
        <img id="delivery-img" alt="">
        <div><p class="eyebrow">Dispatch shelf</p><strong id="delivery-title"></strong><small id="delivery-note"></small></div>
      </button>
    </div>
    <div class="workshop-console">
      <div class="floor-nav" aria-label="Production levels">
        <button type="button" data-level="0">Intake</button><button type="button" data-level="1">Clockwork</button><button type="button" data-level="2">Finishing</button>
      </div>
      <div class="console-settings">
        <label class="inline">Layout <select id="topology"></select></label>
        <label class="inline">Toy <select id="product"></select></label>
        <label class="inline">Camera <select id="follow"><option value="">Free camera</option><option value="marble">Follow marble</option><option value="toy">Follow toy</option><option value="failed">Focus failure</option></select></label>
        <label class="inline">Speed <select id="speed"><option value=".25">¼×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
        <button id="play-small" type="button">Start</button><button id="step" type="button" title="Advance one 1/120 s tick">Step</button><button id="reset" type="button">Reset</button>
      </div>
    </div>
    <p id="feedback" role="status" aria-live="polite"></p>
  </section>
  <div class="workbenches">
    <aside id="inspector" class="inspector" aria-label="Station inspection" hidden>
      <header class="section-head"><div><p class="eyebrow" id="inspection-mode">On the workbench</p><h2 id="detail-title">Ramp and latch</h2></div><button id="close-inspector" type="button" aria-label="Close station inspection">×</button></header>
      <div class="station-navigation"><button id="previous-station" type="button" aria-label="Previous station">‹</button><button id="station-focus" type="button">Focus station</button><button id="next-station" type="button" aria-label="Next station">›</button></div>
      <label class="field">Mechanism <select id="component"></select></label>
      <div class="component-status"><span>Observed state</span><strong id="component-state"></strong><p id="component-reading" class="note"></p><p id="detail-reading" class="note"></p></div>
      <div class="fault-controls">
        <label class="field">Failure <select id="fault"></select></label>
        <label class="field">Severity <input id="severity" type="range" min="5" max="100" value="100"><output id="severity-label">100%</output></label>
        <label class="field">Duration (s, 0 for permanent) <input id="duration" type="number" min="0" max="180" value="0" step=".1"></label>
        <button id="inject" class="danger" type="button">Jam the mechanism</button>
      </div>
      <div class="diagnose-actions">
        <button id="diagnose" type="button">Diagnose</button><button id="plan" class="primary" type="button">Find recovery</button><button id="apply" type="button" disabled>Apply plan</button>
      </div>
      <label class="overlay-option"><input id="causal-overlay" type="checkbox"> Show observed dependencies and repair sequence</label>
      <div id="diagnosis-results" class="analysis" hidden></div>
      <div id="plan-results" class="analysis" hidden></div>
      <details class="manual"><summary>Manual interventions</summary>
        <label class="field">Action <select id="manual-action"></select></label>
        <p id="action-note" class="note"></p>
        <div class="button-row"><button id="manual-apply" type="button">Apply action</button><button id="add-challenge" type="button">Add to challenge</button></div>
      </details>
    </aside>
  <section id="lab" class="lower" aria-label="Engineering lab" hidden>
    <header class="section-head"><div><p class="eyebrow">Experiments &amp; records</p><h2>Engineering lab</h2></div><button id="close-lab" type="button">Close lab</button></header>
    <dl class="gauges"><div><dt>In progress</dt><dd id="unfinished">0</dd></div><div><dt>Rejected</dt><dd id="rejected">0</dd></div><div><dt>Repair budget</dt><dd id="cash">€500</dd></div></dl>
    <p id="flow-status" class="note lab-flow"></p>
    <div class="lab-controls">
      <label class="inline">Demonstration <select id="scenario"></select></label>
      <p id="scenario-note" class="scenario-note"></p>
    </div>
    <nav class="tabs" aria-label="Factory reports">
      <button type="button" data-tab="events" aria-pressed="true">Event timeline</button>
      <button type="button" data-tab="experiment" aria-pressed="false">€500 challenge</button>
      <button type="button" data-tab="config" aria-pressed="false">Configuration &amp; replay</button>
    </nav>
    <section id="events-panel" class="report-panel">
      <header class="section-head"><div><p class="eyebrow">Causal event log</p><h2>What happened?</h2></div><output id="loss"></output></header>
      <p class="note">Select a row to inspect its mechanism. Dependency markers identify simulated blockages. Diagnostic scores are a separate analysis.</p>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Recent factory events"><table><thead><tr><th>At</th><th>Mechanism</th><th>Event</th><th>Workpiece / cause</th></tr></thead><tbody id="events"></tbody></table></div>
    </section>
    <section id="experiment-panel" class="report-panel" hidden>
      <header class="section-head"><div><p class="eyebrow">Paired Monte Carlo trials</p><h2>Can €500 buy 99% reliability?</h2></div></header>
      <p class="note">Success means every requested piece is dispatched correctly by the configured deadline. Costs and fault rates are illustrative. Evidence for the target requires a 95% Wilson lower bound of at least 99%.</p>
      <div class="button-row">
        <label class="inline">Trials <select id="trials"><option value="100">100</option><option value="1000">1,000</option><option value="10000">10,000</option></select></label>
        <button id="run-challenge" class="primary" type="button">Compare repair plans</button><button id="run-layouts" type="button">Compare layouts</button>
      </div>
      <div id="challenge-cart" class="note"></div>
      <button id="clear-cart" type="button">Clear challenge plan</button>
      <div id="experiment-results" class="experiment-results"></div>
    </section>
    <section id="config-panel" class="report-panel" hidden>
      <header class="section-head"><div><p class="eyebrow">Deterministic replay</p><h2>Configuration &amp; exports</h2></div></header>
      <form id="config-form">
        <div class="fields">
          <label class="field">Seed <input id="seed" type="number" min="0" max="4294967295" step="1" required></label>
          <label class="field">Order quantity <input id="quantity" type="number" min="1" max="16" step="1" required></label>
          <label class="field">Deadline (s) <input id="horizon" type="number" min="15" max="180" step=".1" required></label>
          <label class="field">Repair budget (€) <input id="budget" type="number" min="0" max="1500" step="1" required></label>
          <label class="field">Ramp angle (rad) <input id="slope" type="number" min=".18" max=".48" step=".01" required></label>
          <label class="field">Rolling resistance <input id="rolling" type="number" min="0" max=".14" step=".001" required></label>
          <label class="check"><input id="stochastic" type="checkbox"> Enable synthetic stochastic faults</label>
        </div>
        <div class="button-row"><button class="primary" type="submit">Apply &amp; restart</button><button id="save-local" type="button">Save draft locally</button><button id="replay" type="button">Replay event schedule</button></div>
      </form>
      <div class="button-row exports">
        <button id="export-config" type="button">Configuration JSON</button>
        <button id="export-result" type="button">Run results JSON</button>
        <button id="export-study" type="button" disabled>Experiment JSON</button>
        <button id="import" type="button">Import JSON</button><input id="file" type="file" accept=".json,application/json" hidden>
      </div>
      <p class="note">Restart returns to the loaded starting configuration. Replay includes all injected faults and queued interventions from this run.</p>
    </section>
  </section>
  </div>
  <div id="busy" class="busy" role="status" hidden><span id="busy-text"></span><progress id="progress" max="1" value="0" aria-label="Experiment progress"></progress><button id="cancel" type="button">Cancel</button></div>
  <footer><span>Goldberg’s toy factory · Advent of AI Slop Day 6</span><span>Illustrative engineering simulation</span></footer>
`;
