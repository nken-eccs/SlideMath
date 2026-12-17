import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean,initial,encodeTags,decodeTags,unwrap,palettes,snippet} from '../src/model.js';
import {validate} from '../local-tex.mjs';
test('Office tags preserve case, Japanese, styles and long equations',()=>{
  for (const engine of ['local','mathjax','katex']){
    const state={...initial,engine,tex:'\\Omega+\\omega+\\text{例}'.repeat(120),font:'stix2',display:false,size:24.5,bold:true,weight:10};
    const tags=Object.entries(encodeTags(state,253,45)).map(([key,value])=>({key,value:value.toUpperCase()})).reverse();
    assert(tags.every(t=>t.value.length<=220));
    assert.equal(tags.at(-1).key,'TEXPANE_V1_0');
    assert.deepEqual(decodeTags(tags).state,state);
    assert.equal(decodeTags(tags.slice(1)),null);
  }
});
test('Selection data is bounded and invalid tags are ignored',()=>{
  assert.equal(decodeTags([{key:'OTHER',value:'12'}]),null);
  assert.equal(decodeTags([{key:'TEXPANE_V1_0',value:'gg'}]),null);
  assert.equal(clean({...initial,font:'toString',color:'url(foo)',size:9000}).size,200);
  assert.throws(()=>clean({tex:'x'.repeat(6001)}));
  assert.equal(unwrap(' $$x+y$$ '),'x+y');
});
test('Local TeX accepts math and rejects file, shell and macro commands',()=>{
  for(const tex of ['\\write18{a}','\\input{b}','\\csname x\\endcsname','\\special{foo}','\\begin{document}','^^41','\\includegraphics{x}','\\newcommand{\\hello}{}','\\def\\X{Y}']) assert.throws(()=>validate(tex));
  for(const [,tex] of Object.values(palettes).flat()) validate(tex);
});
test('Palette selects placeholders and leaves literal symbols intact',()=>{
  for(const [name,tex] of [...palettes['基本'],...palettes['構造']]){
    const where=snippet(tex);
    if(where)assert(where[0]>=0&&where[1]>where[0]&&where[1]<=tex.length,name);
  }
  assert.equal(snippet('\\xi '),null);
  assert.deepEqual(snippet('\\frac{a}{b}'),[6,7]);
});
import {normalizeLines,splitOuter,parseBlock,blockText,kinds} from '../src/lines.js';
test('TeX line breaks and nested alignment environments',()=>{
  const raw=String.raw;
  for(const [kind,sample] of Object.entries(kinds)){
    const body=blockText(kind,sample.prefix||'',sample.rows);
    assert.equal(normalizeLines(body),body);
    assert.deepEqual(parseBlock(body,kind).rows,sample.rows);
  }
  assert.match(normalizeLines(raw`a&=b\\c&=d`),/begin\{aligned\}/);
  assert.match(normalizeLines('a&=b\nc&=d'),/begin\{aligned\}/);
  assert.match(normalizeLines(raw`a=b\\c=d`),/begin\{gathered\}/);
  const nested=raw`A&=\begin{pmatrix}a&b\\c&d\end{pmatrix}\\B&=C`;
  assert.equal(splitOuter(nested,'\\\\').length,2);
  assert.equal(splitOuter(nested,'&').length,3);
  assert.equal(normalizeLines(raw`\begin{align*}x&=1\\y&=2\end{align*}`),raw`\begin{aligned}x&=1\\y&=2\end{aligned}`);
});
test('Multiple alignment points, empty columns, escaped ampersands and nested cells',()=>{
  const raw=String.raw;
  const tex=raw`x &= a + b & u &= 2a \\ y_1 &= c & v_2 &= c+d`;
  const matrix=parseBlock(normalizeLines(tex),'aligned');
  assert.deepEqual(matrix.rows,[['x','= a + b','u','= 2a'],['y_1','= c','v_2','= c+d']]);
  assert.deepEqual(parseBlock(blockText('aligned','',matrix.rows),'aligned'),matrix);
  const tricky=raw`a&=b&&\text{A\&B}&=&\begin{pmatrix}a&b\\c&d\end{pmatrix}\\&=c`;
  const m=parseBlock(normalizeLines(tricky),'aligned');
  assert.equal(m.rows[0].length,6);
  assert.equal(m.rows[0][2],'');
  assert.equal(m.rows[1].length,6);
  assert.deepEqual(parseBlock(blockText('aligned','',m.rows),'aligned'),m);
  assert.match(normalizeLines(raw`\begin{alignat*}{2}x&=y & a&=b\end{alignat*}`),/begin\{alignedat\}/);
});
