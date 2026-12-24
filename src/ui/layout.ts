export const markup=`
  <header class="masthead">
    <div class="edition"><span>THE CHRISTMAS WORKSHOP</span><span>PHASE 1 / TECHNICAL PREVIEW</span></div>
    <h1>The Machine That Fixes Itself</h1>
    <p class="subtitle">An unnecessarily complicated Christmas factory.</p>
    <p class="tagline">Break it. Watch it think. Make it work again.</p>
  </header>
  <div class="controls" aria-label="Factory controls">
    <div class="transport">
      <button id="play" class="primary" type="button">Start machine</button>
      <button id="step" type="button" title="Advance one 1/120 s tick">Step</button>
      <button id="reset" type="button">Reset</button>
      <label class="inline">Speed <select id="speed"><option value=".25">¼×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
    </div>
    <div class="selectors">
      <label class="inline">Layout <select id="topology"></select></label>
      <label class="inline">Product <select id="product"></select></label>
      <label class="inline">Demonstration <select id="scenario"></select></label>
    </div>
  </div>
  <p id="scenario-note" class="scenario-note"></p>
  <div class="workspace">
    <section class="machine" aria-labelledby="line-title">
      <header class="section-head"><div><p class="eyebrow">On the factory floor</p><h2 id="line-title">Production line</h2></div><output id="clock">0.00 s</output></header>
      <dl class="gauges"><div><dt>Correct toys</dt><dd id="completed">0</dd></div><div><dt>In progress</dt><dd id="unfinished">0</dd></div><div><dt>Rejected</dt><dd id="rejected">0</dd></div><div><dt>Repair budget</dt><dd id="cash">€500</dd></div></dl>
      <div class="machine-board">
        <svg id="factory-map" role="group" aria-label="Selectable factory mechanisms and production connections"></svg>
      </div>
      <div class="machine-key"><span class="key-active">Active</span><span class="key-degraded">Degraded</span><span class="key-failed">Failed</span><span class="key-off">Idle or bypassed</span></div>
      <div class="stage-status"><p id="active-stage"></p><p id="flow-status" class="note"></p></div>
      <div class="bench">
        <div><p class="eyebrow">Mechanics bench</p><h3 id="detail-title">Ramp and latch</h3><p id="detail-reading" class="note"></p></div>
        <svg id="mechanics-view" viewBox="0 0 360 128" role="img" aria-label="Selected station mechanics or workpiece travel"></svg>
      </div>
    </section>
    <aside class="inspector" aria-label="Fault and recovery controls">
      <header class="section-head"><div><p class="eyebrow">Reliability desk</p><h2>Break &amp; repair</h2></div></header>
      <label class="field">Mechanism <select id="component"></select></label>
      <div class="component-status"><span>Observed state</span><strong id="component-state"></strong><p id="component-reading" class="note"></p></div>
      <div class="fault-controls">
        <label class="field">Failure <select id="fault"></select></label>
        <label class="field">Severity <input id="severity" type="range" min="5" max="100" value="100"><output id="severity-label">100%</output></label>
        <label class="field">Duration (s, 0 for permanent) <input id="duration" type="number" min="0" max="180" value="0" step=".1"></label>
        <button id="inject" class="danger" type="button">Inject fault</button>
      </div>
      <div class="diagnose-actions">
        <button id="diagnose" type="button">Diagnose</button><button id="plan" class="primary" type="button">Find recovery</button><button id="apply" type="button" disabled>Apply plan</button>
      </div>
      <div id="diagnosis-results" class="analysis" hidden></div>
      <div id="plan-results" class="analysis" hidden></div>
      <details class="manual"><summary>Manual interventions</summary>
        <label class="field">Action <select id="manual-action"></select></label>
        <p id="action-note" class="note"></p>
        <div class="button-row"><button id="manual-apply" type="button">Apply action</button><button id="add-challenge" type="button">Add to challenge</button></div>
      </details>
      <p id="feedback" role="status" aria-live="polite"></p>
    </aside>
  </div>
  <section class="lower" aria-label="Experiments and logs">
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
  <div id="busy" class="busy" role="status" hidden><span id="busy-text"></span><progress id="progress" max="1" value="0" aria-label="Experiment progress"></progress><button id="cancel" type="button">Cancel</button></div>
  <footer><span>Goldberg’s toy factory · Advent of AI Slop Day 6</span><span>Illustrative engineering simulation</span></footer>
`;
