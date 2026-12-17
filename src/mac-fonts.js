import {systemFace,textUnits} from './text-box.js';

const token=document.querySelector('meta[name=font-service]')?.content;
export const nativeFonts=!!token;
async function request(route,data){
  const response=await fetch('/'+route,{method:'POST',
    headers:{'Content-Type':'application/json','X-SlideMath':token},
    body:JSON.stringify(data)});
  if(!response.ok)throw Error('このフォントを読み込めません。別の書体を選択してください。');
  return response.json();
}
export const catalog=new Map();
let refreshing;
export async function refreshFonts(){
  if(!token)return;
  if(refreshing)return refreshing;
  refreshing=request('fonts',{}).then(rows=>{
    if(!Array.isArray(rows)||!rows.length)throw Error('フォント一覧を取得できませんでした。');
    catalog.clear();
    for(const [ps,family,local,style,localStyle] of rows){
      const id='sys:'+ps;
      if(!systemFace(id))continue;
      catalog.set(id,{id,ps,family,local,style,localStyle});
    }
  }).finally(()=>{refreshing=null});
  return refreshing;
}
export function faceName(id,en){
  const info=catalog.get(id);
  if(!info)return id.slice(4);
  return (en?info.family:info.local)+' '+(en?info.style:info.localStyle);
}
const glyphs=new Map();
async function outlines(id,units){
  if(!glyphs.has(id)){
    if(glyphs.size>=5)glyphs.delete(glyphs.keys().next().value);
    glyphs.set(id,new Map());
  }
  const cache=glyphs.get(id),current=new Map();
  const strings=[];
  for(const text of units){
    if(cache.has(text))current.set(text,cache.get(text));
    else strings.push(text);
  }
  if(!strings.length)return current;
  const data=await request('text-paths',{name:id.slice(4),strings});
  if(!Array.isArray(data)||data.length!==strings.length)throw Error('このフォントを読み込めません。別の書体を選択してください。');
  if(cache.size+strings.length>4000)cache.clear();
  data.forEach(([w,d,up,down,left,right],i)=>{
    const glyph={w,d,up,down,left,right};
    current.set(strings[i],glyph);
    if(cache.size<4000)cache.set(strings[i],glyph);
  });
  // Layout metrics belong to this box alone, even when outlines are shared.
  return current;
}

export async function shapeText(id,runs){
  if(!systemFace(id))return null;
  if(!token)throw Error('この書体での再組版には Mac 版の SlideMath が必要です。');
  const result=await outlines(id,textUnits(runs));
  // Some fonts claim CJK coverage but ship blank glyphs. A nonzero advance
  // without ink would silently drop a character in PowerPoint.
  const fallback='sys:HiraginoSans-W3';
  if(id!==fallback){
    const missing=[];
    for(const [text,g] of result){
      if(!g.d&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text))missing.push(text);
    }
    if(missing.length){
      const extra=await outlines(fallback,missing);
      for(const [text,g] of extra)if(g.d)result.set(text,g);
    }
  }
  return result;
}
