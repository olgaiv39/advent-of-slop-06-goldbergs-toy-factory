const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const live = process.env.FACTORY_URL || 'http://127.0.0.1:4173/advent-of-slop-06-goldbergs-toy-factory/';
const output = process.env.CAPTURE_DIR;
async function waitFor(page, selector, text) {
  await page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent.includes(text), [selector, text]);
}
async function snap(page, name, fullPage = false) {
  if (output) await page.screenshot({path:output+'/'+name, fullPage, animations:'disabled'});
}
async function nominal(browser, page) {
  await page.goto(live);
  await page.waitForSelector('[data-node="ramp"]');
  assert.match(await page.title(), /Machine That Fixes Itself/);
  assert.equal(await page.locator('[data-node]').count(), 14);
  assert.equal(await page.locator('advent-badge').getAttribute('day'), '6');
  assert.equal(await page.locator('advent-badge').getAttribute('name'), 'Goldberg’s toy factory');
  const share = page.getByRole('button', {name:'Share', exact:true});
  await share.click();
  await page.getByRole('link', {name:'Bluesky', exact:true}).waitFor();
  await share.click();
  await snap(page,'desktop.png');
  await page.selectOption('#speed','4');
  await page.click('#step');
  assert.equal(await page.locator('#clock').textContent(), '0.01 s');
  await page.click('#play');
  await waitFor(page, '#events', 'Marble transferred momentum');
  await waitFor(page, '#events', 'latch crossed');
  await page.click('#play');
  const elapsed = await page.locator('#clock').textContent();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#clock').textContent(), elapsed);
  await page.click('#play');
  await waitFor(page, '#completed', '5 / 5');
  for (const [layout, count] of [['simple',8],['goldberg',14],['absurd',22]]) {
    await page.selectOption('#topology',layout);
    assert.equal(await page.locator('[data-node]').count(),count);
  }
  await page.selectOption('#scenario','small');
  await waitFor(page, '#scenario-note', 'ramp resistance');
  await page.selectOption('#scenario','cascade');
  await page.selectOption('#component','hoist');
  await page.click('#play');
  await waitFor(page, '#events', 'Missing counterweight');
  await page.click('#plan');
  await page.waitForSelector('#plan-results h3');
  assert.match(await page.locator('#diagnosis-results').textContent(), /Counterweight elevator/);
  assert.equal(await page.locator('#apply').isEnabled(),true);
  await snap(page,'recovery.png',true);
  await page.click('#apply');
  await waitFor(page, '#completed', '5 / 5');
  assert.match(await page.locator('#cash').textContent(), /^€[1-4]/);

  await page.selectOption('#scenario','perfect');
  await page.selectOption('#fault','obstruction');
  await page.click('#inject');
  await waitFor(page, '#events', 'Mechanical obstruction');
  await page.click('#play');
  await waitFor(page, '#active-stage', 'Line stalled');
  await page.click('#diagnose');
  assert.match(await page.locator('#diagnosis-results').textContent(), /Mechanical obstruction/);
  await page.click('#plan');
  await page.waitForSelector('#plan-results h3');
  await page.click('#apply');
  await waitFor(page, '#completed', '5 / 5');

  await page.selectOption('#scenario','sensor');
  await page.click('#play');
  await waitFor(page, '#events', 'Missing sensor signal');
  await page.click('#diagnose');
  assert.match(await page.locator('#diagnosis-results').textContent(), /Missing sensor signal/);
  await page.locator('[data-tab="config"]').click();
  const download = page.waitForEvent('download');
  await page.click('#export-result');
  const file = await download;
  const encoded = JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  assert.equal(encoded.configuration.product,'musicBox');
  assert.equal(encoded.modelVersion,'factory-phase-1.0');
  assert.ok(encoded.events.some(e => e.type === 'fault injected'));
  await page.setInputFiles('#file', {name:'replay.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(encoded))});
  await waitFor(page, '#feedback', 'Loaded the experiment');
  assert.equal(await page.locator('#clock').textContent(), '0.00 s');
  await page.click('#save-local');
  await page.reload();
  await waitFor(page, '#feedback', 'Loaded your saved');
  assert.equal(await page.locator('#product').inputValue(), 'musicBox');

  await page.selectOption('#scenario','complexity');
  await page.locator('[data-tab="experiment"]').click();
  await page.click('#run-layouts');
  await waitFor(page, '#experiment-results', 'Equivalent orders');
  assert.equal(await page.locator('#experiment-results tbody tr').count(), 3);
  await page.selectOption('#scenario','cascade');
  await page.click('#run-challenge');
  await waitFor(page, '#experiment-results', 'Automated plan');
  assert.equal(await page.locator('#experiment-results tbody tr').count(), 2);
  await snap(page,'challenge.png',true);
  await page.selectOption('#trials','10000');
  await page.click('#run-challenge');
  await page.click('#cancel');
  await waitFor(page, '#feedback', 'cancelled');
}
async function mobile(browser) {
  for (const [width,height] of [[390,844],[375,667]]) {
    const page = await browser.newPage({viewport:{width,height}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    await page.goto(live);
    await page.waitForSelector('[data-node="ramp"]');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.locator('[data-node="inspect"]').tap();
    assert.equal(await page.locator('#component').inputValue(), 'inspect');
    if (width === 390) await snap(page,'mobile.png',true);
    await page.close();
  }
}
async function main() {
  if (output) await fs.mkdir(output,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined, args:['--no-sandbox']});
  try {
    const errors = [], page = await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => {if (message.type() === 'error') errors.push(message.text());});
    await nominal(browser,page);
    assert.deepEqual(errors,[]);
    const poster = await browser.newPage({viewport:{width:1440,height:756},deviceScaleFactor:5/6});
    await poster.goto(live);
    await poster.waitForSelector('[data-node="ramp"]');
    await poster.selectOption('#speed','4');
    await poster.click('#play');
    await waitFor(poster, '#events', 'latch crossed');
    await poster.click('#play');
    await snap(poster,'preview.png');
    await mobile(browser);
    console.log('Chromium passed desktop and mobile layouts, Advent sharing, all five demos, interactive obstruction recovery, paired studies, cancellation and JSON replay.');
  } finally {await browser.close();}
}
main().catch(error => {console.error(error); process.exitCode = 1;});
