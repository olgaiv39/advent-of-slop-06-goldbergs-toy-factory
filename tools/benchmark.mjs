import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { preset } from '../.engine-build/config.js';
import { challenge, complexityStudy, demonstrationCase, diagnosticBenchmark } from '../.engine-build/experiments.js';
import { configurations } from '../.engine-build/factory.js';
import { ticks } from '../.engine-build/mechanics.js';
import { planRecovery, publicContext } from '../.engine-build/planner.js';
import { FactoryEngine } from '../.engine-build/production.js';

const elapsed = start => Math.round((performance.now() - start) * 100) / 100;
const clock = () => performance.now();
function measure(run) {
  const started = clock(), result = run();
  return {ms:elapsed(started), result};
}
function liveRecovery(scenario) {
  const config = preset(scenario);
  const anEngine = new FactoryEngine(config);
  anEngine.advance(ticks(14));
  const {ms: planningMs, result: plan} = measure(() => planRecovery(publicContext(config), anEngine.observations()));
  if (plan.actions.length) anEngine.schedule(plan.actions);
  return {planningMs, plan, baseline:new FactoryEngine(config).run(), treated:anEngine.run()};
}
const base = preset('perfect');
const fixed = measure(() => {
  const result = [];
  for (let i=0; i<10; i++) {
    const engine = new FactoryEngine(base);
    while (!engine.stopped) {
      engine.advance(1);
      if (engine.tick % 4 === 0) engine.display();
    }
    result.push(engine.tick);
  }
  return {ticks:result.reduce((a,b)=>a+b,0), first:result[0]};
});
const one = {...base, topology:'simple', quantity:1, horizon:ticks(60)};
const suite = {
  environment:{node:process.version,platform:platform()+' '+release(),cpu:cpus()[0]?.model,logicalCores:cpus().length},
  fixedStepAndSnapshots:fixed,
  diagnostics:measure(diagnosticBenchmark),
  nominal:configurations.map(layout => ({layout, metrics:new FactoryEngine({...base,topology:layout}).run()})),
  smallMistake:{before:new FactoryEngine(base).run(),after:new FactoryEngine(preset('small')).run()},
  silentSensor:liveRecovery('sensor'),
  cascade:liveRecovery('cascade'),
  cascade1000:measure(() => challenge(preset('cascade'),1000,[])),
  oneToy10000:measure(() => challenge(one,10000,[])),
  shortDeadline1000:measure(() => challenge(demonstrationCase('impossible'),1000,[])),
  layouts1000:measure(() => complexityStudy(preset('complexity'),1000)),
};
console.log(JSON.stringify(suite,null,2));
