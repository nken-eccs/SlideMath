import {test} from 'node:test';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {strToU8,strFromU8,zipSync,unzipSync} from 'fflate';
import fs from 'node:fs/promises';

test('Default locale, live appearance, inline editing and exported ink',async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage({viewport:{width:350,height:770},locale:'en-GB',colorScheme:'dark'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  await p.goto(pathToFileURL('dist/index.html').href);
  const ready=async()=>p.waitForFunction(()=>!document.querySelector('#primary').disabled);
  await ready();
  const pref=async()=>{await p.click('#more');await p.click('#preferences')};
  assert.equal(await p.getAttribute('html','lang'),'en');
  assert.equal(await p.getAttribute('html','data-theme'),'dark');
  assert.equal(await p.textContent('#previewLabel'),'Preview');
  assert.equal(await p.textContent('#display'),'Display');
  assert.equal(await p.textContent('#inline'),'Inline');
  const source=String.raw`f(x)=\frac{x_j}{\sqrt{2}}`;
  await p.fill('#code',source);await p.click('#inline');await ready();
  await p.click('#visual');
  assert.equal(await p.locator('math-field').evaluate(f=>f.defaultMode),'inline-math');
  await p.click('#tex');
  assert.equal(await p.inputValue('#code'),source);
  await p.click('#library');await p.fill('#panelContent input','Gaussian');
  assert.equal(await p.locator('.gallery button:visible').count(),1);
  await p.click('#close');
  const original=await p.getAttribute('#result','src');
  assert.match(decodeURIComponent(original),/rgb\(24,\s*34,\s*56\)|#182238/i);
  assert.equal(await p.locator('#contrast').count(),0);
  const canvas=()=>p.locator('#stage').evaluate(el=>getComputedStyle(el).backgroundColor);
  const background=await canvas();
  assert.equal(background,'rgb(250, 251, 252)');
  for(const [hex,rgb] of [['#1665DB',/rgb\(22,\s*101,\s*219\)/],['#FFFFFF',/rgb\(255,\s*255,\s*255\)/],['#182238',/rgb\(24,\s*34,\s*56\)/]]){
    await p.click('#colors button[title="'+hex+'"]');await ready();
    const image=p.locator('#result');
    assert.equal(await image.evaluate(el=>getComputedStyle(el).filter),'none');
    assert.equal(await image.evaluate(el=>el.classList.contains('paleInk')),hex==='#FFFFFF');
    assert.equal(await canvas(),background);
    const svg=decodeURIComponent((await image.getAttribute('src')).split(',').slice(1).join(','));
    assert.match(svg,rgb);
    assert.doesNotMatch(svg,/paleInk|#747474/);
    const save=p.waitForEvent('download');await p.click('#primary');
    assert.equal(await fs.readFile(await (await save).path(),'utf8'),svg);
  }
  await p.fill('#code',String.raw`x+\textcolor{white}{y}`);await ready();
  assert.equal(await p.locator('#result.paleInk').count(),1);
  await p.fill('#code',source);await ready();
  await p.click('#expand');assert.equal(await canvas(),background);await p.click('#expand');
  for(const width of [300,320,350,390,740,768,1200]){
    await p.setViewportSize({width,height:750});
    const overflow=await p.evaluate(()=>['#tabs','header','#control','#formats','#engines','footer'].filter(id=>{
      const node=document.querySelector(id);return node.scrollWidth-node.clientWidth>2;
    }));
    assert.deepEqual(overflow,[],String(width)+' '+overflow);
  }
  await pref();await p.click('#language [data-value=ja]');await p.click('#theme [data-value=light]');
  await p.click('#close');await ready();
  assert.equal(await p.textContent('#previewLabel'),'プレビュー');
  assert.equal(await p.inputValue('#code'),source);
  assert.equal(await p.getAttribute('#inline','aria-pressed'),'true');
  assert.equal(await p.getAttribute('html','data-theme'),'light');
  assert.equal(await canvas(),background);
  assert.equal(await p.getAttribute('#result','src'),original);
  await p.reload();await ready();
  assert.equal(await p.getAttribute('html','lang'),'ja');
  assert.equal(await p.getAttribute('html','data-theme'),'light');
  await pref();await p.click('#language [data-value=auto]');await p.click('#theme [data-value=auto]');await p.click('#close');
  assert.equal(await p.getAttribute('html','lang'),'en');
  assert.equal(await p.getAttribute('html','data-theme'),'dark');
  const low=await p.evaluate(()=>['#font','#inline','#display','#paint','#library','#reset','#tex'].filter(id=>{
    const c=getComputedStyle(document.querySelector(id)).color;return Math.min(...c.match(/\d+/g).slice(0,3))<175;
  }));
  assert.deepEqual(low,[]);
  await p.emulateMedia({colorScheme:'light'});await p.waitForSelector('html[data-theme=light]');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('Upgrade only a known legacy web extension, keep slide and media intact',async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage({locale:'en-US'});
  p.setDefaultTimeout(5000);
  await p.goto(pathToFileURL('dist/index.html').href+'#startup');
  const id='58116fd2-8d8c-4ea9-aa99-5e8ee345a24b',file='ppt/webextensions/webextension2.xml';
  const legacy='<we:webextension xmlns:we="http://schemas.microsoft.com/office/webextensions/webextension/2010/11"><we:reference id="'+id+'" version="1.0.0.0" store="developer" storeType="Registry"/><we:properties/></we:webextension>';
  const saved={'[Content_Types].xml':strToU8('presentationml.presentation.main+xml'),'ppt/presentation.xml':strToU8('<x/>'),'ppt/media/image1.svg':strToU8('<svg/>'),'ppt/webextensions/webextension1.xml':strToU8(legacy.replace(id,'other'))};
  const select=files=>p.locator('input[type=file]').setInputFiles({name:'old.pptx',mimeType:'application/octet-stream',buffer:Buffer.from(zipSync(files))});
  await select(saved);await p.getByText(/Choose a .pptx created/).waitFor();
  const download=p.waitForEvent('download');
  await select({...saved,[file]:strToU8(legacy)});
  const copy=unzipSync(await fs.readFile(await (await download).path()));
  for(const [path,bytes]of Object.entries(saved))assert.deepEqual(Array.from(copy[path]),Array.from(bytes));
  assert.match(strFromU8(copy[file]),/version="1\.1\.0\.0"/);
  assert.match(strFromU8(copy[file]),/backgroundApp state="1" runtimeId="Pane.Url"/);
  await select(copy);await p.getByText(/Choose a .pptx created/).waitFor();
 }finally{await browser.close()}
});
