import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {systemFace,textUnits} from '../src/text-box.js';

test('Cache outlines across edits but measure only the current box and fill blank CJK glyphs',async t=>{
  const originalFetch=globalThis.fetch;
  globalThis.document={querySelector:()=>({content:'test'})};
  t.after(()=>{globalThis.fetch=originalFetch;delete globalThis.document});
  const calls=[];
  globalThis.fetch=async(url,{body})=>{
    const {name,strings}=JSON.parse(body);
    calls.push([name,strings]);
    assert.equal(url,'/text-paths');
    const data=strings.map(text=>[1000,text==='界'&&name==='Test'?'':'M0 0Z',880,100,0,1000]);
    return {ok:true,json:async()=>data};
  };
  const {shapeText}=await import('../src/mac-fonts.js');
  const id='sys:Test';
  const a=await shapeText(id,[{text:'世界'}]);
  assert.equal(a.get('界').d,'M0 0Z');
  const b=await shapeText(id,[{text:'世'}]);
  assert.deepEqual([...b.keys()],['世']);
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1],['HiraginoSans-W3',['界']]);
  assert.equal(await shapeText('yu',[{text:'世'}]),null);
  const tokens=textUnits([{tex:'x'},{text:'- test  '},{tex:'y'},{text:'\n- item'}]);
  for(const item of ['-','test','  ','•','item'])assert.ok(tokens.includes(item));
});

const app='SlideMath Editor.app/Contents/MacOS/SlideMath';
test('Native font catalog returns usable identifiers and real glyph outlines',{
  skip:process.platform!=='darwin'||!process.env.SLIDEMATH_NATIVE||!existsSync(app)
},()=>{
  const catalog=JSON.parse(execFileSync(app,['--list-fonts']));
  assert.ok(catalog.length>0);
  const selectable=new Set(catalog.map(([ps])=>'sys:'+ps));
  assert.equal(selectable.size,catalog.length);
  for(const key of selectable)assert.ok(systemFace(key));
  for(const [font,word] of [['HiraginoSans-W3','質量'],['HelveticaNeue-Bold','office']]){
    if(!selectable.has('sys:'+font))continue;
    const input=JSON.stringify({name:font,strings:[word]});
    const [[w,d,up,down,left,right]]=JSON.parse(execFileSync(app,['--text-paths'],{input}));
    assert.ok(w>0&&up>0&&Number.isFinite(down)&&right>left);
    assert.match(d,/^M/);
  }
});
