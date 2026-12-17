import {mathjax} from '@mathjax/src/mjs/mathjax.js';
import {TeX} from '@mathjax/src/mjs/input/tex.js';
import {SVG} from '@mathjax/src/mjs/output/svg.js';
import {browserAdaptor} from '@mathjax/src/mjs/adaptors/browserAdaptor.js';
import {RegisterHTMLHandler} from '@mathjax/src/mjs/handlers/html.js';
import '@mathjax/src/mjs/input/tex/ams/AmsConfiguration.js';
import '@mathjax/src/mjs/input/tex/amscd/AmsCdConfiguration.js';
import '@mathjax/src/mjs/input/tex/boldsymbol/BoldsymbolConfiguration.js';
import '@mathjax/src/mjs/input/tex/color/ColorConfiguration.js';
import '@mathjax/src/mjs/input/tex/physics/PhysicsConfiguration.js';
import '@mathjax/src/mjs/input/tex/mathtools/MathtoolsConfiguration.js';
import '@mathjax/src/mjs/input/tex/configmacros/ConfigMacrosConfiguration.js';
import '@mathjax/src/mjs/input/tex/textmacros/TextMacrosConfiguration.js';
import '@mathjax/src/mjs/input/tex/cancel/CancelConfiguration.js';
import '@mathjax/src/mjs/input/tex/upgreek/UpgreekConfiguration.js';
import '@mathjax/src/mjs/input/tex/mhchem/MhchemConfiguration.js';
import {MathJaxNewcmFont} from '@mathjax/mathjax-newcm-font/mjs/svg.js';
import {MathJaxFiraFont} from '@mathjax/mathjax-fira-font/mjs/svg.js';
import {MathJaxPagellaFont} from '@mathjax/mathjax-pagella-font/mjs/svg.js';
import {MathJaxStix2Font} from '@mathjax/mathjax-stix2-font/mjs/svg.js';
import {MathJaxTermesFont} from '@mathjax/mathjax-termes-font/mjs/svg.js';
import {dynamicGlyphs} from 'glyph-data';
import {katexSvg} from './katex.js';
import {normalizeLines} from './lines.js';
import {expandLetters} from './letters.js';
import {clean,unwrap} from './model.js';

RegisterHTMLHandler(browserAdaptor());
mathjax.asyncLoad = name => dynamicGlyphs[name]();
// Fira lacks the double-struck numerals. Supply vector glyphs instead of
// leaving a system-dependent <text> run in the PowerPoint picture.
class FiraWithDigits extends MathJaxFiraFont {
  getChar(variant,code){
    const value=super.getChar(variant,code);
    if(!value&&code>=0x1d7d8&&code<=0x1d7e1){
      this.digitFont??=new MathJaxNewcmFont();
      return this.digitFont.getChar('normal',code);
    }
    return value;
  }
}
const fonts = {newcm:MathJaxNewcmFont, fira:FiraWithDigits, pagella:MathJaxPagellaFont, stix2:MathJaxStix2Font, termes:MathJaxTermesFont};
const docs = new Map();
function engine(font) {
  if (!docs.has(font)) {
    const input = new TeX({
      packages:['base','ams','amscd','boldsymbol','color','mathtools','configmacros','textmacros','cancel','upgreek','physics','mhchem'],
      macros:{bm:['\\boldsymbol{#1}',1],R:'\\mathbb{R}',C:'\\mathbb{C}',N:'\\mathbb{N}',Z:'\\mathbb{Z}'},
      maxBuffer:16384,
      formatError(_,err){throw Error(err.message)}
    });
    // MathJax 4 otherwise emits sibling SVGs around inline operators.
    // PowerPoint needs the complete equation as one atomic image.
    const output = new SVG({fontData:fonts[font],fontCache:'none',linebreaks:{inline:false}});
    docs.set(font,mathjax.document('',{InputJax:input,OutputJax:output}));
  }
  return docs.get(font);
}
const allowed = new Set('svg g path rect line polyline polygon circle ellipse text tspan'.split(' '));
const attrs = new Set('viewBox preserveAspectRatio overflow transform d x y x1 y1 x2 y2 width height rx ry r cx cy points stroke fill stroke-width stroke-dasharray stroke-linejoin stroke-linecap stroke-miterlimit fill-rule opacity font-size font-family text-anchor font-style font-weight'.split(' '));
// Keep only standalone geometry. Never carry links, live CSS or TeX data attributes into a slide.
function makePortable(root,state) {
  for (const el of [...root.querySelectorAll('*')]) {
    if (!allowed.has(el.localName)) throw Error('この数式の一部を SVG に変換できません。');
    for (const {name,value} of [...el.attributes]) {
      if (!attrs.has(name) || /url\s*\(/i.test(value)) el.removeAttribute(name);
      else if (value==='currentColor') el.setAttribute(name,state.color);
    }
    if (state.engine!=='katex' && state.weight && el.localName==='path' && el.getAttribute('fill')!=='none' && !el.hasAttribute('stroke-width')) {
      el.setAttribute('stroke-width',String(state.weight*(state.engine==='local'?0.00996264:1)));
      el.setAttribute('stroke-linejoin','round');
      if(state.engine==='local') el.setAttribute('stroke',el.getAttribute('fill')||state.color);
    }
  }
}
const round=n=>Math.round(n*100)/100;
// The font's advance width is not a clipping boundary. For instance the
// italic f in Pagella extends well to the left of its TeX box. Measure the
// complete, sanitized SVG in user coordinates, including nested transforms.
function inkBox(svg,[x,y,w,h],unit,state){
  let left=x,top=y,right=x+w,bottom=y+h;
  // KaTeX has already measured its ink and clipped its stretchy SVG tails.
  if(state.engine!=='katex'){
    const frame=document.createElementNS('http://www.w3.org/2000/svg','svg');
    frame.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
    frame.append(...svg.childNodes);
    document.body.append(frame);
    try{
      const b=frame.getBBox();
      if([b.x,b.y,b.width,b.height].every(Number.isFinite) && (b.width||b.height)){
        left=Math.min(left,b.x);top=Math.min(top,b.y);
        right=Math.max(right,b.x+b.width);bottom=Math.max(bottom,b.y+b.height);
      }
    }finally{frame.remove();svg.append(...frame.childNodes)}
  }
  // Retain a small antialiasing gutter even with user padding turned off.
  const pad=unit*(Math.max(state.padding/100,0.025,0.8/state.size)+state.weight/2000);
  const lo=n=>Math.floor((n-pad)*1e4)/1e4,hi=n=>Math.ceil((n+pad)*1e4)/1e4;
  return [lo(left),lo(top),hi(right)-lo(left),hi(bottom)-lo(top)].map(v=>+v.toFixed(4));
}
export async function render(value,localSVG) {
  const state=clean(value);
  let source=expandLetters(normalizeLines(unwrap(state.tex)));
  if (!source) throw Error('数式を入力してください');
  if (/\\placeholder\b/.test(source)) throw Error('空欄に値を入力してください');
  let svg,unit=1000;
  if(state.engine==='katex') unit=128;
  if(state.engine==='local'){
    if(!localSVG) throw Error('ローカルで組版してください。');
    unit=10*72/72.27;
    svg=new DOMParser().parseFromString(localSVG,'image/svg+xml').documentElement;
    if (svg.localName!=='svg') throw Error('SVG を読み取れません。');
    svg.querySelector('defs:empty')?.remove();
    for(const g of svg.children) if(!g.hasAttribute('fill')) g.setAttribute('fill',state.color);
  }else{
  if (state.upright) source='\\mathrm{'+source+'\n}';
  if (state.bold) source='\\boldsymbol{'+source+'\n}';
  if (state.engine==='katex') svg=await katexSvg(source,state);
  else {
  const doc=engine(state.font);
  const node=await doc.convertPromise(source,{display:state.display,containerWidth:100000});
  svg=node.querySelector('svg');
  if (!svg || node.querySelector('[data-mml-node="merror"]')) throw Error('TeX の式を確認してください。');
  }}
  const view=(svg.getAttribute('viewBox')||'').split(/[ ,]+/).map(Number);
  if (view.length!==4 || !view.every(Number.isFinite) || view[2]<=0 || view[3]<=0 || !svg.querySelector('path,rect,text,line'))
    throw Error('表示できる数式を入力してください。');
  makePortable(svg,state);
  const box=inkBox(svg,view,unit,state);
  const width=round(box[2]*state.size/unit),height=round(box[3]*state.size/unit);
  if (width>14000 || height>14000) throw Error('数式が大きすぎます。改行するかサイズを下げてください。');
  const out=document.createElementNS('http://www.w3.org/2000/svg','svg');
  out.setAttribute('viewBox',box.join(' '));
  out.setAttribute('width',round(width*4/3)+'px');
  out.setAttribute('height',round(height*4/3)+'px');
  out.append(...svg.childNodes);
  const baseline=((svg.baseline??0)-box[1])*state.size/unit;
  return {baseline,svg:new XMLSerializer().serializeToString(out),width,height,fontDependent:!!out.querySelector('text')};
}
export function imageURL(result) { return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(result.svg) }
export async function png(result) {
  const img=new Image();
  img.src=imageURL(result);
  await img.decode();
  const canvas=document.createElement('canvas');
  const scale=Math.min(6,7600/Math.max(result.width,result.height),Math.sqrt(24000000/(result.width*result.height)));
  canvas.width=Math.max(1,Math.round(scale*result.width));
  canvas.height=Math.max(1,Math.round(scale*result.height));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return new Promise((ok,fail)=>canvas.toBlob(b=>b ? ok(b):fail(Error('PNG 変換に失敗しました。'))));
}
