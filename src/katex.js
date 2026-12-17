import katex from 'katex';
import 'katex/contrib/mhchem';
import {parse} from 'opentype.js';
import {ttfs,alphabetExtras} from 'tex-fonts';

const em=128;
const cache=new Map();
const ns='http://www.w3.org/2000/svg';
for(const {family,table} of Object.values(alphabetExtras))katex.__setFontMetrics(family,table);

// Reserve the actual advance in the KaTeX line. An empty inline block's
// bottom edge marks the baseline even in fractions and nested scripts.
function extraLetters(root){
  const positions=[];
  for(const span of root.querySelectorAll('.mathbb,.mathscr')){
    const {glyphs}=alphabetExtras[span.classList.contains('mathbb')?'mathbb':'mathscr'];
    for(const text of [...span.childNodes]){
      if(text.nodeType!==Node.TEXT_NODE||!/[a-z0-9]/.test(text.data))continue;
      const fragment=document.createDocumentFragment();
      for(const c of text.data){
        const glyph=glyphs[c];
        if(!glyph){fragment.append(c);continue}
        const slot=document.createElement('i');
        slot.style.cssText='display:inline-block;vertical-align:baseline;height:0;width:'+glyph.width+'em';
        fragment.append(slot);positions.push({slot,glyph});
      }
      text.replaceWith(fragment);
    }
  }
  return positions;
}
function el(tag, attrs) {
  const node=document.createElementNS(ns,tag);
  for (const [key,val] of Object.entries(attrs)) node.setAttribute(key,typeof val==='number'?+val.toFixed(4):val);
  return node;
}
function getFont(css) {
  const family=css.fontFamily.split(',')[0].replace(/["']/g,'').trim();
  const bold=+css.fontWeight>=600, italic=css.fontStyle==='italic';
  const file=family+'-'+((bold?'Bold':'')+(italic?'Italic':'')||'Regular');
  if (!ttfs[file]) return null;
  if (!cache.has(file)) {
    const bytes=Uint8Array.from(atob(ttfs[file]),s=>s.charCodeAt(0));
    cache.set(file,parse(bytes.buffer));
  }
  return cache.get(file);
}
function addText(t,origin,out,state) {
  const {node,mark}=t;
  const css=getComputedStyle(node.parentElement);
  if(css.visibility==='hidden') return;
  const f=getFont(css), size=parseFloat(css.fontSize);
  const baseline=mark.getBoundingClientRect().top-origin.top;
  let i=0;
  const range=new Range();
  for (const ch of node.data) {
    const start=i;
    i+=ch.length;
    if (/[\s\u200B\u2061\u2062\u2063\uFEFF]/u.test(ch)) continue;
    range.setStart(node,start); range.setEnd(node,i);
    const x=range.getBoundingClientRect().left-origin.left;
    const glyph=f?.charToGlyph(ch);
    if (glyph?.index) {
      const d=glyph.getPath(x,baseline,size).toPathData(3);
      if (d) out.append(el('path',{d,fill:css.color,...(state.weight?{stroke:css.color,'stroke-width':size*state.weight/1000,'stroke-linejoin':'round'}:{})}));
    } else {
      const text=el('text',{x,y:baseline,fill:css.color,'font-family':'serif','font-size':size});
      text.textContent=ch; out.append(text);
    }
  }
}
function addLines(span,origin,out) {
  const style=getComputedStyle(span);
  if (style.visibility==='hidden') return;
  const b=span.getBoundingClientRect();
  const x=b.left-origin.left,y=b.top-origin.top,width=b.width,height=b.height;
  if (style.backgroundColor!=='rgba(0, 0, 0, 0)' && style.backgroundColor!=='transparent')
    out.append(el('rect',{x,y,width,height,fill:style.backgroundColor}));
  for (const side of ['Left','Right','Top','Bottom']) {
    const w=parseFloat(style['border'+side+'Width']);
    if (w) {
      const horiz=side==='Top'||side==='Bottom';
      out.append(el('rect',{x:x+(side==='Right'?width-w:0),y:y+(side==='Bottom'?height-w:0),
        width:horiz?width:w,height:horiz?w:height,fill:style['border'+side+'Color']}));
    }
  }
}
// Calibrate to the browser's own KaTeX layout. Text ranges locate glyphs, zero-size
// inline-blocks locate each baseline including stacked limits, scripts and fractions.
export async function katexSvg(source,state) {
  const box=document.createElement('div');
  box.setAttribute('aria-hidden','true');
  box.style.cssText='position:fixed;left:0;top:0;width:max-content;white-space:nowrap;line-height:normal;opacity:0;pointer-events:none;z-index:-5;letter-spacing:normal;color:'+state.color;
  katex.render(source,box,{displayMode:state.display,throwOnError:true,output:'html',trust:false,
    strict:'ignore',maxSize:40,maxExpand:1000,macros:{'\\bm':'\\boldsymbol{#1}','\\R':'\\mathbb{R}','\\C':'\\mathbb{C}','\\N':'\\mathbb{N}','\\Z':'\\mathbb{Z}'}});
  const root=box.querySelector('.katex');
  // An inline expression must stay on the same baseline in narrow task panes.
  Object.assign(root.style,{fontSize:em+'px',display:'inline-block',width:'max-content',whiteSpace:'nowrap'});
  const baseline=document.createElement('i');
  baseline.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';
  root.append(baseline);
  const extras=extraLetters(root);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const texts=[];
  while(walker.nextNode()) {
    const node=walker.currentNode;
    if (!node.data.replace(/[\s\u200B]/g,'') || node.parentElement.closest('svg')) continue;
    const mark=document.createElement('i');
    mark.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';
    texts.push({node,mark});
  }
  for(const {node,mark} of texts) node.after(mark);
  document.body.append(box);
  const out=el('svg',{});
  try {
    root.getBoundingClientRect();
    await document.fonts.ready;
    const origin=root.getBoundingClientRect();
    for (const span of root.querySelectorAll('span')) addLines(span,origin,out);
    for (const t of texts) addText(t,origin,out,state);
    for(const {slot,glyph} of extras){
      const css=getComputedStyle(slot);
      if(css.visibility==='hidden')continue;
      const rect=slot.getBoundingClientRect(),scale=parseFloat(css.fontSize)/1000;
      const transform='translate('+(rect.left-origin.left)+' '+(rect.top-origin.top)+') scale('+scale+' '+(-scale)+')';
      out.append(el('path',{d:glyph.d,transform,fill:css.color,...(state.weight?{stroke:css.color,'stroke-width':state.weight,'stroke-linejoin':'round'}:{})}));
    }
    for (const orig of root.querySelectorAll('svg')) {
      const b=orig.getBoundingClientRect(),css=getComputedStyle(orig);
      if (css.visibility==='hidden') continue;
      const svg=orig.cloneNode(true);
      for(const [k,v] of Object.entries({x:b.left-origin.left,y:b.top-origin.top,width:b.width,height:b.height,
        fill:css.color,stroke:'none',overflow:'hidden'})) svg.setAttribute(k,v);
      for (const line of svg.querySelectorAll('line')) line.setAttribute('stroke',css.color);
      out.append(svg);
    }
    // Tight ink bounds, with KaTeX's nested SVG viewports clipped explicitly.
    const bounds=[];
    const measure=el('svg',{width:0,height:0});
    box.append(measure);
    const g=el('g',{});
    measure.append(g);
    for (const elem of [...out.children]) {
      if (elem.localName==='svg') {
        const [x,y,w,h]=['x','y','width','height'].map(n=>+elem.getAttribute(n));
        bounds.push([x,y,x+w,y+h]);
      } else g.append(elem);
    }
    if (g.children.length) {
      const b=g.getBBox();
      bounds.push([b.x,b.y,b.x+b.width,b.y+b.height]);
    }
    out.prepend(...g.childNodes);
    if (!bounds.length) throw Error('数式を入力してください。');
    const x=Math.min(...bounds.map(b=>b[0])),y=Math.min(...bounds.map(b=>b[1]));
    out.setAttribute('viewBox',[x,y,Math.max(...bounds.map(b=>b[2]))-x,Math.max(...bounds.map(b=>b[3]))-y].join(' '));
    out.baseline=baseline.getBoundingClientRect().top-origin.top;
    return out;
  } finally {box.remove()}
}
