import {encodeTags,decodeTags} from './model.js';
import {png} from './render.js';
const req=(name,ver)=>Office.context.requirements.isSetSupported(name,ver);
const has=ver=>req('PowerPointApi',ver);
const run=cb=>PowerPoint.run(cb);
const tagData=shape=>Array.from(shape.tags.items,t=>({key:t.key,value:t.value}));
const getTags=shape=>decodeTags(tagData(shape));
const describe=shape=>tagData(shape).map(t=>(t.key.startsWith('TEXPANE')?t.key:'?')+' '+t.value.length).join(', ')||'0 tags';
export async function connect(onChange) {
  if (!window.Office) throw Error('Office.js を読み込めません。接続を確認して作業ウィンドウを開き直してください。');
  const ready=await Promise.race([Office.onReady(),new Promise((_,reject)=>setTimeout(()=>reject(Error('PowerPoint との接続がタイムアウトしました。')),15000))]);
  if (ready.host!==Office.HostType.PowerPoint || !has('1.5')) throw Error('PowerPoint API 1.5 以降が必要です。');
  Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged,onChange,()=>{});
}
export async function selection() {
  return run(async ctx=>{
    const slides=ctx.presentation.getSelectedSlides().load('items/id');
    const shapes=ctx.presentation.getSelectedShapes().load('items/id,items/width,items/height');
    await ctx.sync();
    if(slides.items.length!==1 || shapes.items.length!==1) return null;
    const shape=shapes.items[0];
    shape.tags.load('key,value');
    await ctx.sync();
    const record=getTags(shape);
    if(!record && tagData(shape).some(t=>t.key.startsWith('TEXPANE'))) throw Error('情報を読み取れません。 '+describe(shape));
    return record && {...record,shapeWidth:shape.width,shapeHeight:shape.height,raster:tagData(shape).some(t=>t.key==='SLIDEMATH_RASTER'&&t.value==='1'),slideId:slides.items[0].id,id:shape.id};
  });
}
// A single sync reads geometry only. Re-read the tags in prepare before
// replacing anything, and refuse a late change in size or selection.
export async function selectedSize(target){
  return run(async ctx=>{
    const slides=ctx.presentation.getSelectedSlides().load('items/id');
    const shapes=ctx.presentation.getSelectedShapes().load('items/id,items/width,items/height');
    await ctx.sync();
    const shape=shapes.items[0];
    if(slides.items.length!==1||slides.items[0].id!==target.slideId||shapes.items.length!==1||shape.id!==target.id)return null;
    return {width:shape.width,height:shape.height};
  });
}
const changed='選択が変わりました。対象の数式を選び直してください。';
async function prepare(target,result,mixed,guard) {
  return run(async ctx=>{
    const p=ctx.presentation;
    const slides=p.getSelectedSlides().load('items/id');
    const shapes=p.getSelectedShapes().load('items/id');
    const page=has('1.10') ? p.pageSetup.load('slideWidth,slideHeight') : null;
    await ctx.sync();
    if(slides.items.length!==1) throw Error('編集するスライドを1枚選択してください。');
    const slide=slides.items[0];
    const list=slide.shapes.load('items/id');
    let old=null;
    if(target) {
      if(slide.id!==target.slideId||shapes.items.length!==1||shapes.items[0].id!==target.id) throw Error(changed);
      old=shapes.items[0].load('left,top,width,height,name'+(has('1.8')?',zOrderPosition':'')+(has('1.10')?',rotation':''));
      old.tags.load('key,value');
    }
    await ctx.sync();
    if (old && getTags(old)?.token!==target.token) throw Error(changed);
    if(guard&&(!old||!guard.valid()||Math.abs(old.width-guard.rect.width)>.6||Math.abs(old.height-guard.rect.height)>.6))throw Error(changed);
    const limit=Math.min(1,(page?.slideWidth||960)*0.95/result.width,(page?.slideHeight||540)*0.95/result.height);
    // A text box reflows to its specified width. Anchor the upper left when
    // updating and never silently reduce type size to fit the entire slide.
    if(mixed && (result.width>(page?.slideWidth||960)+0.1 || result.height>(page?.slideHeight||540)+0.1))
      throw Error('文章がスライドに収まりません。幅やサイズを調整してください。');
    const factor=mixed ? 1 : old ? Math.min(old.width/target.width,old.height/target.height,limit) : limit;
    const width=Math.max(1,result.width*factor),height=Math.max(1,result.height*factor);
    const left=old?old.left+(mixed?0:(old.width-width)/2):page?(page.slideWidth-width)/2:undefined;
    const top=old?old.top+(mixed?0:(old.height-height)/2):page?(page.slideHeight-height)/2:undefined;
    // Clear selection before setSelectedDataAsync so a selected picture/placeholder isn't overwritten.
    slide.setSelectedShapes([]);
    await ctx.sync();
    return {slideId:slide.id,ids:new Set(list.items.map(s=>s.id)),width,height,left,top,
      name:old?.name,rotation:old&&has('1.10')?old.rotation:0,z:old&&has('1.8')?old.zOrderPosition:null};
  });
}
function setImage(data,coercionType,box) {
  const options={coercionType,imageWidth:box.width,imageHeight:box.height};
  if (box.left!==undefined) Object.assign(options,{imageLeft:box.left,imageTop:box.top});
  return new Promise((ok,fail)=>Office.context.document.setSelectedDataAsync(data,options,r=>{
    if(r.status===Office.AsyncResultStatus.Succeeded) ok();
    else fail(Error(r.error?.message||'画像を挿入できません。'));
  }));
}
async function base64png(result) {
  const blob=await png(result);
  return new Promise((ok,fail)=>{
    const reader=new FileReader();
    reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;
    reader.readAsDataURL(blob);
  });
}
export async function insert(state,result,target,asPng=false,guard=null) {
  const raster=asPng||!req('ImageCoercion','1.2');
  const data=raster?await base64png(result):result.svg;
  const box=await prepare(target,result,!!state.box,guard);
  try {
    await setImage(data,raster?Office.CoercionType.Image:Office.CoercionType.XmlSvg,box);
  } catch(e) {
    throw Error(e.message+(raster?'':'「その他の操作」から PNG で挿入できます。'));
  }
  const tags=encodeTags(state,result.width,result.height);
  // Never infer an insert solely from the selected object. Identify one new image on the original slide.
  try {
    return await run(async ctx=>{
      const slide=ctx.presentation.slides.getItem(box.slideId);
      const shapes=slide.shapes.load('items/id,items/type');
      const chosen=ctx.presentation.getSelectedSlides().load('items/id');
      await ctx.sync();
      const added=shapes.items.filter(s=>!box.ids.has(s.id));
      if(chosen.items.length!==1||chosen.items[0].id!==box.slideId||added.length!==1 ||
        !['Image','Graphic','Unsupported'].includes(added[0].type)) throw Error('新しい画像を特定できません。');
      const fresh=added[0];
      const old=target?shapes.items.find(s=>s.id===target.id):null;
      if(target && !old) throw Error(changed);
      for(const [k,v] of Object.entries(tags)) fresh.tags.add(k,v);
      if(raster)fresh.tags.add('SLIDEMATH_RASTER','1');
      fresh.name=box.name?.replace(/^TeXPane · /,'SlideMath · ')||'SlideMath · '+state.tex.replace(/\s+/g,' ').slice(0,48);
      if(has('1.10')) {
        fresh.altTextDescription=state.tex.slice(0,900);
        if(box.rotation) fresh.rotation=box.rotation;
      }
      if(box.left!==undefined){fresh.left=box.left;fresh.top=box.top}
      fresh.width=box.width;fresh.height=box.height;
      await ctx.sync();
      fresh.tags.load('key,value');
      if(old) old.tags.load('key,value');
      if(has('1.8')) fresh.load('zOrderPosition');
      await ctx.sync();
      const saved=getTags(fresh);
      if (!saved || saved.token!==Object.values(tags).join('')) throw Error('編集情報を確認できません。 '+describe(fresh)+(saved?' 数式の内容が一致しません。':''));
      if (old) {
        if(getTags(old)?.token!==target.token) throw Error(changed);
        if(box.z!==null) {
          const n=Math.min(shapes.items.length,Math.max(0,fresh.zOrderPosition-box.z-1));
          for(let i=0;i<n;i++) fresh.setZOrder('SendBackward');
        }
      }
      slide.setSelectedShapes([fresh.id]);
      await ctx.sync();
      if(old) {old.delete();await ctx.sync()}
      return {target:{...saved,id:fresh.id,slideId:box.slideId,raster,shapeWidth:box.width,shapeHeight:box.height},raster};
    });
  } catch(e) {throw Error('画像の挿入後に処理が止まりました。スライドを確認してください。 '+e.message)}
}

// PowerPoint persists this setting in the current presentation. Keep the
// Office registration version stable for files that reference the local catalog.
export async function startupEnabled(){
  return await Office.addin.getStartupBehavior()===Office.StartupBehavior.load;
}
export async function startup(enable){
  await Office.addin.setStartupBehavior(enable?Office.StartupBehavior.load:Office.StartupBehavior.none);
  if(await startupEnabled()!==enable)throw Error('起動設定を保存できません。');
}
export async function enableOnWrite(checkVersion){
  if(openMode()==='manual'||Office.context.document.settings?.get('sm.manualLaunch'))return;
  if(!await startupEnabled()){await checkVersion();await startup(true)}
}
const modeKey='slidemath.openMode';
let mode='select';
export function openMode(){
  try {const stored=localStorage.getItem(modeKey); if(['manual','select','double'].includes(stored)) mode=stored}catch{}
  return mode;
}
export function setOpenMode(value){
  mode=value;
  try {localStorage.setItem(modeKey,value)}catch{}
  window.dispatchEvent(new Event('slidemath-mode'));
}
// Only respond in a presentation which has a new selection. Keep all other
// presentations hidden even when several runtimes share the same listener.
export function listenForFormula(token,onShow,onVisibility){
  if(!Office.addin?.showAsTaskpane)return ()=>{};
  let alive=true,changed=0,clicked=0,shown=false,revision=0;
  let controller;
  window.addEventListener('pagehide',()=>{alive=false;controller?.abort()},{once:true});
  Office.addin.onVisibilityModeChanged(event=>{
    shown=event.visibilityMode===Office.VisibilityMode.taskpane;
    onVisibility(shown);
  }).catch(()=>{});
  async function activate(){
    const choice=openMode();
    if(choice==='manual'||!changed)return;
    if(choice==='double'&&(!clicked||Date.now()-clicked>1600||Math.abs(clicked-changed)>980))return;
    const id=++revision;
    clicked=0;
    try {
      const picked=await selection();
      if(!picked||id!==revision)return;
      const editing=await new Promise(resolve=>Office.context.document.getActiveViewAsync(r=>resolve(r.value==='edit')));
      if(!editing||id!==revision)return;
      // Let PowerPoint finish its picture-format action first. On the Mac this
      // can hide our pane even when it was open at the time of the first click.
      await new Promise(resolve=>setTimeout(resolve,choice==='double'?150:240));
      if(id!==revision||!alive||openMode()!==choice)return;
      const current=await selection();
      if(id!==revision||!current||current.id!==picked.id||current.slideId!==picked.slideId||current.token!==picked.token)return;
      if(!shown || choice==='double')await Office.addin.showAsTaskpane();
      await onShow();
    } catch { /* A closed or switched document must not steal focus. */ }
  }
  async function watch(signal){
    while(alive&&!signal.aborted){
      try {
        const r=await fetch('/activation',{method:'POST',headers:{'X-SlideMath':token},signal});
        if(r.status===403||r.status===404)break;
        if(!r.ok)throw Error();
        const stamp=Number(await r.text());
        if(stamp&&openMode()==='double'){clicked=stamp;activate()}
      }catch{if(alive&&!signal.aborted)await new Promise(resolve=>setTimeout(resolve,3000))}
    }
  }
  function refresh(){
    controller?.abort();clicked=0;revision++;
    if(token && openMode()==='double'){
      controller=new AbortController();
      watch(controller.signal);
    }
  }
  window.addEventListener('slidemath-mode',refresh);
  window.addEventListener('storage',e=>{if(e.key===modeKey)refresh()});
  refresh();
  return ()=>{changed=Date.now();revision++;activate()};
}

export async function officeFile(type) {
  const op=fn=>new Promise((ok,fail)=>fn(r=>r.status===Office.AsyncResultStatus.Succeeded?ok(r.value):fail(Error(r.error?.message||'PowerPoint のファイルを取得できません。'))));
  const file=await op(cb=>Office.context.document.getFileAsync(type,{sliceSize:1024*1024},cb));
  try{
    if(file.size>200*1024*1024)throw Error('200 MB 以下の資料でお試しください。');
    const bytes=new Uint8Array(file.size);
    let offset=0;
    for(let i=0;i<file.sliceCount;i++){
      const slice=await op(cb=>file.getSliceAsync(i,cb));
      if(slice.index!==i)throw Error('PowerPoint から受け取ったデータの順序が正しくありません。');
      const data=new Uint8Array(slice.data);
      bytes.set(data,offset);offset+=data.length;
    }
    if(offset!==file.size)throw Error('PowerPoint からすべてのデータを読み取れませんでした。');
    return bytes;
  }finally{await op(cb=>file.closeAsync(cb))}
}
