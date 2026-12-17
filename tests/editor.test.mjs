import {test} from 'node:test';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {bundle} from '../scripts/bundle.mjs';
import {mark} from '../scripts/marks.mjs';
test('Editor and SVG regression',async t=>{
 const browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:834},locale:'ja-JP'});
 const errors=[];
 page.setDefaultTimeout(3500);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const standalone=process.env.SLIDEMATH_OFFLINE;
  await page.goto(pathToFileURL(standalone?'SlideMath-Editor.html':'dist/index.html').href);
  const ready=async()=>{await page.waitForFunction(()=>!document.querySelector('#primary').disabled);await page.waitForFunction(()=>document.querySelector('#result').naturalWidth>0)};
  await ready();
  assert.equal(await page.title(),'SlideMath Editor');
  assert.equal(await page.textContent('.brand'),'SlideMath Editor');
  if(process.env.SLIDEMATH_SCREEN)await page.screenshot({path:'build/screens/editor.png'});
  for (const width of [350,300,341,381,420,426,740,741,760,1280]) {
   await page.setViewportSize({width,height:680});
   // A responsive image may finish decoding the previous source during resize.
   await page.waitForFunction(()=>{
    const img=document.querySelector('.brand img');
    const source=img.parentElement.querySelector('source');
    const url=matchMedia(source.media).matches?source.srcset:img.src;
    return img.currentSrc===url && img.complete && img.naturalWidth>0;
   },null,{timeout:3500});
   const brand=await page.locator('.brand img').evaluate(async img=>{
    await img.decode();
    return {size:img.width,height:img.height,svg:decodeURIComponent(img.currentSrc.split(',')[1])};
   });
   assert.equal(brand.size,brand.height);
   assert.equal(brand.svg,mark(brand.size));
   const dims=await page.evaluate(()=>['#control','#engines','#formats','#symbols','#stepper','#size','header','footer'].map(id=>[id,document.querySelector(id).scrollWidth-document.querySelector(id).clientWidth]));
   for(const [id,delta]of dims)assert(delta<3,id+' overflow '+delta+' at '+width);
   if(process.env.SLIDEMATH_SCREEN&&width===350)await page.screenshot({path:'build/screens/narrow.png'});
  }
  await page.click('#visual');
  assert(await page.isVisible('math-field'));
  await page.click('#new');
  await page.click('[aria-label="分数"]');
  await page.keyboard.type('x');await page.keyboard.press('Tab');await page.keyboard.type('y');
  await page.click('#tex');
  assert.equal(await page.inputValue('#code'),'\\frac{x}{y}');
  await page.fill('#code','\\frac{');
  await page.waitForSelector('#problem:visible');
  assert(await page.isDisabled('#primary'));
  await page.fill('#code','\\fr');
  await page.keyboard.press('Tab');assert.equal(await page.inputValue('#code'),'\\frac{a}{b}');
  await page.click('#library');await page.fill('#panelContent input','回転');
  await page.click('.gallery button:visible');
  await ready();assert.match(await page.inputValue('#code'),/pmatrix/);
  await page.click('#font');await page.getByText('Fira Math',{exact:true}).click();await ready();
  assert.equal(await page.locator('[data-engine=mathjax]').getAttribute('aria-pressed'),'true');
  await page.click('#inline');await page.click('#bold');await page.click('#increase');await ready();
  await page.click('button[title="#1665DB"]');await ready();
  let download=page.waitForEvent('download');await page.click('#primary');
  const svg=await fs.readFile(await (await download).path(),'utf8');
  assert.match(svg,/#1665DB/);assert.doesNotMatch(svg,/<(?:text|script|foreignObject)\b/);
  download=page.waitForEvent('download');await page.click('#more');await page.click('#png');
  assert.equal((await fs.readFile(await (await download).path())).subarray(1,4).toString(),'PNG');
  await page.click('#history');assert.equal(await page.locator('.gallery button').count(),1);
  await page.click('#close');
  await page.setViewportSize({width:350,height:680});
  await page.click('#reset');await page.click('[data-engine=katex]');
  await page.getByText('複数行',{exact:true}).click();
  for(const [name,kind]of [['場合分け','cases'],['位置揃え','aligned'],['中央揃え','gathered']]){
    await page.locator('.blockButton').getByText(name,{exact:true}).click();
    await page.click('.addRow');
    await page.locator('.rowsEditor .lineRow input').last().fill('x+2');
    await page.waitForSelector('.rowPreview img');
    if(process.env.SLIDEMATH_SCREEN)await page.screenshot({path:'build/screens/dialog-'+kind+'.png'});
    await page.click('.applyBlock button:last-child');await ready();
    assert((await page.inputValue('#code')).includes('begin{'+kind+'}'));
    await page.locator('.blockButton').getByText(name,{exact:true}).click();
    assert.equal(await page.locator('.rowsEditor .lineRow input').last().inputValue(),'x+2');
    await page.click('#close');
  }
  await page.fill('#code','a &= b');
  await page.keyboard.press('Shift+Enter');await page.keyboard.type('= c');
  await ready();assert((await page.inputValue('#code')).includes(String.fromCharCode(92,92)+'\n& = c'));
  await page.click('#visual');assert(await page.isVisible('math-field'));
  await page.click('#tex');assert((await page.inputValue('#code')).includes('& = c'));
  await page.fill('#code',String.raw`x &= a + b & u &= 2a \\ y_1 &= c & v_2 &= c+d`);await ready();
  await page.locator('.blockButton').getByText('位置揃え',{exact:true}).click();
  const fields=page.locator('.rowsEditor .lineRow input');
  assert.equal(await fields.count(),8);
  assert.equal(await fields.nth(6).inputValue(),'v_2');
  await page.waitForSelector('.rowPreview img');
  if(process.env.SLIDEMATH_SCREEN)await page.screenshot({path:'build/screens/multicol.png'});
  await page.click('.addPair');assert.equal(await fields.count(),12);
  await fields.nth(4).fill('p');await fields.nth(5).fill('= 4');await fields.nth(10).fill('q');await fields.nth(11).fill('= 6');
  await page.click('.applyBlock button:last-child');await ready();
  assert.equal((await page.inputValue('#code')).split('&').length,11);
  await page.locator('.blockButton').getByText('位置揃え',{exact:true}).click();
  assert.equal(await fields.nth(11).inputValue(),'= 6');
  await page.locator('.removeCol').last().click();assert.equal(await fields.count(),10);
  await page.click('.addCol');assert.equal(await fields.count(),12);
  await page.click('#close');
  assert.deepEqual(errors,[]);
  await page.goto('data:text/html,<!doctype html><html><body></body></html>');
  await page.addStyleTag({path:'dist/ui.css'});
  const out='tests/.test-bundle.js';
  await bundle('tests/render-entry.js',out);
  await page.addScriptTag({path:out});await fs.unlink(out);
  const stats=await page.evaluate(async()=>{
    const {initial,FONTS,palettes,templates,render,families,ranges,letterTeX}=window.test;
    const letters=Object.entries(families).flatMap(([cmd,{groups}])=>groups.flatMap(group=>{
      const tex=letterTeX(cmd,ranges[group]);return [[cmd+' '+group,tex]];
    }));
    const errors=[];let count=0;
    for(const [engine,font]of [['katex','newcm'],...Object.keys(FONTS).map(f=>['mathjax',f])]) {
      // A valid first path is insufficient. MathJax can split at an
      // inline equality and leave everything after E in a sibling SVG.
      const inline=await render({...initial,engine,font,tex:'E=\\frac{1}{2}mv^2',display:false,size:23});
      if((inline.svg.match(/<path\b/g)||[]).length<7 || !inline.svg.includes('<rect') || inline.width<75)
        errors.push([engine,font,'incomplete inline equation',inline.width]);
      for(const display of [true,false])for(const [title,tex] of [...templates,...letters,...Object.values(palettes).flat(),...['f','j','\\hat{f}','Q_j^f','\\mathit{f}','\\overline{AB}'].map(v=>[v,v])]){
        try{
          const r=await render({...initial,engine,font,tex,display,padding:display?4:0});
          if(letters.some(item=>item[1]===tex)){
            const run=tex.split('{')[1].slice(0,-1);
            if(r.fontDependent||(r.svg.match(/<path/g)||[]).length<run.length)throw Error('Missing vector glyph '+title);
          }
          if(!r.svg.includes('<path')||!r.width||!r.height||r.svg.includes('NaN')) throw Error('bad shape');
          const host=document.createElement('div');host.innerHTML=r.svg;document.body.append(host);
          try{
            const svg=host.firstChild;
            // KaTeX clips long stretchy glyphs to their own nested viewport.
            for(const child of svg.querySelectorAll('svg'))child.remove();
            const b=svg.getBBox(),v=svg.viewBox.baseVal;
            const gap=Math.min(b.x-v.x,b.y-v.y,v.x+v.width-b.x-b.width,v.y+v.height-b.y-b.height);
            if(b.width&&b.height&&gap<=0)throw Error('ink outside viewBox '+gap);
          }finally{host.remove()}
          count++;
        }catch(e){errors.push([engine,font,title,display,e.message])}
      }
    }
    return {errors,count};
  });
  t.diagnostic('Rendered '+stats.count+' equations');
  assert.deepEqual(stats.errors,[]);
 }finally{await browser.close()}
});
