import assert from 'node:assert/strict';
import { diagnosticBenchmark } from '../.engine-build/experiments.js';

const results=diagnosticBenchmark();
console.log(JSON.stringify(results));
assert.equal(results.total,72);
assert.equal(results.top1,50);
assert.equal(results.top3,53);
