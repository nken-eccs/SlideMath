import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';

test('Preview progress animates without covering the formula and clears for stale and failed renders',async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({locale:'ja-JP',viewport:{width:340,height:710},colorScheme:'dark'});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const files=new Set(['/app.js','/ui.css']);
    const html=(await fs.readFile('dist/index.html','utf8')).replace('</head>',
      '<meta name="tex-service" content="test"><meta name="font-service" content="test"></head>');
    const requests=[];
    await page.route('**/*',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/')return route.fulfill({contentType:'text/html',body:html});
      if(files.has(path))return route.fulfill({path:'dist'+path});
      if(path==='/fonts')return route.fulfill({json:[['TestFont','TestFont','試験','Regular','標準']]});
      if(path==='/typeset'||path==='/text-paths'){requests.push(route);return}
      await route.abort();
    });
    await page.goto('https://slidemath.test/');
    const done=()=>page.waitForSelector('#primary:enabled');
    const progress=page.locator('#renderProgress');
    const active=()=>page.waitForFunction(()=>{
      const el=document.getElementById('renderProgress');
      return !el.hidden&&getComputedStyle(el).opacity==='1';
    });
    const idle=async()=>{
      await page.waitForSelector('#renderProgress[hidden]',{state:'attached'});
      assert.equal(await page.getAttribute('#viewport','aria-busy'),'false');
    };
    await done();await idle();
    await page.click('[data-engine=local]');await page.click('#compile');
    await active();
    assert.equal(await page.getAttribute('#viewport','aria-busy'),'true');
    assert.equal(await progress.getAttribute('aria-label'),'組版しています…');
    assert.ok(await progress.evaluate(el=>el.getAnimations().some(a=>a.animationName==='renderSpin'&&a.playState==='running')));
    const bounds=await progress.boundingBox(),area=await page.locator('#viewport').boundingBox();
    assert.ok(bounds.y+bounds.height<=area.y);
    if(process.env.SLIDEMATH_SCREEN)await page.locator('#stage').screenshot({path:'build/progress.png'});
    await page.emulateMedia({reducedMotion:'reduce'});await active();
    assert.equal(await progress.evaluate(el=>getComputedStyle(el).transform),'none');
    await requests.shift().fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0L8 8L8 0Z"/></svg>'});
    await done();await idle();
    await page.fill('#code','x');await page.click('#compile');await active();
    await requests.shift().fulfill({status:422,body:'TeX error'});
    await page.waitForSelector('#problem:visible');await idle();
    await page.click('[data-engine=katex]');await done();
    await page.click('#mixedMode');await page.click('#tex');await done();
    await page.click('#macTypeface');await page.click('[data-face="sys:TestFont"]');
    await active();
    const next=page.waitForRequest('**/text-paths');
    await page.fill('#code','数式$x$');await next;await active();
    assert.equal(requests.length,2);
    await requests.shift().fulfill({status:422,body:'obsolete'});
    await active();
    await requests.shift().fulfill({status:422,body:'failed'});
    await page.waitForSelector('#problem:visible');await idle();
    await page.fill('#code','半径');await active();await page.fill('#code','');await idle();
    await requests.shift().fulfill({status:422,body:'obsolete'});
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
