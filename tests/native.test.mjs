import {test} from 'node:test';
import assert from 'node:assert/strict';
import {typeset,available} from '../local-tex.mjs';
import {initial,FONTS,templates} from '../src/model.js';
test('Real TeX Live + dvisvgm', {skip:!process.env.SLIDEMATH_NATIVE || !available}, async t=>{
 for(const font of Object.keys(FONTS)){
   await t.test('Inline '+font,async()=>{
     const svg=await typeset({...initial,font,tex:'f_j^2 + \\frac{a}{b} = \\hat{f}',display:false});
     assert.match(svg,/<path/);assert.doesNotMatch(svg,/NaN/);
   });
 }
 for(const [font,tex] of [...Object.keys(FONTS).map(f=>[f,initial.tex]),['newcm','\\text{試験} \\quad a_1 + b^2'],['newcm',templates[9][1]],['stix2',templates[11][1]],['newcm',templates.find(([n])=>n.includes('2か所'))[1]]]){
   await t.test(font+' '+tex,async()=>{
     const svg=await typeset({...initial,tex,font});
     assert.match(svg,/<path/);
     assert.doesNotMatch(svg,/<(?:script|text|image|use)\b/i);
   });
 }
});
