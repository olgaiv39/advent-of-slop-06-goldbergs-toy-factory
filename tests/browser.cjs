const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const { chromium } = require('playwright');

const live = process.env.FACTORY_URL || 'http://127.0.0.1:4173/advent-of-slop-06-goldbergs-toy-factory/';
const output = process.env.CAPTURE_DIR;
const captureVideo = Boolean(output && process.env.RECORD_FACTORY);
const timeout = {timeout: 20000};
const watchSizes = [[1440,900],[1280,800],[768,1024],[844,390],[390,844],[375,667]];
async function waitFor(page, selector, text) {
  await page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent.includes(text), [selector, text], timeout);
}
async function snap(page, name, fullPage = false) {
  if (!output) return;
  await page.screenshot({path:output+'/'+name+'.png', fullPage, animations:'disabled'});
  await page.screenshot({path:output+'/'+name+'-review.jpg',type:'jpeg',quality:59,fullPage,animations:'disabled'});
}
async function record(browser, name, task) {
  const context = await browser.newContext({viewport:{width:1440,height:900}, acceptDownloads:true,
    ...(captureVideo?{recordVideo:{dir:output+'/video',size:{width:1280,height:800}}}:{})});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => {errors.push(e.message);console.error('Browser error:',e.stack);});
  page.on('console', m => {if(m.type()==='error')errors.push(m.text());});
  try {await open(page); await task(page); assert.deepEqual(errors,[]);}
  catch(error){
    console.error('Browser state at failure:',await page.evaluate(()=>({
      frames:{...document.querySelector('#room').dataset},
      ready:document.readyState, hidden:document.hidden,
      camera:document.querySelector('#room').getBoundingClientRect().toJSON(),
      feedback:document.querySelector('#feedback').textContent,
      play:document.querySelector('#play-label').textContent,
    })));
    if(output)await snap(page,'diagnostic-failure');
    throw error;
  }
  finally {
    const video = page.video();
    await context.close();
    if (video && name) await video.saveAs(output+'/'+name+'.webm');
  }
}
async function open(page) {
  await page.goto(live);
  await page.waitForSelector('[data-node="ramp"]');
  await page.waitForFunction(()=>Number(document.querySelector('#room')?.dataset.frame)>0);
  assert.match(await page.title(), /Machine That Fixes Itself/);
  const fillsFrame=await page.locator('#room').evaluate(room=>room.clientWidth>=room.parentElement.clientWidth-2);
  assert.equal(fillsFrame,true,'the scene fills the workshop frame at this viewport');
}
async function lab(page) {
  if (!await page.locator('#lab').isVisible()) await page.click('#lab-open');
}
async function closeLab(page) {
  if(await page.locator('#lab').isVisible()) await page.click('#close-lab');
}
async function selectScenario(page, name) {
  await lab(page);
  await page.selectOption('#scenario',name);
  await closeLab(page);
}
async function station(page, id) {
  await page.click('#break-mode');
  await page.selectOption('#component',id);
}
async function replay(page) {
  await lab(page);
  await page.locator('[data-tab="events"]').click();
  assert.match(await page.locator('#events').textContent(), /Marble transferred momentum|latch crossed|took the workpiece/i);
  await page.locator('[data-tab="config"]').click();
  const download=page.waitForEvent('download');
  await page.click('#export-result');
  const file=await download;
  const encoded=JSON.parse(await fs.readFile(await file.path(),'utf8'));
  assert.equal(encoded.modelVersion,'factory-phase-1.0');
  assert.ok(encoded.workpieces.length>0&&encoded.events.some(e=>e.type==='complete'));
  await page.setInputFiles('#file',{name:'replay.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(encoded))});
  await waitFor(page,'#feedback','Loaded the experiment');
  assert.equal(await page.locator('#clock').textContent(),'0.00 s');
  await page.click('#save-local');
  await page.reload();
  await waitFor(page,'#feedback','Loaded your saved');
  assert.equal(await page.locator('#product').inputValue(), encoded.configuration.product);
  await page.evaluate(()=>localStorage.clear());
}
async function camera(page) {
  const room=page.locator('#room');
  const scale=Number(await room.getAttribute('data-scale'));
  await page.click('#zoom-in');
  await page.waitForFunction(n=>Number(document.querySelector('#room').dataset.scale)>n+.01,scale,{timeout:8000});
  const c=page.locator('#factory-map');
  const bounds=await c.boundingBox();
  const previous=await room.getAttribute('data-pan');
  await page.mouse.move(bounds.x+bounds.width*.44,bounds.y+bounds.height*.55);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width*.44+85,bounds.y+bounds.height*.55+24,{steps:5});
  await page.mouse.up();
  await page.waitForFunction(old=>document.querySelector('#room').dataset.pan!==old,previous,timeout);
  await page.mouse.wheel(0,-95);
  await page.selectOption('#follow','marble');
  await page.click('#overview');
  assert.equal(await page.locator('#follow').inputValue(),'');
  if(await page.locator('#fullscreen').isEnabled()){
    await page.click('#fullscreen');
    await page.waitForFunction(()=>document.fullscreenElement?.id==='workshop');
    await page.click('#fullscreen');
    await page.waitForFunction(()=>!document.fullscreenElement);
  }
  await page.selectOption('#follow','toy');
  await page.click('#overview');
}
async function perf(page) {
  return page.evaluate(async () => {
    const room=document.querySelector('#room');
    const before=Number(room.dataset.frame);
    const started=performance.now();
    const marks=[];
    await new Promise(resolve=>{
      const sample=now=>{
        marks.push(now);
        if(now-started>=3800)resolve();
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const elapsed=marks.at(-1)-started;
    return {elapsedMs:Math.round(elapsed), browserRafFps:+(marks.length*1000/elapsed).toFixed(2),
      workshopDrawFps:+((Number(room.dataset.frame)-before)*1000/elapsed).toFixed(2),drawMeanMs:Number(room.dataset.drawMs),userAgent:navigator.userAgent};
  });
}
async function nominal(browser) {
  await record(browser,'normal-production',async page=>{
    assert.equal(await page.locator('[data-node]').count(),14);
    assert.equal(await page.locator('advent-badge').getAttribute('day'),'6');
    assert.equal(await page.locator('advent-badge').getAttribute('name'),'Goldberg’s toy factory');
    const share=page.getByRole('button',{name:'Share',exact:true});
    await share.click();
    await page.getByRole('link',{name:'Bluesky',exact:true}).waitFor();
    await share.click();
    await snap(page,'after-desktop');
    await snap(page,'layout-goldberg');
    await camera(page);
    await page.click('#step');
    assert.equal(await page.locator('#clock').textContent(),'0.01 s');
    await page.click('#play');
    const figures={...await perf(page),cpu:os.cpus()[0]?.model,logicalCores:os.cpus().length,kernel:os.release(),viewport:'1440 × 900'};
    console.log('CLOCKWORK_PERFORMANCE='+JSON.stringify(figures));
    if(output)await fs.writeFile(output+'/performance.json',JSON.stringify(figures,null,2));
    await page.click('#play');
    const clock=await page.locator('#clock').textContent();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#clock').textContent(),clock);
    await page.selectOption('#speed','4');
    await page.click('#play');
    await waitFor(page,'#completed','5 / 5');
    await waitFor(page,'#delivery-note','wrapped and dispatched');
    await page.click('#delivery');
    await snap(page,'toy-locomotive');
    await replay(page);
  });
}
async function variations(browser) {
  await record(browser,'packaging',async page=>{
    for(const [layout,count] of [['simple',8],['absurd',22]]){
      await page.selectOption('#topology',layout);
      assert.equal(await page.locator('[data-node]').count(),count);
      await page.click('#overview');
      await snap(page,'layout-'+layout);
    }
    await selectScenario(page,'small');
    await lab(page);
    await waitFor(page,'#scenario-note','ramp resistance');
    await closeLab(page);
    for(const [id,title] of [['horse','Rocking horse'],['musicBox','Wind-up toy box']]){
      await page.selectOption('#topology','simple');
      await page.selectOption('#product',id);
      await page.selectOption('#speed','4');
      await page.selectOption('#follow','toy');
      await page.click('#play');
      await waitFor(page,'#delivery-title',title);
      await waitFor(page,'#completed','5 / 5');
      await page.click('#overview');
      await page.click('#delivery');
      await snap(page,'toy-'+id);
    }
  });
}
async function reliability(browser) {
  await record(browser,'failure-and-recovery',async page=>{
    await selectScenario(page,'cascade');
    await page.selectOption('#speed','4');
    await page.click('#play');
    await page.waitForSelector('[data-node="hoist"][data-state="failed"]');
    await station(page,'hoist');
    await page.click('#station-focus');
    await page.click('#causal-overlay');
    await page.click('#plan');
    await waitFor(page,'#diagnosis-results','Counterweight elevator');
    await page.waitForSelector('#plan-results h3');
    assert.equal(await page.locator('#apply').isEnabled(),true);
    await snap(page,'cascade-failure');
    await page.click('#apply');
    await waitFor(page,'#completed','5 / 5');
    assert.match(await page.locator('#cash').textContent(),/^€[1-4]/);
    await snap(page,'recovery');
    await page.click('#watch-mode');

    await selectScenario(page,'perfect');
    await station(page,'ramp');
    await page.selectOption('#fault','obstruction');
    await page.click('#inject');
    await page.click('#play-small');
    await waitFor(page,'#active-stage','Line stalled');
    await page.click('#diagnose');
    await waitFor(page,'#diagnosis-results','Mechanical obstruction');
    await page.click('#plan');
    await page.waitForSelector('#plan-results h3');
    await page.click('#apply');
    await waitFor(page,'#completed','5 / 5');

    await selectScenario(page,'sensor');
    await page.click('#play');
    await page.waitForSelector('[data-node="inspect"][data-state="failed"]');
    await station(page,'inspect');
    await page.click('#diagnose');
    await waitFor(page,'#diagnosis-results','Missing sensor signal');
    await selectScenario(page,'complexity');
    await lab(page);
    await page.locator('[data-tab="experiment"]').click();
    await page.click('#run-layouts');
    await waitFor(page,'#experiment-results','Equivalent orders');
    assert.equal(await page.locator('#experiment-results tbody tr').count(),3);
    await page.selectOption('#trials','10000');
    await page.click('#run-challenge');
    await page.click('#cancel');
    await waitFor(page,'#feedback','cancelled');
    await page.selectOption('#trials','100');
    await page.click('#run-challenge');
    await waitFor(page,'#experiment-results','Automated plan');
    assert.equal(await page.locator('#experiment-results tbody tr').count(),2);
    const text=await page.locator('#experiment-results').textContent();
    assert.match(text,/€\d+ remaining/);
  });
}
async function viewports(browser) {
  for(const [width,height] of watchSizes){
    const touch=width<1000;
    const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
    await open(page);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.locator('.floor-nav [data-level="2"]').click();
    await page.locator('#break-mode').click();
    await page.locator('#previous-station').click();
    assert.equal(await page.locator('#component').inputValue(),'hopper');
    await page.locator('#watch-mode').click();
    await page.locator('.floor-nav [data-level="0"]').click();
    if(width===390){
      const ctx=await page.context().newCDPSession(page);
      await page.locator('#room').scrollIntoViewIfNeeded();
      const centre=await page.locator('#factory-map').evaluate(canvas=>{
        const r=canvas.getBoundingClientRect(),x=r.x+r.width/2;
        for(const portion of [.38,.5,.56,.64,.30]){
          const y=r.y+r.height*portion;
          if(y>30&&y<innerHeight-30&&[-35,35,-65,65].every(dx=>document.elementFromPoint(x+dx,y)===canvas))return {x,y};
        }
        throw new Error('No clear touch surface was visible');
      });
      const {x:cx,y:cy}=centre;
      const scale=Number(await page.locator('#room').getAttribute('data-scale'));
      const touches=delta=>[{x:cx-delta,y:cy,id:1},{x:cx+delta,y:cy,id:2}];
      await ctx.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches(35)});
      await ctx.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touches(65)});
      await ctx.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForFunction(n=>Number(document.querySelector('#room').dataset.scale)>n+.01,scale,timeout);
      await page.locator('.floor-nav [data-level="0"]').click();
    }
    if(width===844)await page.locator('#overview').click();
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await snap(page,'viewport-'+width+'x'+height);
    if(width===375){
      await page.selectOption('#speed','4');
      await page.click('#play-small');
      await page.waitForFunction(()=>Number.parseFloat(document.querySelector('#clock').textContent)>=2,undefined,timeout);
      await page.click('#play-small');
    }
    await page.close();
  }
}
async function main(){
  if(output)await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,args:['--no-sandbox']});
  try{
    const poster=await browser.newPage({viewport:{width:1440,height:756},deviceScaleFactor:5/6});
    await open(poster);
    await poster.click('#play');
    await poster.waitForTimeout(1100);
    await poster.click('#play');
    await snap(poster,'preview');
    await poster.close();
    await viewports(browser);
    await nominal(browser);
    await variations(browser);
    await reliability(browser);
    console.log('Chromium passed six viewports, three recipes, five demos, Advent sharing, camera and fullscreen, mechanical obstruction, recovery, cancellation and exports.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
