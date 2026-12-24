import './style.css';
import { actions, actionCost, canAct, modelVersion, preset, scenarioInfo, scenarios, validateConfig } from './engine/config.js';
import type { Action, ActionKind, Configuration, Scenario } from './engine/config.js';
import { diagnose } from './engine/diagnostics.js';
import type { challenge, complexityStudy, Summary } from './engine/experiments.js';
import { configurations, toys } from './engine/factory.js';
import type { Complexity, Product } from './engine/factory.js';
import { HZ, ticks } from './engine/mechanics.js';
import { publicContext } from './engine/planner.js';
import type { Plan } from './engine/planner.js';
import { FactoryEngine } from './engine/production.js';
import { decodeConfig, encodeConfig, exportRun, savedKey } from './engine/record.js';
import { compatible, faults } from './engine/reliability.js';
import type { FaultKind } from './engine/reliability.js';
import { markup } from './ui/layout.js';
import { Schematic } from './ui/schematic.js';
import type { Job } from './worker.js';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = (id: string) => document.querySelector<SVGSVGElement>('#' + id)!;
const select = (id: string) => el<HTMLSelectElement>(id);
const input = (id: string) => el<HTMLInputElement>(id);
const button = (id: string) => el<HTMLButtonElement>(id);
const say = (id: string, value: string) => {const node = el(id); if (node.textContent !== value) node.textContent = value;};
const bind = (id: string, run: () => void) => button(id).addEventListener('click', run);
const number = (id: string) => input(id).valueAsNumber;
const percent = (n: number) => (n * 100).toFixed(2) + '%';
const seconds = (n: number) => (n / HZ).toFixed(2) + ' s';
const money = (n: number) => '€' + n.toFixed(0);
const format = (n: number | null, digits = 1) => n === null ? '—' : n.toFixed(digits);
const shorten = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const populate = (id: string, data: [string, string][]) => {
  const box = select(id), before = box.value;
  box.replaceChildren(...data.map(([key, title]) => new Option(title, key)));
  if (data.some(([key]) => key === before)) box.value = before;
};
const create = (tag: string, value: string) => {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
};

el('app').innerHTML = markup;
let scenario: Scenario | '' = 'perfect';
let startupMessage = '';
let initial = preset('perfect');
try {
  const saved = localStorage.getItem(savedKey);
  if (saved) {
    initial = decodeConfig(saved);
    scenario = '';
    startupMessage = 'Loaded your saved factory configuration.';
  }
} catch {startupMessage = 'The saved configuration could not be loaded.';}
let engine = new FactoryEngine(initial), reference = cleanReference();
let selected = 'ramp';
let playing = false, previous = 0, lastDraw = 0, carry = 0, lastEvent = -1;
let worker: Worker | null = null, workerKind: Job['kind'] | null = null, plan: Plan | null = null;
let cart: Action[] = [];
let lastStudy: unknown = null;
const schematic = new Schematic(svg('factory-map'), svg('mechanics-view'), inspect);

function cleanReference() {
  return new FactoryEngine({...engine.replayConfig(), stochastic: false, faults: [], interventions: []}, false);
}
function options() {
  const cfg = engine.replayConfig();
  select('topology').value = cfg.topology;
  select('product').value = cfg.product;
  select('scenario').value = scenario;
  say('scenario-note', scenario ? scenarioInfo[scenario].description :
    'Custom experiment. Select a demonstration to restore a reproducible starting point.');
  for (const [key, value] of Object.entries({seed: cfg.seed, quantity: cfg.quantity, horizon: cfg.horizon / HZ,
    budget: cfg.budget, slope: cfg.mechanics.slope, rolling: cfg.mechanics.rolling})) input(key).value = String(value);
  input('stochastic').checked = cfg.stochastic;
}
function nodeName(id: string) {return engine.topology.nodes.find(node => node.id === id)?.name ?? id;}
function cost(action: Action) {return actionCost(action, engine.topology.nodes.find(node => node.id === action.node)!);}
function label(action: Action) {return actions[action.kind].label + ' · ' + nodeName(action.node);}
function notice(message: string) {say('feedback', message);}
function catchError(error: unknown) {notice(error instanceof Error ? error.message : 'The simulation could not complete.');}
function inspect(id: string) {
  const node = engine.topology.nodes.find(item => item.id === id);
  if (!node) return;
  selected = id;
  select('component').value = id;
  schematic.select(id);
  populate('fault', compatible(node).map(kind => [kind, faults[kind].label]));
  populate('manual-action', (Object.keys(actions) as ActionKind[]).filter(kind => canAct({kind, node: id}, engine.topology))
    .map(kind => [kind, actions[kind].label]));
  updateAction();
  draw();
}
function updateAction() {
  const kind = select('manual-action').value as ActionKind;
  const action = actions[kind];
  say('action-note', action ? [money(cost({kind, node: selected})), action.seconds + ' s', action.effect].join(' · ') : '');
}
function updateCart() {
  const spent = cart.reduce((total, action) => total + cost(action), 0);
  say('challenge-cart', [cart.length ? cart.map(label).join(' / ') : 'No interventions selected.',
    money(spent) + ' planned, ' + money(500 - spent) + ' remaining.'].join(' '));
  button('clear-cart').disabled = !cart.length;
}
function clearPlan() {
  plan = null;
  button('apply').disabled = true;
  el('plan-results').hidden = true;
  el('diagnosis-results').hidden = true;
}
function start(config: Configuration) {
  endWorker();
  setPlaying(false);
  engine = new FactoryEngine(config);
  reference = cleanReference();
  carry = 0;
  lastEvent = -1;
  clearPlan();
  cart = [];
  updateCart();
  lastStudy = null;
  el('experiment-results').replaceChildren();
  button('export-study').disabled = true;
  populate('component', engine.topology.nodes.map(node => [node.id, node.name]));
  inspect('ramp');
  options();
}
function setPlaying(next: boolean) {
  playing = next;
  previous = 0;
  say('play', next ? 'Pause' : engine.tick ? 'Resume' : 'Start machine');
}
function drawLog() {
  const entries = engine.history();
  const id = entries.at(-1)?.id ?? 0;
  if (lastEvent === id) return;
  lastEvent = id;
  el('events').replaceChildren(...entries.slice(-26).reverse().map(entry => {
    const row = document.createElement('tr');
    const station = document.createElement('td');
    if (entry.node) {
      const shortcut = create('button', nodeName(entry.node));
      shortcut.setAttribute('type', 'button');
      shortcut.addEventListener('click', () => inspect(entry.node!));
      station.append(shortcut);
    } else station.textContent = 'Factory';
    if (entry.type === 'fault injected') row.dataset.fault = 'true';
    row.append(create('td', seconds(entry.tick) + ' · #' + entry.id), station,
      create('td', shorten(entry.type) + ' · ' + entry.detail),
      create('td', [entry.job === null ? '' : 'Toy ' + entry.job, entry.cause === null ? '' : 'cause #' + entry.cause].filter(Boolean).join(' · ') || '—'));
    return row;
  }));
}
function draw() {
  const stats = engine.metrics(), observations = engine.observations();
  const here = observations.find(o => o.id === selected);
  const active = observations.filter(o => o.job !== null && (o.state === 'active' || o.state === 'degraded'));
  say('clock', seconds(engine.tick));
  say('completed', stats.correct + ' / ' + engine.config.quantity);
  say('unfinished', String(stats.unfinished));
  say('rejected', String(stats.scrap + stats.defective));
  say('cash', money(engine.cash));
  say('active-stage', engine.isDeadlocked ? 'Line stalled' : stats.success ? 'Order complete' :
    engine.stopped ? 'Deadline reached' : active.length ? active.map(o => nodeName(o.id)).slice(0, 3).join(' · ') : 'Line ready');
  say('flow-status', stats.throughput.toFixed(1) + ' correct toys/min · ' + stats.energyJ.toFixed(1) + ' J energy proxy · ' +
    (stats.downtime).toFixed(1) + ' s blocked or stalled');
  say('detail-title', nodeName(selected));
  if (here) {
    say('component-state', shorten(here.state));
    say('component-reading', [shorten(here.signal), here.speed === null ? 'Speed unavailable' : (here.speed * 100).toFixed(0) + '% drive',
      here.age ? here.age.toFixed(1) + ' s signal age' : '', here.blockedBy ? 'Depends on ' + nodeName(here.blockedBy) : ''].filter(Boolean).join(' · '));
    say('detail-reading', [here.job === null ? 'No piece at station' : 'Toy ' + here.job,
      here.queued + ' queued', here.probe ? 'Hand probe sees ' + here.probe : ''].filter(Boolean).join(' · '));
  }
  reference.advance(Math.max(0, engine.tick - reference.tick));
  say('loss', Math.max(0, reference.metrics().correct - stats.correct) + ' fewer correct toys than clean reference');
  button('play').disabled = engine.stopped;
  button('step').disabled = engine.stopped || playing;
  button('inject').disabled = engine.stopped || !select('fault').value;
  button('manual-apply').disabled = engine.stopped;
  button('apply').disabled = engine.stopped || !plan?.actions.length;
  schematic.draw(engine);
  if (!el('events-panel').hidden) drawLog();
}
function frame(now: number) {
  if (playing && !document.hidden) {
    try {
      if (previous) carry += Math.min(.15, (now - previous) / 1000) * HZ * Number(select('speed').value);
      previous = now;
      if (carry >= 1) {
        const whole = Math.floor(carry);
        engine.advance(whole);
        carry -= whole;
      }
      if (engine.awaitingIntervention || engine.stopped) {
        setPlaying(false);
        draw();
        if (engine.isDeadlocked && !engine.stopped) notice('The line stalled. Inspect the symptoms and find a recovery.');
      } else if (now - lastDraw >= 32) {
        draw();
        lastDraw = now;
      }
    } catch (error) {setPlaying(false); catchError(error);}
  }
  requestAnimationFrame(frame);
}

function showDiagnosis() {
  const found = diagnose(engine.topology, engine.observations());
  const result = el('diagnosis-results');
  result.hidden = false;
  result.replaceChildren(create('h3', 'Diagnostic hypotheses'));
  if (!found.ranked.length) {
    result.append(create('p', 'Available readings do not identify a fault. An inspection may provide more evidence.'));
    return;
  }
  result.append(create('p', found.ambiguous ? 'Several hypotheses fit the observations.' : 'Ranked by consistency with visible readings.'));
  const list = document.createElement('ol');
  for (const hypothesis of found.ranked.slice(0, 3)) {
    const item = document.createElement('li');
    item.append(create('strong', hypothesis.causes.map(c => nodeName(c.node) + ' · ' + faults[c.kind].label).join(' + ')));
    if (hypothesis.supports.length) item.append(create('small', hypothesis.supports.slice(0, 2).join(' ')));
    if (hypothesis.contradicts.length) item.append(create('small', 'Against this reading · ' + hypothesis.contradicts.slice(0, 2).join(' ')));
    list.append(item);
  }
  result.append(list, create('p', 'Baseline · ' + (found.baseline.map(c => nodeName(c.node) + ' · ' + faults[c.kind].label).join(', ') || 'No candidate')));
}
function showPlan(result: Plan) {
  plan = result;
  const output = el('plan-results');
  output.hidden = false;
  output.replaceChildren(create('h3', shorten(result.status)),
    create('p', result.actions.length ? result.actions.map(label).join(' → ') + ' · ' + money(result.cost) +
      ' · ' + result.duration.toFixed(1) + ' s service' : 'No intervention was selected.'),
    create('p', 'Fresh-order forecast · ' + result.current.success + '/' + result.current.runs + ' successful before, ' +
      result.expected.success + '/' + result.expected.runs + ' after. ' + result.searchCount + ' candidates tested.'),
    create('p', result.assumptions));
  draw();
}
function setTab(tab: string) {
  for (const control of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    const active = control.dataset.tab === tab;
    control.setAttribute('aria-pressed', String(active));
    el(control.dataset.tab + '-panel').hidden = !active;
  }
  if (tab === 'events') drawLog();
}
function tableRow(container: HTMLElement, tag: string, values: string[]) {
  const row = document.createElement('tr');
  row.append(...values.map(value => create(tag, value)));
  container.append(row);
}
function report(rows: {label: string; metrics: Summary}[], intro: string) {
  const output = el('experiment-results'), wrap = create('div', '');
  wrap.className = 'table-wrap';
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', 'Experiment comparison');
  const table = document.createElement('table'), head = document.createElement('thead'), body = document.createElement('tbody');
  tableRow(head, 'th', ['Plan', 'Reliability (95% interval)', 'Correct toys/min', 'Mean downtime', 'Defects or scrap', 'Censored', 'Mean repair cost']);
  for (const {label, metrics: m} of rows) tableRow(body, 'td', [label, percent(m.reliability) + ' (' + m.interval.map(percent).join('–') + ')',
    format(m.throughput), format(m.downtime) + ' s', m.defectRate === null ? '—' : percent(m.defectRate),
    m.censored + ' / ' + m.trials, money(m.repairCost)]);
  table.append(head,body);
  wrap.append(table);
  const details = create('details', ''), list = document.createElement('ul');
  details.append(create('summary', 'Completion times and maintenance'));
  for (const {label, metrics: m} of rows) {
    list.append(create('li', label + ' · Successful orders ' + m.success + '/' + m.trials +
      ' · Mean/median/P90/P95 (s) ' + [m.meanCompletion,m.medianCompletion,m.p90,m.p95].map(n => format(n)).join(' / ') +
      ' · Availability ' + percent(m.availability) + ' · Mean repair time ' + format(m.meanRepairTime) + ' s' +
      ' · Mean fault events ' + format(m.meanFaultEvents,2)));
  }
  details.append(list);
  output.replaceChildren(create('p', intro), wrap, details);
}
function endWorker() {
  worker?.terminate();
  worker = null;
  workerKind = null;
  el('busy').hidden = true;
}
function run(job: Job) {
  endWorker();
  el('busy').hidden = false;
  say('busy-text', job.kind === 'plan' ? 'Finding a recovery plan…' : 'Running paired trials…');
  const progress = el<HTMLProgressElement>('progress');
  progress.removeAttribute('value');
  try {
    const running = new Worker(new URL('./worker.ts', import.meta.url), {type: 'module'});
    worker = running;
    workerKind = job.kind;
    running.onmessage = ({data}) => {
      if (worker !== running) return;
      if (data.type === 'progress') {
        progress.max = data.total;
        progress.value = data.done;
        say('busy-text', 'Trials ' + data.done.toLocaleString() + ' / ' + data.total.toLocaleString());
        return;
      }
      endWorker();
      if (data.type === 'error') {notice(data.message); return;}
      if (job.kind === 'plan') {showPlan(data.result as Plan); return;}
      if (job.kind === 'challenge') {
        const {plan: automatic, evaluation} = data.result as ReturnType<typeof challenge>;
        report(evaluation.arms, 'Actions at ' + evaluation.interventionSeconds + ' s. Automated plan · ' +
          (automatic.actions.map(label).join(' → ') || 'none') + '. ' + money(automatic.cost) + ' planned, ' +
          money(500 - automatic.cost) + ' remaining. ' + evaluation.arms.map(arm => arm.label +
            (arm.metrics.interval[0] >= .99 ? ' meets' : ' has insufficient evidence for') + ' the 99% target.').join(' '));
      } else {
        const rows = data.result as ReturnType<typeof complexityStudy>;
        report(rows.map(row => ({label: shorten(row.layout), metrics: row.summary})),
          'Equivalent orders and shared seed streams. Each layout uses its own machinery and synthetic failure opportunities.');
      }
      lastStudy = {schemaVersion: 1, modelVersion, experiment: job.kind, configuration: job.config, trials: job.trials, results: data.result};
      button('export-study').disabled = false;
    };
    running.onerror = () => {endWorker(); notice('The browser could not start the simulation worker.');};
    running.postMessage(job);
  } catch (error) {endWorker(); catchError(error);}
}
function json(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

populate('topology', configurations.map(id => [id, shorten(id)]));
populate('product', (Object.keys(toys) as Product[]).map(id => [id, toys[id].name]));
populate('scenario', [['', 'Custom experiment'], ...scenarios.map((id): [string, string] => [id, scenarioInfo[id].name])]);
start(initial);
if (startupMessage) notice(startupMessage);
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => {previous = 0;});
bind('play', () => {if (!playing && workerKind === 'plan') endWorker(); if (!playing && plan) clearPlan(); setPlaying(!playing); draw();});
bind('step', () => {if (workerKind === 'plan') endWorker(); clearPlan(); engine.advance(1); setPlaying(false); draw();});
bind('reset', () => {start(initial); notice('Returned to the starting configuration.');});
select('component').addEventListener('change', () => inspect(select('component').value));
select('manual-action').addEventListener('change', updateAction);
input('severity').addEventListener('input', () => say('severity-label', input('severity').value + '%'));
select('scenario').addEventListener('change', () => {
  scenario = select('scenario').value as Scenario | '';
  if (scenario) {initial = preset(scenario); start(initial);}
  options();
});
for (const name of ['topology','product'] as const) select(name).addEventListener('change', () => {
  const layout = select('topology').value as Complexity;
  initial = validateConfig({...engine.replayConfig(), topology: layout, product: select('product').value as Product, faults: [], interventions: []});
  scenario = '';
  start(initial);
});
bind('inject', () => {
  try {
    setPlaying(false);
    if (workerKind === 'plan') endWorker();
    clearPlan();
    const duration = number('duration');
    engine.inject({node: selected, kind: select('fault').value as FaultKind, at: engine.tick + 1,
      duration: duration === 0 ? null : Math.max(1, ticks(duration)), severity: number('severity') / 100});
    engine.advance(1);
    notice('Fault injected at ' + nodeName(selected) + '. Resume to follow its effects.');
    draw();
  } catch (error) {catchError(error);}
});
bind('diagnose', () => {setPlaying(false); showDiagnosis(); draw();});
bind('plan', () => {
  setPlaying(false);
  clearPlan();
  showDiagnosis();
  draw();
  run({kind:'plan', context: publicContext(engine.config, engine.cash), observations:engine.observations()});
});
function apply(actionsToRun: Action[]) {
  try {
    if (workerKind === 'plan') endWorker();
    engine.schedule(actionsToRun);
    clearPlan();
    notice('Intervention queued. Watch the line as service finishes.');
    setPlaying(true);
    draw();
  } catch (error) {catchError(error);}
}
bind('apply', () => {if (plan) apply(plan.actions);});
bind('manual-apply', () => apply([{node: selected, kind: select('manual-action').value as ActionKind}]));
bind('add-challenge', () => {
  const action = {node: selected, kind: select('manual-action').value as ActionKind};
  if (cart.some(a => a.kind === action.kind && a.node === action.node)) {notice('That action is already in the challenge plan.'); return;}
  if (cart.reduce((total, a) => total + cost(a), cost(action)) > 500) {notice('The challenge permits a maximum of €500.'); return;}
  cart.push(action);
  updateCart();
  setTab('experiment');
  notice('Added ' + label(action) + ' to the challenge.');
});
for (const tab of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) tab.addEventListener('click', () => setTab(tab.dataset.tab!));
bind('clear-cart', () => {cart = []; updateCart();});
const trials = () => Number(select('trials').value);
bind('run-challenge', () => run({kind: 'challenge', config: engine.replayConfig(), trials: trials(), user: [...cart]}));
bind('run-layouts', () => run({kind: 'complexity', config: engine.replayConfig(), trials: trials()}));
bind('cancel', () => {endWorker(); notice('Experiment cancelled.');});
el('config-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const current = engine.replayConfig();
    initial = validateConfig({...current, seed:number('seed'), quantity:number('quantity'), horizon:ticks(number('horizon')),
      budget:number('budget'), stochastic:input('stochastic').checked, mechanics:{...current.mechanics, slope:number('slope'), rolling:number('rolling')}});
    scenario = '';
    start(initial);
    notice('Applied settings and restarted the simulation.');
  } catch (error) {catchError(error);}
});
bind('save-local', () => {
  try {localStorage.setItem(savedKey, encodeConfig(engine.replayConfig())); notice('Saved this configuration on this browser.');}
  catch {notice('Local storage is unavailable. Use Configuration JSON to keep this experiment.');}
});
bind('replay', () => {start(engine.replayConfig()); notice('Ready to replay the recorded event schedule.');});
bind('export-config', () => json('factory-configuration.json', encodeConfig(engine.replayConfig())));
bind('export-result', () => json('factory-run.json', JSON.stringify(exportRun(engine), null, 2)));
bind('export-study', () => {if (lastStudy) json('factory-experiment.json', JSON.stringify(lastStudy, null, 2));});
bind('import', () => input('file').click());
input('file').addEventListener('change', async () => {
  const file = input('file').files?.[0];
  input('file').value = '';
  if (!file) return;
  try {
    if (file.size > 1000000) throw new Error('Choose a configuration or results JSON under 1 MB.');
    initial = decodeConfig(await file.text());
    scenario = '';
    start(initial);
    notice('Loaded the experiment configuration. Local storage was left as saved.');
  } catch (error) {catchError(error);}
});
