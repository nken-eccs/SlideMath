import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean,encodeTags,decodeTags} from '../src/model.js';
import {layout,splitText,nextItem,toggleList,atMath} from '../src/text-box.js';

const basic={em:10,measure:t=>Array.from(t).length*10,limit:74,gap:2.5,leading:16,ascent:9,descent:2};
const math={math:true,width:18,up:10,down:3};
const body=text=>({text});
test('Mixed tags round trip independently from legacy equation state',()=>{
 const value=clean({tex:'式$E=mc^2$。',box:{face:'mincho',scales:{mincho:112,newcm:95,katex:110},align:'justify',width:20,gap:0.125}});
 const tags=Object.entries(encodeTags(value,520,100)).map(([key,value])=>({key,value}));
 assert.deepEqual(decodeTags(tags).state,value);
 const unsafe=clean({tex:'ok',box:{face:'prototype',width:Infinity,gap:-1,color:'url(bad)',scales:{bad:2,katex:700}}});
 assert.deepEqual(unsafe.box.scales,{katex:200});assert.equal(unsafe.box.face,'yu');assert.equal(unsafe.box.gap,0);
 assert.ok(!clean({tex:'y'}).box);
});
test('Escaped dollars and nested TeX environments survive scanning',()=>{
 const input='値は$\\begin{cases}x&x>0\\\\0&x=0\\end{cases}$、\\(r^2\\)。\\$10\\\\次';
 const parts=splitText(input);
 assert.equal(parts[1].tex,'\\begin{cases}x&x>0\\\\0&x=0\\end{cases}');
 assert.equal(parts[3].tex,'r^2');
 assert.equal(parts[4].text,'。$10\n次');
 assert.equal(atMath(input,4).start,3);
 assert.throws(()=>splitText('数式$r'));
 assert.throws(()=>splitText('数式$$'));
});
test('Four-per-em gaps vanish at a break and before Japanese punctuation',()=>{
 const {rows}=layout([body('式'),math,body('の場合')],basic);
 assert.deepEqual(rows[0].items.map(t=>t.x),[0,12.5,33,43,53]);
 const r=layout([body('最初の文字列'),math,body('。')],basic).rows;
 assert.equal(r.length,2);assert.equal(r[1].items[0].x,0);assert.equal(r[1].items[1].x,18);
 assert.throws(()=>layout([{...math,width:90}],basic),/数式/);
});
test('Paragraph composition justifies internal lines and respects punctuation and hard breaks',()=>{
 const {rows}=layout([body('文字を並べると、少し長い文章になる。次の行には「式」を含む。\n改行')],{...basic,align:'justify'});
 assert.ok(rows.length>=4);
 for(const r of rows.slice(0,-2))assert.ok(Math.abs(r.width-basic.limit)<.001);
 for(const r of rows){
   assert.doesNotMatch(r.items[0].text,/^[、。」]/);
   assert.notEqual(r.items.at(-1).text,'「');
 }
 assert.equal(rows.at(-1).width,20);
 const eq=layout([body('直径'),math,body('の長さから円の半径を求める。')],{...basic,align:'justify'}).rows[0];
 const i=eq.items.findIndex(t=>t.math);
 assert.ok(Math.abs(eq.items[i].x-eq.items[i-1].x-12.5)<1e-6);
 assert.ok(Math.abs(eq.items[i+1].x-eq.items[i].x-20.5)<1e-6);
});
test('Lists continue on Enter, indent following lines and end at an empty item',()=>{
 const {tex}=toggleList('半径\n面積',0,5,'number');
 assert.equal(tex,'1. 半径\n2. 面積');
 assert.equal(nextItem(tex,5,5).tex,'1. 半径\n2. \n3. 面積');
 assert.equal(nextItem('- abc\n- ',8,8).tex,'- abc\n');
 assert.equal(toggleList(tex,0,tex.length,'number').tex,'半径\n面積');
 const {rows}=layout([body('1. 日本語の文章と数式を一緒に表示します。\n2. 短い項目')],basic);
 assert.equal(rows[0].items[0].text,'1.');assert.equal(rows[0].items[1].x,rows[1].items[0].x);
 assert.equal(rows.at(-1).items[0].text,'2.');
 assert.equal(layout([body('- 項目')],{...basic,auto:true}).rows[0].items[0].text,'•');
});
