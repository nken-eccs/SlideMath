import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {families,ranges,letterTeX,styleRun,unicodeLetters,expandLetters} from '../src/letters.js';
import {snippet,initial,FONTS,encodeTags,decodeTags} from '../src/model.js';
import {typeset,available} from '../local-tex.mjs';

test('Math alphabets preserve TeX, paste and searchable Unicode',()=>{
  for(const [name,info]of Object.entries(families)){
    const tex=letterTeX(name);
    const [start,end]=snippet(tex);
    assert.equal(tex.slice(start,end),info.example);
    assert.equal(styleRun(name,'\\mathbb{ABC}'),letterTeX(name,'ABC'));
    assert.equal(styleRun(name,'\\mathcal{A}+B'),letterTeX(name,'\\mathcal{A}+B'));
  }
  const ascii=Object.values(ranges).join('');
  for(const variant of ['double-struck','script','fraktur','sans-serif','monospace']){
    assert.equal(unicodeLetters(variant,ascii).normalize('NFKD'),ascii);
  }
  const tex='ℝ+𝔤+𝒜+𝟙';
  assert.equal(expandLetters(tex),'\\mathbb{R}+\\mathfrak{g}+\\mathscr{A}+\\mathbb{1}');
  assert.equal(expandLetters('\\text{ℝ}'),'\\text{ℝ}');
  const tags=Object.entries(encodeTags({...initial,tex},180,60)).map(([key,value])=>({key,value}));
  assert.equal(decodeTags(tags).state.tex,tex);
});

test('Letters palette, selection, command completion and visual mode',async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage({viewport:{width:350,height:850},locale:'ja-JP',colorScheme:'dark'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
  await p.goto(pathToFileURL(process.env.SLIDEMATH_OFFLINE?'SlideMath-Editor.html':'dist/index.html').href);
  const ready=()=>p.waitForFunction(()=>!document.getElementById('primary').disabled);
  const click=s=>p.click(s),choose=async style=>{await click('#letterFamily');await click('[data-family="'+style+'"]')};
  const code=p.locator('#code');
  await ready();await click('#new');await click('[data-tab="特殊文字"]');
  assert.equal(await p.locator('.letterGrid button').count(),26);
  await click('[data-letter=R]');await click('[data-letter=C]');
  assert.equal(await code.inputValue(),'\\mathbb{R}\\mathbb{C}');
  await click('#letterRange button:last-child');await click('[data-letter="1"]');
  await click('#letterRange button:nth-child(2)');await click('[data-letter="f"]');
  await ready();assert((await code.inputValue()).endsWith('\\mathbb{1}\\mathbb{f}'));
  await choose('mathcal');
  assert(await p.locator('#letterRange button:nth-child(2)').isDisabled());
  await code.fill('x+L');await p.keyboard.press('Shift+ArrowLeft');
  await click('#applyLetters');assert.equal(await code.inputValue(),'x+\\mathcal{L}');
  await click('#undo');assert.equal(await code.inputValue(),'x+L');
  await code.fill('\\mathfr');await p.keyboard.press('Tab');await p.keyboard.type('h');
  assert.equal(await code.inputValue(),'\\mathfrak{h}');
  await code.fill('\\mathbb');await p.keyboard.press('Tab');await p.keyboard.type('Q');
  assert.equal(await code.inputValue(),'\\mathbb{Q}');
  await code.fill('A+B');await click('#visual');
  for(const family of Object.keys(families)){
    await p.locator('math-field').evaluate(f=>{f.setValue('A+B');f.focus();f.selection={ranges:[[2,3]]}});
    await choose(family);await click('#applyLetters');
    assert.equal(await p.locator('math-field').evaluate(f=>f.value),'A+'+letterTeX(family,'B'));
  }
  await click('#new');await choose('mathbb');await click('[data-letter=Z]');await click('#tex');await ready();
  assert.equal(await code.inputValue(),'\\mathbb{Z}');
  await code.fill('x\\in\\mathbb{R},\\quad \\mathcal{L}(x)=\\mathfrak{g}');await ready();
  await p.waitForFunction(()=>[...document.querySelectorAll('#symbols img')].every(n=>n.naturalWidth));
  if(process.env.SLIDEMATH_SCREEN){
    await p.mouse.move(2,2);await p.screenshot({path:'build/screens/letter-panel.png'});
  }
  await code.fill('𝟙+ℝ+𝔤');await ready();assert.equal(await p.isVisible('#problem'),false);
  for(const width of [300,320,350,425,740,768]){
    await p.setViewportSize({width,height:700});
    for(const sel of ['#tabs','#symbols','#letterFamily','#control'])assert(await p.locator(sel).evaluate(n=>n.scrollWidth-n.clientWidth<3),sel+' '+width);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('XeLaTeX supports the six alphabet commands',{skip:!process.env.SLIDEMATH_NATIVE||!available},async()=>{
  for(const font of Object.keys(FONTS)){
    const svg=await typeset({...initial,font,tex:'\\mathbb{RNZfx1}+\\mathcal{L}+\\mathscr{Ff}+\\mathfrak{g}+\\mathsf{T}+\\mathtt{x}'});
    assert.match(svg,/<path/);assert.doesNotMatch(svg,/<text/);
  }
});
