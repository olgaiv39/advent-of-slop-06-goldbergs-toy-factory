import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { initialConfig, preset, validateConfig } from '../.engine-build/config.js';
import { diagnose, keyFor } from '../.engine-build/diagnostics.js';
import { challenge, compare, complexityStudy, demonstrationCase, diagnosticBenchmark, wilson } from '../.engine-build/experiments.js';
import { configurations, topology } from '../.engine-build/factory.js';
import { HZ, impact, nominalMechanics, rig, solveMechanism, ticks } from '../.engine-build/mechanics.js';
import { planRecovery, publicContext, trialSeed } from '../.engine-build/planner.js';
import { FactoryEngine, QUEUE_LIMIT } from '../.engine-build/production.js';
import { decodeConfig, encodeConfig, exportRun } from '../.engine-build/record.js';
import { compatible, faults } from '../.engine-build/reliability.js';

const physical = {...nominalMechanics, weight: .8, obstruction: 1, springFactor: 1};
const split = metrics => {const {energyJ, ...rest} = metrics; return [rest, energyJ];};
const run = config => new FactoryEngine(config).run();

test('tick playback, exact event jumps and seeded runs agree', () => {
  const config = {...preset('cascade'), stochastic: true, seed: 3462};
  const fixed = new FactoryEngine(config), fast = new FactoryEngine(config);
  while (!fixed.stopped) fixed.advance(1);
  fast.run();
  const [a, energyA] = split(fixed.metrics()), [b, energyB] = split(fast.metrics());
  assert.deepEqual(a, b);
  assert.ok(Math.abs(energyA - energyB) < 1e-8);
  assert.deepEqual(fixed.workpieces(), fast.workpieces());
  assert.deepEqual(fast.metrics(), run(config));
  assert.deepEqual(fast.history().filter(e => e.type !== 'propagation'), fixed.history().filter(e => e.type !== 'propagation'));
  assert.throws(() => fast.advance(-1));
});

test('swept collision dissipates energy and triggers the latch only after impact', () => {
  const result = impact(2.5, 0, .28);
  assert.ok(result.omega > 0 && result.impulse > 0);
  assert.ok(Math.abs((result.speed - result.omega * rig.leverArm) + 2.5 * .28) < 1e-12);
  assert.ok(.5 * rig.mass * result.speed ** 2 + .5 * rig.inertia * result.omega ** 2 < .5 * rig.mass * 2.5 ** 2);
  assert.equal(impact(0, 1, .2).impulse, 0);
  const motion = solveMechanism('marble', physical);
  assert.ok(motion.trigger && motion.collision > 0 && motion.ticks > motion.collision);
  assert.ok(motion.poses[motion.collision].travel >= rig.length - 1e-12);
  assert.ok(motion.poses.at(-1).angle >= rig.triggerAngle);
  assert.equal(solveMechanism('marble', {...physical, obstruction: .4}).collision, null);
  assert.equal(solveMechanism('spring', {...physical, springFactor: .12}).trigger, false);
  assert.equal(solveMechanism('spring', physical).trigger, true);
});

test('mechanical envelopes keep positions, velocities and spin finite at extreme settings', () => {
  for (const slope of [.18, .48]) for (const rolling of [0, .14]) for (const springFactor of [.12, 1]) {
    const profile = {...physical, slope, rolling, springFactor, restitution:.7};
    for (const kind of ['marble','spring']) {
      const motion = solveMechanism(kind, profile);
      assert.ok(motion.ticks <= HZ * 5);
      assert.ok(motion.poses.every(p => Object.values(p).every(Number.isFinite) &&
        p.travel <= rig.length + 1e-12 && p.angle >= 0 && p.angle <= rig.travelLimit && Math.abs(p.speed) < 5));
    }
  }
});

test('topologies have 8, 14 and 22 mechanisms and all toys maintain workpiece invariants', () => {
  assert.deepEqual(configurations.map(id => topology(id).nodes.length), [8,14,22]);
  for (const layout of configurations) for (const product of ['locomotive','horse','musicBox']) {
    const engine = new FactoryEngine({...initialConfig(), topology:layout, product, quantity:7, horizon:ticks(150)});
    while (!engine.stopped) {
      engine.advance(11);
      const readings = engine.observations(), operations = readings.filter(o => o.job !== null);
      assert.ok(readings.every(o => o.queued >= 0 && o.queued <= QUEUE_LIMIT));
      assert.equal(new Set(operations.map(p => p.job)).size, operations.length);
      const resources = operations.filter(o => ['active','degraded'].includes(o.state))
        .map(o => engine.topology.nodes.find(n => n.id === o.id).resource);
      assert.equal(new Set(resources).size, resources.length);
    }
    const pieces = engine.workpieces();
    assert.equal(new Set(pieces.map(p => p.id)).size, 7);
    assert.ok(pieces.every(p => p.reworks <= 1));
    assert.ok(pieces.filter(p => p.status === 'complete').every(p => p.built && p.painted && p.passed && p.packed && p.visited.at(-1) === 'chute'));
    assert.equal(pieces.length, engine.metrics().correct + engine.metrics().scrap + engine.metrics().defective + engine.metrics().unfinished);
  }
});

test('physical obstruction blocks trigger, propagates causally, and can be repaired from deadlock', () => {
  const configuration = initialConfig();
  const engine = new FactoryEngine(configuration);
  engine.inject({node:'ramp', kind:'obstruction', at:ticks(.31), duration:null, severity:1});
  engine.advance(ticks(10));
  assert.equal(engine.isDeadlocked, true);
  assert.equal(engine.metrics().correct, 0);
  assert.equal(engine.history().some(e => e.type === 'physical trigger'), false);
  const cause = engine.history().find(e => e.type === 'fault injected');
  assert.ok(cause && engine.history().some(e => e.type === 'propagation' && e.cause === cause.id));
  const result = planRecovery(publicContext(configuration, engine.cash), engine.observations());
  assert.ok(result.actions.some(a => a.node === 'ramp' && ['repair','replace'].includes(a.kind)));
  engine.schedule(result.actions);
  assert.ok(engine.run().success);
  assert.equal(engine.history().some(e => e.type === 'collision'), true);
  assert.equal(engine.history().some(e => e.type === 'physical trigger'), true);
  const replay = new FactoryEngine(engine.replayConfig());
  assert.deepEqual(replay.run(), engine.metrics());
  assert.deepEqual(replay.workpieces(), engine.workpieces());
});

test('public diagnostic inputs infer single and multiple causes and retain ambiguity', () => {
  const sensor = new FactoryEngine(preset('sensor'));
  sensor.advance(ticks(14));
  assert.equal(diagnose(sensor.topology, sensor.observations()).ranked[0].causes[0].kind, 'silent');
  assert.equal(sensor.observations().find(o => o.id === 'inspect').speed, null);
  const cascade = new FactoryEngine(preset('cascade'));
  cascade.advance(ticks(14));
  const context = publicContext(cascade.config);
  assert.deepEqual(context, publicContext({...cascade.config, faults:[], interventions:[]}));
  assert.equal('faults' in context, false);
  assert.equal('interventions' in context, false);
  assert.equal(cascade.observations().some(o => 'kind' in o || 'severity' in o), false);
  const found = diagnose(cascade.topology, cascade.observations());
  assert.ok(found.ranked.slice(0, 3).some(h => h.causes.some(c => c.node === 'stair') && h.causes.some(c => c.node === 'hoist')));
  assert.ok(found.ranked[0].supports.length);
  const erased = cascade.observations().map(o => ({...o, state:'idle', signal:'normal', blockedBy:null, speed:1, age:null, probe:null}));
  assert.equal(diagnose(cascade.topology, erased).ranked.length, 0);
  assert.equal(diagnose(cascade.topology, []).ranked.length, 0);
  const bench = diagnosticBenchmark();
  assert.ok(bench.top3 >= bench.top1 && bench.top1 > bench.baseline && bench.ambiguous > 0);
  assert.notEqual(keyFor(found.ranked[0].causes), '');
});

test('recovery improves the actual cascade and handles zero budget and impossible deadlines', () => {
  const config = preset('cascade'), engine = new FactoryEngine(config);
  engine.advance(ticks(14));
  const noBudget = planRecovery(publicContext(config, 0), engine.observations());
  assert.equal(noBudget.status, 'unresolved');
  assert.deepEqual(noBudget.actions, []);
  const plan = planRecovery(publicContext(config), engine.observations());
  assert.ok(plan.actions.length && plan.cost <= config.budget && plan.searchCount <= 36);
  assert.equal(run(config).correct, 0);
  engine.schedule(plan.actions);
  assert.ok(engine.run().success);
  assert.equal(engine.metrics().cost, plan.cost);
  assert.throws(() => new FactoryEngine({...config,budget:0}).schedule(plan.actions), /budget/);
  const poor = challenge(demonstrationCase('impossible'), 8, []);
  assert.ok(poor.evaluation.arms.every(a => a.metrics.success === 0 && a.metrics.censored === 8));
});
test('faults expire, delayed and incorrect sensor data are observably distinct', () => {
  const config = preset('sensor');
  config.faults = [
    {node:'inspect',kind:'late',at:ticks(4),duration:ticks(11),severity:.8},
    {node:'inspect',kind:'reading',at:ticks(18),duration:ticks(2),severity:.5},
  ];
  const engine = new FactoryEngine(config);
  engine.advance(ticks(8));
  assert.ok(engine.observations().find(o => o.id === 'inspect').age > 0);
  engine.advance(ticks(11));
  assert.equal(engine.observations().find(o => o.id === 'inspect').signal, 'inconsistent signal');
  engine.advance(ticks(4));
  assert.equal(engine.observations().find(o => o.id === 'inspect').signal, 'normal');
  assert.equal(engine.history().filter(e => e.type === 'fault ended').length, 2);
});

test('every supported fault exposes a reading, expires, and can link consequences', () => {
  const cases = {jam:'gear',friction:'ramp',belt:'belt',weight:'hoist',spring:'spring',slow:'assembly',
    obstruction:'chute',gate:'gate',late:'inspect',silent:'inspect',reading:'inspect',power:'gear',quality:'inspect'};
  assert.deepEqual(Object.keys(cases).sort(),Object.keys(faults).sort());
  for (const [kind,id] of Object.entries(cases)) {
    const engine = new FactoryEngine({...initialConfig(),topology:'absurd'});
    assert.ok(compatible(engine.topology.nodes.find(n => n.id === id)).includes(kind));
    engine.inject({node:id,kind,at:1,duration:HZ,severity:.85});
    engine.advance(1);
    assert.equal(engine.observations().find(o => o.id === id).signal,faults[kind].signal,kind);
    if (kind === 'power') {
      assert.equal(engine.observations().find(o => o.id === 'gate').signal,'power loss');
      assert.equal(engine.observations().find(o => o.id === 'ramp').signal,'normal');
    }
    engine.advance(HZ);
    assert.equal(engine.observations().find(o => o.id === id).signal,'normal',kind);
    assert.ok(engine.history().some(e => e.type === 'fault ended' && e.node === id && e.cause !== null));
  }
});

test('paired trials share draws, use held-out seeds and report Wilson intervals', () => {
  assert.deepEqual(wilson(0, 10), [0, .2775327998628892]);
  assert.ok(Math.abs(wilson(1000,1000)[0] - .996173241514445) < 1e-12);
  assert.equal(wilson(1000,1000)[1], 1);
  assert.ok(wilson(95,100)[0] < .95);
  assert.throws(() => wilson(1,0));
  const domains = ['optimise','evaluate','diagnose'].map(split => new Set(Array.from({length:200}, (_,i) => trialSeed(41,i,split))));
  for (const seed of domains[0]) assert.ok(!domains[1].has(seed) && !domains[2].has(seed));
  const config = {...preset('perfect'), stochastic:true};
  const arms = [{label:'A',plan:[]},{label:'B',plan:[]}];
  const a = compare(config, 32, arms);
  assert.deepEqual(a, compare(config, 32, arms));
  assert.deepEqual(a.arms[0].metrics,a.arms[1].metrics);
  assert.equal(a.paired.onlyFirst + a.paired.onlySecond, 0);
  assert.deepEqual(complexityStudy(config,8).map(x => x.layout), configurations);
});
test('validated configurations and result exports round trip with faults, money and tick units', () => {
  const config = preset('cascade');
  const engine = new FactoryEngine(config);
  engine.advance(ticks(14));
  engine.schedule([{node:'hoist',kind:'balance'}]);
  engine.advance(ticks(7));
  const replay = engine.replayConfig(), exported = exportRun(engine);
  assert.deepEqual(decodeConfig(encodeConfig(replay)), replay);
  assert.deepEqual(decodeConfig(JSON.stringify(exported)), replay);
  assert.equal(exported.cursorTick, ticks(21));
  assert.throws(() => decodeConfig(JSON.stringify({...config,schemaVersion:9})), /version/);
  assert.throws(() => validateConfig({...config, faults:[{node:'ramp',kind:'late',at:10,duration:null,severity:1}]}), /fault/);
  assert.throws(() => validateConfig({...replay,budget:2}), /budget/);
  assert.throws(() => validateConfig({...config,mechanics:{...config.mechanics,rolling:Infinity}}), /parameters/);
});
