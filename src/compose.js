import {shapeText} from './mac-fonts.js';
import {clean} from './model.js';
import {render} from './render.js';
import {layout,mathFace,ptPerCm,ratio,splitText,textFonts} from './text-box.js';

const ns='http://www.w3.org/2000/svg';
const round=n=>+n.toFixed(4);
function element(tag,attrs){
  const node=document.createElementNS(ns,tag);
  for(const [key,v] of Object.entries(attrs))node.setAttribute(key,typeof v==='number'?round(v):v);
  return node;
}

// Reusing the same expressions makes width and leading controls responsive.
// Only sanitized SVG returned by the math renderer is cached.
const cache=new Map();
async function mathRun(s,tex,size){
  const opts={...s,tex,box:undefined,display:false,padding:0};
  const key=JSON.stringify(opts);
  if(!cache.has(key)){
    const math=await render(opts);
    const root=new DOMParser().parseFromString(math.svg,'image/svg+xml').documentElement;
    const [x,y,w]=root.getAttribute('viewBox').split(' ').map(Number);
    if(cache.size>=96)cache.delete(cache.keys().next().value);
    cache.set(key,{math,root,x,y,w});
  }
  const {math,root,x,y,w}=cache.get(key);
  const k=size/s.size,scale=k*math.width/w;
  const left=s.engine==='katex'?Math.max(0.025,0.8/s.size)*size:0;
  return {math:true,width:Math.max(.01,k*math.width-2*left),up:math.baseline*k,
    down:(math.height-math.baseline)*k,draw(x0,y0){
      const g=element('g',{transform:'translate('+round(x0-left-x*scale)+' '+round(y0-math.baseline*k-y*scale)+') scale('+scale+')'});
      g.append(...root.cloneNode(true).childNodes);
      return g;
    }};
}

export async function compose(value){
  const s=clean(value),box=s.box;
  const runs=splitText(s.tex);
  const shapes=await shapeText(box.face,runs);
  const font=textFonts[box.face]||box.face.slice(4),size=s.size*ratio(box,box.face)/100;
  const mathSize=s.size*ratio(box,mathFace(s))/100;
  const ctx=document.createElement('canvas').getContext('2d');
  const family=({yu:'YuGothic, Yu Gothic, Hiragino Sans, sans-serif',mincho:'YuMincho, Yu Mincho, Hiragino Mincho ProN, serif'})[box.face]||font;
  ctx.font='128px '+family;
  await document.fonts.ready;
  const metrics=ctx.measureText('あ国Ågj');
  const unit=size/128;
  const advances=new Map();
  function measure(text){
    const glyph=shapes?.get(text);
    if(glyph)return glyph.w*size/1000;
    if(!advances.has(text))advances.set(text,ctx.measureText(text).width*unit);
    return advances.get(text);
  }
  const pad=Math.max(1,s.size*s.padding/100,.04*size);
  const ratioPt=size/1000;
  const faces=shapes?Array.from(shapes.values()):[];
  const extraL=ratioPt*Math.max(0,...faces.map(g=>-g.left));
  const extraR=ratioPt*Math.max(0,...faces.map(g=>g.right-g.w));
  const limit=box.width*ptPerCm-2*pad-extraL-extraR;
  const parts=[];
  for(const run of runs)parts.push(run.tex!=null?await mathRun(s,run.tex,mathSize):run);
  const flow=layout(parts,{measure,limit,em:size,auto:box.auto,align:box.align,gap:size*box.gap,
    leading:size*box.leading,ascent:Math.max(.88,metrics.actualBoundingBoxAscent/128,...faces.map(g=>g.up/1000))*size,
    descent:Math.max(.16,metrics.actualBoundingBoxDescent/128,...faces.map(g=>g.down/1000))*size});
  const width=round(flow.width+2*pad+extraL+extraR),height=round(flow.height+2*pad);
  if(height>14000)throw Error('文章が長すぎます。ボックスを分けてください。');
  const out=element('svg',{viewBox:'0 0 '+width+' '+height,width:round(width*4/3)+'px',height:round(height*4/3)+'px'});
  for(const row of flow.rows){
    const x=pad+extraL+row.x,y=pad+row.y;
    for(const item of row.items){
      if(item.math){
        out.append(item.draw(x+item.x,y));
      }else if(shapes?.get(item.text)?.d){
        const glyph=shapes.get(item.text);
        out.append(element('path',{d:glyph.d,fill:box.color,
          transform:'translate('+round(x+item.x)+' '+round(y)+') scale('+round(ratioPt)+')'}));
      }else{
        // PowerPoint rewrites CSS fallback lists and can replace CJK glyphs
        // while printing. Use the selected face alone in the Mac SVG.
        const text=element('text',{'font-family':/Mac/.test(navigator.platform)?font:family,'font-size':size,fill:box.color,x:x+item.x,y});
        text.textContent=item.text;
        out.append(text);
      }
    }
  }
  return {svg:new XMLSerializer().serializeToString(out),width,height,lines:flow.rows.length,fontDependent:!!out.querySelector('text')};
}
