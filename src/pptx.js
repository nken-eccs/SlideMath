// Read only dimensions and equation tags. Do not unzip media, run macros,
// follow external relationships or send any slide contents off this Mac.
import {unzipSync,strFromU8} from 'fflate';
import {decodeTags} from './model.js';
const child=(el,tag)=>Array.from(el?.children||[]).find(e=>e.localName===tag);
const all=(el,tag)=>Array.from(el?.getElementsByTagNameNS('*',tag)||[]);
const num=(el,key)=>Number(el?.getAttribute(key)||0);
const rid=e=>Array.from(e?.attributes||[]).find(a=>a.localName==='id'&&a.namespaceURI)?.value;
const xmlError='資料のスライド構成を読み取れませんでした。PPTX 形式で保存してお試しください。';
const relPath=source=>source.replace(/([^/]+)$/,'_rels/$1.rels');
const on=value=>['true','1','on'].includes(value);
function transform(parent,xf,group) {
  const off=child(xf,'off'),ext=child(xf,'ext');
  const x=num(off,'x'),y=num(off,'y'),w=num(ext,'cx'),h=num(ext,'cy');
  if(w<=0||h<=0)return null;
  const center=parent.translate(x+w/2,y+h/2).rotate(num(xf,'rot')/60000);
  if(group){
    const o=child(xf,'chOff'),size=child(xf,'chExt');
    return center.scale(on(xf.getAttribute('flipH'))?-1:1,on(xf.getAttribute('flipV'))?-1:1)
      .translate(-w/2,-h/2).scale(w/(num(size,'cx')||w),h/(num(size,'cy')||h)).translate(-num(o,'x'),-num(o,'y'));
  }
  return {cx:center.e,cy:center.f,width:w*Math.hypot(center.a,center.b),height:h*Math.hypot(center.c,center.d),rotation:Math.atan2(center.b,center.a)};
}
export function slidesFromPackage(data) {
  let inflated=0;
  const files=unzipSync(data,{filter:entry=>{
    if(!/^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(?:_rels\/)?[^/]+\.xml(?:\.rels)?|tags\/[^/]+\.xml)$/.test(entry.name))return false;
    inflated+=entry.originalSize;
    if(inflated>96*1024*1024)throw Error('スライドのデータ量が上限を超えています。');
    return true;
  }});
  const parse=path=>{
    if(!files[path])throw Error(xmlError);
    const text=strFromU8(files[path]);
    if(/<!DOCTYPE/i.test(text))throw Error(xmlError);
    const dom=new DOMParser().parseFromString(text,'application/xml');
    if(all(dom,'parsererror').length)throw Error(xmlError);
    return dom.documentElement;
  };
  function relationships(source,kind) {
    const map=new Map(),path=relPath(source);
    if(!files[path])return map;
    for(const e of all(parse(path),'Relationship')){
      if(e.getAttribute('TargetMode')==='External'||!e.getAttribute('Type')?.endsWith('/'+kind))continue;
      const u=new URL(e.getAttribute('Target'),'https://package.invalid/'+source);
      if(u.origin==='https://package.invalid')map.set(e.getAttribute('Id'),u.pathname.slice(1));
    }
    return map;
  }
  const path='ppt/presentation.xml',pres=parse(path),size=child(pres,'sldSz');
  const width=num(size,'cx'),height=num(size,'cy'),slides=[];
  if(!width||!height)throw Error(xmlError);
  const byId=relationships(path,'slide');
  for(const slideId of all(child(pres,'sldIdLst'),'sldId')){
    const part=byId.get(rid(slideId)),root=parse(part),links=relationships(part,'tags');
    const slide={hidden:['0','false','off'].includes(root.getAttribute('show')),formulas:[]};
    slides.push(slide);
    function read(tree,matrix){
      for(const el of tree?.children||[]){
        const group=el.localName==='grpSp';
        if(!group && el.localName!=='pic'&&el.localName!=='sp')continue;
        const nv=child(el,group?'nvGrpSpPr':el.localName==='pic'?'nvPicPr':'nvSpPr');
        if(on(child(nv,'cNvPr')?.getAttribute('hidden')))continue;
        const xf=child(child(el,group?'grpSpPr':'spPr'),'xfrm');
        if(group){const m=transform(matrix,xf,true);if(m)read(el,m);continue}
        const file=links.get(rid(all(nv,'tags')[0]));
        if(!file||!files[file])continue;
        const rec=decodeTags(all(parse(file),'tag').map(t=>({key:t.getAttribute('name')||'',value:t.getAttribute('val')||''})));
        if(!rec)continue;
        const box=transform(matrix,xf,false);
        if(!box||box.cx<0||box.cx>width||box.cy<0||box.cy>height)continue;
        slide.formulas.push({...box,tex:rec.state.tex,...(rec.state.box?{mixed:true}:{})});
      }
    }
    read(child(child(root,'cSld'),'spTree'),new DOMMatrix());
  }
  if(!slides.length)throw Error(xmlError);
  return {width,height,slides};
}
