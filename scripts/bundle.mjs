import fs from 'node:fs';
import {build} from 'esbuild';
import {FONTS} from '../src/model.js';
import {mathjax} from '@mathjax/src/mjs/mathjax.js';
import {MathJaxNewcmFont} from '@mathjax/mathjax-newcm-font/mjs/svg.js';
import metrics from '../node_modules/katex/src/fontMetricsData.js';

// KaTeX's AMS and Script faces contain mainly capitals. Reuse the bundled
// New Computer Modern outlines and dimensions for the missing characters.
// This is done at build time. No font downloads or system fonts are needed.
mathjax.asyncLoad=path=>import(path);
const newcm=new MathJaxNewcmFont();
const alphabetExtras={};
for(const [style,family,variant] of [['mathbb','AMS-Regular','double-struck'],['mathscr','Script-Regular','script']]){
  const table={...metrics[family]},glyphs={};
  for(const char of 'abcdefghijklmnopqrstuvwxyz'+(style==='mathbb'?'0123456789':'')){
    const code=char.codePointAt(0);
    if(table[code])continue;
    const alias=await mathjax.handleRetriesFor(()=>newcm.getChar(variant,code));
    const point=alias[3].smp;
    const [height,depth,width,info]=await mathjax.handleRetriesFor(()=>newcm.getChar('normal',point));
    if(!info.p||!width)throw Error('Missing outline for '+style+' '+char);
    table[code]=[depth,height,info.ic||0,info.sk||0,width];
    glyphs[char]={width,d:'M'+info.p+'Z'};
  }
  alphabetExtras[style]={family,table,glyphs};
}
const glyphs=[];
const dir='node_modules/katex/dist/fonts/';
const ttfs=Object.fromEntries(fs.readdirSync(dir).filter(x=>x.endsWith('.ttf')).map(f=>[f.slice(0,-4),fs.readFileSync(dir+f,'base64')]));
for (const id of Object.keys(FONTS)) {
  const dir='@mathjax/mathjax-'+id+'-font/mjs/svg/dynamic/';
  for (const file of fs.readdirSync('node_modules/'+dir).filter(x=>x.endsWith('.js'))) {
    glyphs.push(JSON.stringify(dir.replace('/mjs/','/js/')+file)+':()=>import('+JSON.stringify(dir+file)+')');
  }
}
export async function bundle(entry,outfile) {
  await build({entryPoints:[entry],outfile,format:'iife',bundle:true,target:['safari16','chrome110'],minify:true,
    define:{'process.env.NODE_ENV':'"production"','import.meta.url':'document.baseURI'},
    plugins:[{name:'glyph-data',setup(b){
      b.onResolve({filter:/^tex-fonts$/},()=>({path:'tex-fonts',namespace:'fonts'}));
      b.onLoad({filter:/.*/,namespace:'fonts'},()=>({contents:'export const ttfs='+JSON.stringify(ttfs)+';export const alphabetExtras='+JSON.stringify(alphabetExtras)}));
      b.onResolve({filter:/^glyph-data$/},()=>({path:'glyph-data',namespace:'slidemath'}));
      b.onLoad({filter:/.*/,namespace:'slidemath'},()=>({
        contents:'export const dynamicGlyphs={'+glyphs.join(',')+'}',resolveDir:process.cwd()
      }));
    }}]});
}
