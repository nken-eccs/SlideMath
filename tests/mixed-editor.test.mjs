import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
test('Compose, edit and reflow text boxes with keyboard input and list tools',async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({locale:'ja-JP',viewport:{width:1240,height:880}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5500);
  await page.goto(pathToFileURL(process.env.SLIDEMATH_OFFLINE?'SlideMath-Editor.html':'dist/index.html').href);
  const ready=async()=>page.waitForFunction(()=>!document.getElementById('primary').disabled);
  const click=selector=>page.click(selector);
  const type=value=>page.keyboard.insertText(value);
  const enter=()=>page.keyboard.press('Enter');
  const src=async()=>{await click('#tex');return page.inputValue('#code')};
  await ready();
  await click('#mixedMode');await ready();await click('#new');
  await type('半径');await page.keyboard.type('$r$');await type('の円');await enter();await type('その面積');
  assert.equal(await src(),'半径$r$の円\nその面積');
  await click('#visual');await click('#new');await click('#numbers');
  await type('半径');await page.keyboard.type('$r$');await enter();await type('直径');await enter();await enter();
  assert.equal(await src(),'1. 半径$r$\n2. 直径\n');
  await click('#visual');await click('#new');await click('#bullets');await type('長さ');
  await click('#toggleSymbols');await click('[aria-label="分数"]');await page.keyboard.type('x');
  await page.keyboard.press('Tab');await page.keyboard.type('y');await page.keyboard.press('Escape');await type('の場合');
  assert.equal(await src(),'- 長さ$\\frac{x}{y}$の場合');
  await click('#toggleSymbols');
  await page.fill('#code','式$E=\\frac{1}{2}mv^2$から運動エネルギーを計算します。\n- 半径$r$の円の面積は$\\pi r^2$です。');
  await click('[data-align="justify"]');await ready();
  await page.fill('#boxWidth','12');await ready();
  const getSVG=()=>page.$eval('#result',img=>decodeURIComponent(img.src.split(',').slice(1).join(',')));
  const markup=await getSVG();assert.match(markup,/<path /);assert.match(markup,/•/);assert.doesNotMatch(markup,/foreignObject|NaN/);
  assert.match(await page.textContent('#dimensions'),/12\.0 ×/);
  await page.fill('#mathScale','108');await click('[data-engine=mathjax]');await ready();
  const runs=await page.$eval('#result',img=>{
    const root=new DOMParser().parseFromString(decodeURIComponent(img.src.split(',').slice(1).join(',')),'image/svg+xml');
    return Array.from(root.documentElement.children).filter(c=>c.localName==='g').map(g=>g.querySelectorAll('path').length);
  });
  assert.ok(runs[0]>=7,'MathJax inline fraction and equality must stay together');
  assert.equal(await page.inputValue('#mathScale'),'100');
  await click('[data-engine=katex]');await ready();assert.equal(await page.inputValue('#mathScale'),'108');
  await page.selectOption('#textFont','mincho');await page.fill('#textScale','95');await ready();
  await page.selectOption('#textFont','yu');assert.equal(await page.inputValue('#textScale'),'100');
  await page.fill('#code','見本$x$');await click('#autoWidth');await ready();
  assert.doesNotMatch(await page.textContent('#dimensions'),/12\.0 ×/);
  await click('#equationMode');await ready();await click('#mixedMode');assert.equal(await page.inputValue('#code'),'見本$x$');
  await page.fill('#code','文章$未完');await page.waitForSelector('#problem:visible');assert.ok(await page.isDisabled('#primary'));
  await page.fill('#code','<img onerror="oops"> と $x$');await ready();assert.doesNotMatch(await getSVG(),/<img\b/);
  await click('#visual');assert.equal(await page.locator('#rich img').count(),0);
  for(const width of [300,341,420,760]){
    await page.setViewportSize({width,height:720});
    assert.ok(await page.$eval('#control',el=>el.scrollWidth<=el.clientWidth+2));
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
