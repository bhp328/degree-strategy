import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const url=process.env.DEGREE_URL ?? 'http://127.0.0.1:4173/';
const screenshotDir=process.env.DEGREE_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
const blocked=[], errors=[], failures=[];
async function open(viewport) {
  const context=await browser.newContext({viewport});
  const page=await context.newPage();
  await page.route('**/*',route=>{
    const request=route.request();
    if (new URL(request.url()).origin!==new URL(url).origin || request.method()!=='GET') {
      blocked.push(new URL(request.url()).origin);
      return route.abort();
    }
    return route.continue();
  });
  page.on('pageerror',error=>errors.push(error.name+': '+error.message));
  page.on('console',message=>{if (message.type()==='error') errors.push(message.text());});
  page.on('requestfailed',request=>{if (request.failure()?.errorText!=='net::ERR_ABORTED') failures.push(new URL(request.url()).pathname);});
  page.on('dialog',dialog=>dialog.accept());
  await page.goto(url);
  await page.locator('#load-demo').waitFor();
  return page;
}
async function assertPageFits(page) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Page overflows horizontally');
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(results.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
}
const resultVisible=page=>page.locator('#analysis-results').waitFor({state:'visible'});
const metric=(page,name)=>page.locator('#metric-'+name).textContent();
const run=page=>page.locator('#run-analysis').click();

try {
  const desktop=await open({width:1440,height:1000});
  await desktop.keyboard.press('Tab');
  assert.equal(await desktop.locator(':focus').getAttribute('href'),'#main');
  await desktop.locator(':focus').blur();
  if (screenshotDir) await desktop.screenshot({path:resolve(screenshotDir,'Degree Strategy - desktop.png')});
  await desktop.locator('#load-demo').click();
  await run(desktop);
  await resultVisible(desktop);
  const startCredits=await metric(desktop,'planned');
  await desktop.locator('#math-grade').selectOption('C-');
  assert.match(await desktop.locator('#course-checks').innerText(),/MATH 203/);
  const earnedBase=await metric(desktop,'projected-earned');
  await desktop.locator('#waitlist').check();
  assert.equal(Number(await metric(desktop,'planned')),Number(startCredits)+3);
  await desktop.locator('#repeat-math').check();
  assert.notEqual(await metric(desktop,'projected-gpa'), '—');
  assert.equal(await metric(desktop,'projected-earned'),earnedBase);
  await desktop.locator('#language-toggle').click();
  assert.equal(await desktop.locator('html').getAttribute('lang'),'en');
  assert.match(await desktop.locator('#recommendations').innerText(),/Linear Algebra|MATH 203/);
  if (screenshotDir) await desktop.locator('#results').screenshot({path:resolve(screenshotDir,'Degree Strategy - scenario.png')});
  await assertPageFits(desktop);
  await desktop.reload();
  await desktop.locator('#analysis-results').waitFor({state:'hidden'});
  assert.equal(await desktop.locator('#goal').inputValue(),'');
  assert.deepEqual(await desktop.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);

  const mobile=await open({width:390,height:844});
  await mobile.locator('#load-demo').click();
  await run(mobile);
  await resultVisible(mobile);
  await mobile.locator('#math-grade').selectOption('C');
  if (screenshotDir) {
    await mobile.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await mobile.screenshot({path:resolve(screenshotDir,'Degree Strategy - mobile.png')});
  }
  await assertPageFits(mobile);
  await mobile.locator('#reset-session').click();
  await mobile.locator('#analysis-results').waitFor({state:'hidden'});
  await mobile.locator('#transcript-file').setInputFiles({name:'invalid.pdf',mimeType:'application/pdf',buffer:Buffer.from('not a pdf')});
  await mobile.locator('#transcript-status.error').waitFor();
  assert.match(await mobile.locator('#transcript-status').textContent(),/형식|PDF|읽|문서/);
  await mobile.locator('#review-profile summary').click();
  await mobile.locator('#program').selectOption('other');
  await mobile.locator('#catalog').selectOption('other');
  await mobile.locator('#goal').fill('minor change');
  await mobile.locator('#term').fill('Spring 2027');
  await mobile.locator('#plan-input').fill('MATH 203 | registered');
  await run(mobile);
  await resultVisible(mobile);
  assert.match(await mobile.locator('#warnings').innerText(),/Catalog 2025/);
  await mobile.close();

  const transcript=process.env.DEGREE_REAL_TRANSCRIPT;
  const audit=process.env.DEGREE_REAL_AUDIT;
  if (transcript && audit) {
    await desktop.locator('#audit-file').setInputFiles(audit);
    await desktop.waitForFunction(()=>document.querySelectorAll('#audit-rows .editor-row').length>=15);
    await run(desktop);
    assert.equal(await metric(desktop,'gpa'),'—');
    await desktop.locator('#transcript-file').setInputFiles(transcript);
    await desktop.waitForFunction(()=>document.querySelectorAll('#attempt-rows .editor-row').length===11);
    await desktop.locator('#term').fill('Spring 2027');
    await desktop.locator('#plan-input').fill('MATH 203 | registered\nCDS 230 | registered\nCOS 301 | waitlisted');
    await run(desktop);
    await resultVisible(desktop);
    assert.ok([3.73,3.733].includes(Number(await metric(desktop,'gpa'))));
    assert.equal(Number(await metric(desktop,'earned')),15);
    assert.match(await desktop.locator('#recommendations').innerText(),/MATH 203와 CDS 230/);
    const realCount=await desktop.locator('#audit-rows .editor-row').count();
    await desktop.locator('#remove-audit').click();
    assert.equal(await desktop.locator('#audit-rows .editor-row').count(),0);
    await run(desktop);
    assert.ok([3.73,3.733].includes(Number(await metric(desktop,'gpa'))));
    console.log('Local PDFs: 11 transcript rows, '+realCount+' audit rows, audit-only and transcript-only paths, GPA/credits and planned conflict verified.');
  }
  assert.deepEqual(blocked,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
  console.log('Chrome '+browser.version()+': desktop/mobile, axe WCAG A/AA, scenario, reset, malformed PDF, unsupported catalog, no external requests and console errors.');
} finally {
  await browser.close();
}
