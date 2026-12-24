import { modelVersion, validateConfig } from './config.js';
import type { Configuration } from './config.js';
import type { FactoryEngine } from './production.js';

export const savedKey='goldberg-phase-1-configuration';
export function encodeConfig(config:Configuration) {
  return JSON.stringify(validateConfig(config),null,2);
}
export function decodeConfig(content:string) {
  if(content.length>1000000)throw new Error('Choose a configuration or results JSON under 1 MB.');
  const raw:unknown=JSON.parse(content);
  if(raw&&typeof raw==='object'&&'configuration' in raw)return validateConfig(raw.configuration);
  return validateConfig(raw);
}
export function exportRun(engine:FactoryEngine) {
  return {schemaVersion:1,modelVersion,configuration:engine.replayConfig(),topology:engine.topology,
    cursorTick:engine.tick,metrics:engine.metrics(),workpieces:engine.workpieces(),events:engine.history(),
    limitations:['Illustrative mechanics and synthetic failure rates.','Elapsed time is in seconds, and energy is a proxy in joules.',
      'Unfinished work remains explicitly incomplete. The event trace is capped; replay uses the configuration and intervention schedule.']};
}
