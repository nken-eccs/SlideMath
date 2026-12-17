import {monitorReflow,resizeBadge} from './reflow.js';
import {catalog,nativeFonts,faceName,refreshFonts} from './mac-fonts.js';
import {compose} from './compose.js';
import {mathFace,atMath,nextItem,toggleList,cleanBox,ptPerCm,ratio,fontLabels,textFonts} from './text-box.js';
import {mixedEditor} from './mixed-editor.js';
import {Text,AlignLeft,AlignCenter,AlignRight,AlignJustify,List,ListOrdered} from 'lucide';
import {families,ranges,letterTeX,styleRun,expandLetters} from './letters.js';
import {startupCopy,needsMigration} from './startup.js';
import {t,english,labels,choices,choose,watchPreferences,useOffice} from './i18n.js';
import {MathfieldElement} from 'mathlive';
import {FileText,Settings2} from 'lucide';
import {exportDialog} from './pdf-ui.js';
import {createElement,LayoutGrid,History,Plus,Maximize2,Minimize2,Minus,Scan,Sigma,CodeXml,Undo2,Redo2,Copy,RotateCcw,Play,ChevronDown,Bold,SlidersHorizontal,MousePointer2,Download,Ellipsis,CopyPlus,ImageDown,ClipboardCopy,CircleHelp,X,Check,ImagePlus} from 'lucide';
import {initial,swatches,FONTS,templates,palettes,snippet,clamp,clean,unwrap} from './model.js';
import {render,imageURL,png} from './render.js';
import {normalizeLines,blockText,parseBlock,kinds} from './lines.js';
import * as ppt from './office.js';

const $=id=>document.getElementById(id);
const icons={Text,AlignLeft,AlignCenter,AlignRight,AlignJustify,List,ListOrdered,LayoutGrid,History,Plus,Maximize2,Minimize2,Minus,Scan,Sigma,CodeXml,Undo2,Redo2,Copy,RotateCcw,Play,ChevronDown,Bold,SlidersHorizontal,MousePointer2,Download,Ellipsis,CopyPlus,ImageDown,ClipboardCopy,CircleHelp,X,Check,ImagePlus};
icons.FileText=FileText;icons.Settings2=Settings2;
const refreshLabels=labels(document.body);
const ico=name=>createElement(icons[name],{'aria-hidden':'true'});
document.querySelectorAll('[data-icon]').forEach(node=>node.replaceWith(ico(node.dataset.icon)));
const btn=(name,fn)=>{const b=document.createElement('button');b.textContent=t(name);b.onclick=fn;return b};
const on=(id,fn)=>$(id).addEventListener('click',fn);
const press=(el,selected)=>el.setAttribute('aria-pressed',String(!!selected));
const inOffice=!!document.querySelector('[data-office]');
const local=document.querySelector('meta[name=tex-service]')?.content;
const mac=document.querySelector('meta[name=mac-service]')?.content;
const code=$('code'),stage=$('stage'),result=$('result');
MathfieldElement.fontsDirectory=null;
MathfieldElement.soundsDirectory=null;
MathfieldElement.locale=document.documentElement.lang;
const field=new MathfieldElement();
field.mathVirtualKeyboardPolicy='manual';
field.setAttribute('aria-label',t('ビジュアル入力'));
field.placeholder='x^2+y^2';
field.smartFence=true;
$('visualBox').append(field);
let s={...initial},visual=false,ready=false,target=null,dirty=false,busy=false,zoom=1,autoZoom=true;
let current=null,seq=0,pending,toastTimer,lastEdit=0,group='',compiled=null,compilingKey=null,selectionSeq=0;
let previewPending=false,reflowPending=false;
const past=[],future=[];
const mixed=mixedEditor($('rich'),tex=>set({tex},'prose',true));
const inputFocus=()=>visual&&s.box?mixed:visual?field:code;
const drafts=new Map();
function switchKind(wantBox){
  if(!!s.box===wantBox)return;
  drafts.set(!!s.box,{s,visual,dirty,target,past:past.slice(),future:future.slice()});
  const draft=drafts.get(wantBox);
  const sample=english()?'A circle of radius $r$ has area $\\pi r^2$.\nIts circumference is $2\\pi r$.':
    '半径$r$の円の面積は$\\pi r^2$です。\n円周の長さは$2\\pi r$です。';
  const demo=document.body.dataset.example==='text';
  const list=english()?'1. A mass $m$ moving at speed $v$ has kinetic energy $E=\\frac{1}{2}mv^2$.\n2. Doubling $v$ increases the energy to $4E$.':
    '1. 質量$m$の物体が速さ$v$で動いているとき、運動エネルギーは$E=\\frac{1}{2}mv^2$です。\n2. 質量を変えずに速さだけを$2v$にすると、運動エネルギーは$4E$になります。';
  const next=draft?.s??(wantBox?{...initial,size:demo?23:26,tex:demo?list:sample,box:cleanBox(demo?{align:'justify',width:17}:{}),display:false,...(demo?{color:'#3A4EAF'}:{})}:initial);
  const match=draft?.target;
  const same=match&&lastSelection?.id===match.id&&lastSelection.slideId===match.slideId&&lastSelection.token===match.token;
  mode(false,false);
  loadState(next,same?match:null);
  if(draft){past.push(...draft.past);future.push(...draft.future);dirty=draft.dirty}
  mode(draft?.visual??wantBox,false);
  sync();$('control').scrollTop=0;
}
let lastSelection=null;
on('equationMode',()=>switchKind(false));
on('mixedMode',()=>switchKind(true));
function patchBox(patch,key=''){
  if(s.box)set({box:{...s.box,...patch}},key);
}
function scaleFont(id,n){patchBox({scales:{...s.box.scales,[id]:n}},'scale-'+id)}
for(const [id,fn] of Object.entries({
  boxWidth:n=>patchBox({width:n},'boxWidth'),
  leading:n=>patchBox({leading:n},'leading'),
  gap:n=>patchBox({gap:n},'gap'),
  textScale:n=>scaleFont(s.box.face,n),mathScale:n=>scaleFont(mathFace(s),n)
})){
  const input=$(id);
  input.oninput=()=>{if(input.value!=='' && +input.value>=+input.min && +input.value<=+input.max)fn(+input.value)};
  input.onchange=()=>{const n=clamp(+input.value,+input.min,+input.max);input.value=n;fn(n)};
  input.onblur=()=>{if(!input.value)syncBox(true)};
}
for(const b of $('alignment').children)b.onclick=()=>patchBox({align:b.dataset.align});
on('fixedWidth',()=>patchBox({auto:false}));
on('autoWidth',()=>patchBox({auto:true}));
$('widthRange').oninput=e=>patchBox({width:+e.target.value},'boxWidth');
$('gapRange').oninput=e=>patchBox({gap:+e.target.value},'gap');
$('textFont').onchange=e=>{patchBox({face:e.target.value});syncBox(true)};
$('textInk').oninput=e=>patchBox({color:e.target.value.toUpperCase()},'textInk');
$('mathInk').oninput=e=>set({color:e.target.value.toUpperCase()},'picker');
on('useShape',async()=>{
  if(!ready||!target)return;
  const old=target;
  try{
    const current=await ppt.selection();
    if(!s.box||target!==old||current?.id!==old.id||current.slideId!==old.slideId||current.token!==old.token)return;
    patchBox({auto:false,width:clamp(+(current.shapeWidth/ptPerCm).toFixed(3),1,60)});
  }catch(e){toast(e.message)}
});
let fontLocale='';
function syncBox(force=false){
  const b=s.box;
  document.body.classList.toggle('mixed',!!b);
  press($('equationMode'),!b);press($('mixedMode'),b);
  $('mathLabel').textContent=b&&english()?'Math':t(b?'数式':'フォント');
  code.placeholder=t(b?'文章と $数式$ を入力':'TeX を入力（例 E=mc^2）');
  code.setAttribute('aria-label',t(b?'文章と数式の TeX 入力':'TeX 入力'));
  if(!b)return;
  if(fontLocale!==document.documentElement.lang){
    fontLocale=document.documentElement.lang;
    $('textFont').replaceChildren();
    for(const [key,font] of Object.entries(textFonts)){
      const label=english()?font:fontLabels[key]||font;
      $('textFont').add(new Option(label,key));
    }
  }
  $('textFont').value=b.face;
  const macButton=$('macTypeface');
  const system=b.face.startsWith('sys:');
  $('textFont').hidden=nativeFonts||system;
  macButton.hidden=!$('textFont').hidden;
  macButton.firstChild.textContent=system?faceName(b.face,english()):$('textFont').selectedOptions[0]?.textContent||'';
  macButton.title=t('本文フォントを検索')+' · '+macButton.firstChild.textContent;
  $('resizeOptions').hidden=!inOffice;
  $('widthTitle').textContent=t(b.auto?'最大幅':'幅');
  $('widthRange').max=Math.max(34,Math.ceil(b.width));
  $('useShape').hidden=!ready||!target?.state.box;
  press($('fixedWidth'),!b.auto);press($('autoWidth'),b.auto);
  for(const a of $('alignment').children)press(a,a.dataset.align===b.align);
  for(const [id,v] of Object.entries({boxWidth:b.width,leading:b.leading,gap:b.gap,textScale:ratio(b,b.face),mathScale:ratio(b,mathFace(s))})){
    if(force||document.activeElement!==$(id))$(id).value=v;
  }
  $('widthRange').value=b.width;$('gapRange').value=b.gap;
  $('textInk').value=b.color;$('mathInk').value=s.color;
}
function editCode(fn){
  const {tex,pos}=fn(code.value,code.selectionStart,code.selectionEnd);
  code.value=tex;code.focus();code.setSelectionRange(pos,pos);
  paint();set({tex},'',true);
}
for(const [id,type] of [['bullets','bullet'],['numbers','number']]){
  $(id).onmousedown=e=>e.preventDefault();
  on(id,()=>{
    if(visual)mixed.list(type);
    else editCode((v,a,b)=>toggleList(v,a,b,type));
  });
}
on('toggleSymbols',()=>press($('toggleSymbols'),document.body.classList.toggle('showPalette')));
$('toggleSymbols').onmousedown=e=>e.preventDefault();
$('addMath').onmousedown=e=>e.preventDefault();
on('addMath',()=>{
  if(visual){
    if(mixed.active())mixed.exit();else mixed.add();
  }else{
    const a=code.selectionStart,b=code.selectionEnd;
    const part=atMath(code.value,a,b);
    if(part){
      const offset=part.stop+part.close.length;
      code.setSelectionRange(offset,offset);code.focus();return;
    }
    code.setRangeText('$'+code.value.slice(a,b)+'$',a,b,'end');
    code.setSelectionRange(a+1,b+1);code.focus();paint();set({tex:code.value},'',true);
  }
});


const small=matchMedia('(max-width:740px)');
// Preserve existing local history across the 1.0.1 rename.
const historyKey='texpane.recent.v1';
const recents=()=>{try{return JSON.parse(localStorage.getItem(historyKey)||'[]').map(clean)}catch{return []}};
function remember(state=s){
  try {localStorage.setItem(historyKey,JSON.stringify([state,...recents().filter(t=>JSON.stringify(t)!==JSON.stringify(state))].slice(0,20)))}catch{}
}
function toast(text,duration=2900){
  $('toast').textContent=t(text);$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,duration);
}
function paint(){
  const pre=$('paint');pre.replaceChildren();
  $('codeBox').style.height=code.value.includes('\n')?Math.min(196,code.value.split('\n').length*23+28)+'px':'';
  for(const token of code.value.split(/(\\[a-zA-Z]+|\\.|[{}^_&]|[0-9]+)/g)){
    if(!token) continue;
    const span=document.createElement('span');
    span.className=token[0]==='\\'?'cmd':/^\d/.test(token)?'num':/^[{}^_&]$/.test(token)?'sign':'';
    span.textContent=token;pre.append(span);
  }
  pre.append('\n');pre.scrollTop=code.scrollTop;
}
code.addEventListener('scroll',()=>$('paint').scrollTop=code.scrollTop);
function populate(){
  if (code.value!==s.tex)code.value=s.tex;
  paint();
  $('visualBox').hidden=!visual||!!s.box;
  $('prose').hidden=!visual||!s.box;
  $('codeBox').hidden=visual;
  if(visual&&s.box){
    try{mixed.load(s.tex)}
    catch(e){
      visual=false;$('prose').hidden=true;$('codeBox').hidden=false;
      press($('visual'),false);press($('tex'),true);toast(e.message);
    }
    return;
  }
  if (visual) {
    field.defaultMode=s.display?'math':'inline-math';
    field.setValue(expandLetters(normalizeLines(unwrap(s.tex))),{silenceNotifications:true});
    if(field.errors?.length && s.tex.trim()){
      visual=false;$('visualBox').hidden=true;$('codeBox').hidden=false;
      press($('visual'),false);press($('tex'),true);
      toast('この式にはビジュアル入力で扱えないコマンドが含まれています。TeX で編集してください。');
    }
  }
}
function mode(v,focus=true) {
  visual=v;$('visualBox').hidden=!v;$('codeBox').hidden=v;
  press($('visual'),v);press($('tex'),!v);hideList();populate();
  syncBox();if (focus) inputFocus().focus();
  updateLetterLabel();
  group='';
}
on('tex',()=>mode(false));on('visual',()=>mode(true));
function set(patch,key='',fromInput=false) {
  const updated={...s,...patch};
  if(JSON.stringify(s)===JSON.stringify(updated)) return;
  if(!key || group!==key || Date.now()-lastEdit>700) {
    past.push(s);
    if(past.length>90)past.shift();
  }
  group=key;lastEdit=Date.now();future.length=0;
  s=updated;dirty=true;
  if(!fromInput && ('tex' in patch || (visual && 'display' in patch))) populate();
  sync();queue(fromInput?90:0);
}
function restore(from,to){
  if(!from.length)return;
  to.push(s);s=from.pop();group='';dirty=true;hideList();populate();sync();queue();
}
on('undo',()=>restore(past,future));on('redo',()=>restore(future,past));
function loadState(next,selection=null) {
  s=clean(next);target=selection;dirty=false;group='';compiled=null;
  past.length=future.length=0;
  if (selection)mode(false,false);else populate();
  sync();queue();
}
on('new',()=>{
  const old=s;
  lastSelection=null;
  loadState({...s,tex:''});past.push(old);sync();
  inputFocus().focus();
});
code.addEventListener('input',()=>{paint();set({tex:code.value},'input',true);suggest()});
field.addEventListener('input',()=>set({tex:field.value},'visual',true));
const cmds=[...new Set(('frac sqrt sum int infty partial prod begin end left right mathrm mathbf mathbb mathcal mathscr mathfrak mathsf mathtt mathit text operatorname boldsymbol overline times cdot pm approx neq leq geq to nabla lim sin cos tan log exp vec hat bar binom displaystyle textstyle quad qquad dots langle rangle color textcolor boxed dagger hbar ldots '+Object.values(palettes).flat().map(([n,t])=>t.match(/^\\([a-zA-Z]+)/)?.[1]||'').join(' ')).split(' '))].filter(Boolean);
let matches=[],active=0,start=0;
function hideList(){matches=[];$('complete').hidden=true}
function suggest(){
  hideList();if(code.selectionStart!==code.selectionEnd)return;
  const match=code.value.slice(0,code.selectionStart).match(/\\([a-zA-Z]{1,})$/);
  if(!match)return;
  start=match.index;active=0;
  matches=cmds.filter(t=>t.startsWith(match[1])&&t!==match[1]).slice(0,5);
  if(!matches.length)return;
  const list=$('complete');list.replaceChildren();
  matches.forEach((t,i)=>{
    const b=btn('\\'+t,()=>complete(i));
    b.onmousedown=e=>e.preventDefault();
    if(!i)b.className='active';
    list.append(b);
  });
  list.hidden=false;
}
function complete(i) {
  const name=matches[i],end=code.selectionStart;
  const tex=Object.hasOwn(families,name)?letterTeX(name):({frac:'\\frac{a}{b}',sqrt:'\\sqrt{x}',sum:'\\sum_{i=1}^{n}',int:'\\int_{a}^{b}'})[name]||'\\'+name+' ';
  code.setSelectionRange(start,end);insertText(tex,true);
}
code.onblur=hideList;
code.onclick=hideList;
code.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(s.box&&e.key==='Enter'&&!matches.length&&!e.ctrlKey&&!e.metaKey&&!atMath(code.value,code.selectionStart)){
    e.preventDefault();editCode(nextItem);return;
  }
  if(!s.box&&e.key==='Enter' && e.shiftKey && !e.ctrlKey && !e.metaKey){
    e.preventDefault();hideList();
    const aligned=/^(?:.*?&)|\\begin\{align/m.test(code.value)&&!code.value.includes('matrix}');
    code.setRangeText(' '+String.fromCharCode(92,92)+'\n'+(aligned?'& ':''),code.selectionStart,code.selectionEnd,'end');
    paint();set({tex:code.value},'',true);return;
  }
  if(matches.length && !e.metaKey && !e.ctrlKey){
    if(['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();active=(active+(e.key==='ArrowUp'?-1:1)+matches.length)%matches.length;
      [...$('complete').children].forEach((c,i)=>c.classList.toggle('active',active===i));return;
    }
    if(['Enter','Tab'].includes(e.key)){e.preventDefault();complete(active);return}
    if(['Escape','ArrowLeft','ArrowRight'].includes(e.key))hideList();
  }
  if(e.key==='Tab' && !e.shiftKey){
    const command=code.value.slice(0,code.selectionStart).match(/\\([a-zA-Z]+)$/);
    if(command&&Object.hasOwn(families,command[1])&&code.selectionStart===code.selectionEnd&&code.value[code.selectionEnd]!=='{'){
      e.preventDefault();code.setSelectionRange(command.index,code.selectionEnd);
      insertText(letterTeX(command[1]),true);return;
    }
    const found=/\{([abnikx])\}/g;found.lastIndex=code.selectionEnd;
    const m=found.exec(code.value);
    if(m){e.preventDefault();code.setSelectionRange(m.index+1,m.index+2)}
  }
});
function insertText(tex,completion=false,literal=false) {
  hideList();
  if(s.box&&visual){
    mixed.insert(tex,literal?null:snippet(tex),literal);
    return;
  }
  if(visual&&field.selectionIsCollapsed&&/^\\math(?:bb|cal|frak|scr|sf|tt)\{[a-zA-Z0-9]\}$/.test(tex))literal=true;
  const slot=literal?null:snippet(tex);
  if(visual) {
    field.focus();
    if(slot) {
      const [a,b]=slot;
      tex=tex.slice(0,a)+(a===0?'#@':'#0')+tex.slice(b);
    }
    field.insert(tex,{format:'latex',selectionMode:literal?'after':'placeholder',focus:true});
    set({tex:field.value},'visual',true);
  } else {
    const start=code.selectionStart,end=code.selectionEnd;
    const selection=completion?'':code.value.slice(start,end);
    if(slot && selection) tex=tex.slice(0,slot[0])+(slot[0]===0?'{'+selection+'}':selection)+tex.slice(slot[1]);
    const wrap=s.box&&!atMath(code.value,start,end);
    code.setRangeText(wrap?'$'+tex+'$':tex,start,end,'end');code.focus();
    const pos=wrap?start+1:start;
    if(slot && !selection)code.setSelectionRange(pos+slot[0],pos+slot[1]);
    else if(wrap)code.setSelectionRange(pos+tex.length,pos+tex.length);
    paint();set({tex:code.value},'',true);
  }
  updateLetterLabel();
}
async function thumbnail(img,tex,font='newcm',size=18) {
  try {
    const r=await render({...initial,engine:'mathjax',font,tex,size,color:'#26334C'});
    img.src=imageURL(r);
  } catch {img.alt=tex}
}
let family='mathbb',letterGroup='upper';
function selectedSource(){
  if(visual&&s.box)return mixed.selection();
  return visual?(field.selectionIsCollapsed?'':field.getValue(field.selection,'latex')):code.value.slice(code.selectionStart,code.selectionEnd);
}
function updateLetterLabel(){
  const apply=$('applyLetters');
  if(!apply)return;
  const selected=!!selectedSource();
  apply.disabled=visual&&!selected;
  apply.querySelector('span').textContent=t(visual||selected?'選択範囲に適用':'見本を挿入');
}
document.addEventListener('selectionchange',updateLetterLabel);
field.addEventListener('selection-change',updateLetterLabel);
function applyLetters(){
  const selection=selectedSource();
  if(!selection){insertText(letterTeX(family));return}
  if(family==='mathcal'&&/^[a-zA-Z0-9]+$/.test(selection)&&/[a-z]/.test(selection)){
    toast('カリグラフィーは大文字のみです。小文字には「スクリプト」をお使いください。');return;
  }
  if(!families[family].groups.includes('digits')&&/^\d+$/.test(selection)){
    toast('この書体には数字がありません。');return;
  }
  // A previously selected placeholder already occupies the whole argument.
  if(!visual&&/^[a-zA-Z0-9]+$/.test(selection)&&code.value[code.selectionEnd]==='}'){
    const match=code.value.slice(0,code.selectionStart).match(/\\(mathbb|mathcal|mathscr|mathfrak|mathsf|mathtt)\{$/);
    if(match)code.setSelectionRange(match.index,code.selectionEnd+1);
  }
  insertText(styleRun(family,selection),false,true);
}
const letterImages=new Map();
function letterIcon(command,char){
  const img=new Image();
  img.alt='';
  const tex=letterTeX(command,char);
  const engine=s.engine==='katex'?'katex':'mathjax',font=engine==='katex'?'newcm':s.font;
  const key=engine+font+tex;
  if(!letterImages.has(key)){
    letterImages.set(key,render({...initial,engine,font,tex,color:'#25304A',size:17}).then(imageURL));
  }
  letterImages.get(key).then(url=>img.src=url).catch(()=>{img.alt=char;letterImages.delete(key)});
  return img;
}
function drawLetters(){
  const root=$('symbols');
  root.replaceChildren();
  const currentFamily=families[family];
  if(!currentFamily.groups.includes(letterGroup))letterGroup='upper';
  const panel=document.createElement('div');panel.className='letters';
  const tools=document.createElement('div');tools.className='letterTools';
  const popup=document.createElement('div');popup.className='popupWrap';
  const menu=document.createElement('div');menu.id='letterMenu';menu.className='menu';menu.hidden=true;
  const select=btn(currentFamily.name,()=>{
    toggleMenu('letterMenu');
    select.setAttribute('aria-expanded',String(!menu.hidden));
    if(!menu.hidden&&!menu.childElementCount)for(const [key,info] of Object.entries(families)){
      const choice=btn(info.name,e=>{family=key;drawLetters();if(!e.detail)$('letterFamily').focus({preventScroll:true})});
      choice.dataset.family=key;press(choice,key===family);
      const code=document.createElement('code');code.textContent='\\'+key;
      choice.prepend(letterIcon(key,info.example));choice.append(code);
      menu.append(choice);
    }
  });
  select.id='letterFamily';select.className='border';
  select.setAttribute('aria-expanded','false');
  select.setAttribute('aria-haspopup','true');
  select.prepend(letterIcon(family,currentFamily.example));select.append(ico('ChevronDown'));
  popup.append(select,menu);
  const choices=document.createElement('div');choices.className='seg';choices.id='letterRange';
  for(const [id,name,title] of [['upper','A–Z','大文字'],['lower','a–z','小文字'],['digits','0–9','数字']]){
    const b=btn(name,e=>{letterGroup=id;drawLetters();if(!e.detail)$('letterRange').querySelector('[aria-pressed=true]').focus({preventScroll:true})});
    press(b,id===letterGroup);
    b.disabled=!currentFamily.groups.includes(id);
    b.title=t(title);b.setAttribute('aria-label',b.title);
    choices.append(b);
  }
  tools.append(popup,choices);
  const glyphs=document.createElement('div');
  glyphs.className='letterGrid'+(letterGroup==='digits'?' digits':'');
  for(const c of ranges[letterGroup]){
    const tex=letterTeX(family,c);
    const b=btn('',()=>insertText(tex,false,true));
    b.title=tex;b.setAttribute('aria-label',t(currentFamily.name)+' '+c);
    b.dataset.letter=c;b.append(letterIcon(family,c));glyphs.append(b);
  }
  const apply=btn('',applyLetters);apply.id='applyLetters';
  const command=document.createElement('code');command.textContent=letterTeX(family,'…');
  apply.append(command,document.createElement('span'),ico('Plus'));
  panel.append(tools,glyphs,apply);
  panel.onmousedown=event=>{if(event.target.closest('button'))event.preventDefault()};
  root.append(panel);
  updateLetterLabel();
}

let activeTab='基本';
function palette(name){
  activeTab=name;
  $('symbols').replaceChildren();
  for (const b of $('tabs').children)press(b,b.dataset.tab===name);
  if(name==='特殊文字')return drawLetters();
  if(name==='構造'||name==='複数行') {
    for(const [kind,desc] of Object.entries(kinds)) {
      const b=btn(desc.title,()=>rowsDialog(kind));b.className='blockButton';
      b.title=t(desc.title)+'  '+kind;
      const img=new Image();img.alt='';b.prepend(img);$('symbols').append(b);
      const preview={cases:'\\begin{cases} x & a \\\\ y & b \\end{cases}',aligned:'\\begin{aligned}x&=a\\\\&=b\\end{aligned}',gathered:'\\begin{gathered}a+b\\\\x\\end{gathered}'}[kind];
      thumbnail(img,preview);
    }
    if(name==='複数行') {
      const note=document.createElement('div');note.className='multinote';note.textContent=english()?'Align with &. Break lines with '+String.fromCharCode(92,92)+' or Shift + Enter.':'& で位置を揃え、'+String.fromCharCode(92,92)+' または Shift + Enter で改行';$('symbols').append(note);return;
    }
  }
  for (const [title,tex] of palettes[name]) {
    const b=btn('',()=>insertText(tex));
    b.title=t(title)+'  '+tex;b.setAttribute('aria-label',t(title));
    b.onmousedown=e=>e.preventDefault();
    const img=new Image();img.alt='';b.append(img);$('symbols').append(b);
    thumbnail(img,tex,'newcm',name==='基本'||name==='構造'?16:14);
  }
}
['基本','ギリシャ文字','特殊文字','演算子','構造','複数行'].forEach(name=>{
  const tab=btn(name,()=>palette(name));tab.dataset.tab=name;tab.onmousedown=e=>e.preventDefault();$('tabs').append(tab);
});
palette('基本');
for (const color of swatches) {
  const b=btn('',()=>set({color}));b.title=color;b.setAttribute('aria-label',color);
  b.style.setProperty('--ink',color);$('colors').append(b);
}
$('colors').insertAdjacentHTML('beforeend','<label id="custom" title="カスタムカラー"><input id="picker" type="color" aria-label="カスタムカラー"></label>');
const refreshCustom=labels($('colors'));
$('picker').oninput=e=>set({color:e.target.value.toUpperCase()},'picker');
$('hex').onchange=e=>{
  const c=e.target.value.replace(/^#/,'');
  if (/^[a-f\d]{6}$/i.test(c))set({color:'#'+c.toUpperCase()});
  else {e.target.value=s.color;toast('6桁のカラーコードを入力してください。')}
};
for(const name of ['weight','padding']) $(name).oninput=()=>set({[name]:+$(name).value},name);
$('size').oninput=()=>{const n=+$('size').value;if(n>=6 && n<=200)set({size:n},'size')};
$('size').onchange=()=>{const size=clamp(+$('size').value||s.size,6,200);set({size});$('size').value=size};
on('decrease',()=>set({size:Math.max(6,s.size-1)},'size'));on('increase',()=>set({size:Math.min(200,s.size+1)},'size'));
on('bold',()=>set({bold:!s.bold}));on('upright',()=>set({upright:!s.upright}));
on('display',()=>set({display:true}));on('inline',()=>set({display:false}));
on('reset',()=>set({...initial,tex:s.tex,engine:s.engine,...(s.box?{box:cleanBox(),display:false,size:26}:{})}));
for (const button of $('engines').children) button.onclick=()=>set({engine:button.dataset.engine});
function closeMenus(){
  $('fontMenu').hidden=$('actions').hidden=true;
  if($('letterMenu')){$('letterMenu').hidden=true;$('letterFamily').setAttribute('aria-expanded','false')}
}
function toggleMenu(id){const closed=$(id).hidden;closeMenus();$(id).hidden=!closed}
on('more',()=>toggleMenu('actions'));
on('font',()=>{
  toggleMenu('fontMenu');
  const menu=$('fontMenu');menu.replaceChildren();
  if(menu.hidden)return;
  for(const [key,label] of Object.entries({katex:'KaTeX Main',...FONTS})) {
    const b=btn(label,()=>{
      const engine=key==='katex'?'katex':s.engine==='local'?'local':'mathjax';
      set({engine,font:key==='katex'?s.font:key});closeMenus();
      if(engine==='mathjax' && b.dataset.switch)toast('選んだフォントに合わせて MathJax に切り替えました。');
    });
    if(s.engine==='katex') b.dataset.switch='true';
    press(b,(s.engine==='katex'?'katex':s.font)===key);
    const img=new Image();img.alt='';b.append(img);menu.append(b);
    if(key==='katex')render({...initial,tex:'Aa+x'}).then(r=>img.src=imageURL(r)).catch(()=>{});
    else thumbnail(img,'Aa+x',key);
  }
});
document.addEventListener('click',e=>{if(!e.target.closest('.popupWrap')||e.target.closest('#actions button'))closeMenus()});
$('fine').ontoggle=()=>{if($('fine').open)$('fine').scrollIntoView({block:'nearest'})};
let paletteFont='';
function sync(){
  syncBox();
  if(paletteFont!==s.engine+s.font){
    paletteFont=s.engine+s.font;
    if(activeTab==='特殊文字')drawLetters();
  }
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  press($('bold'),s.bold);press($('upright'),s.upright);press($('display'),s.display);press($('inline'),!s.display);
  for(const b of $('engines').children)press(b,b.dataset.engine===s.engine);
  $('font').firstChild.textContent=s.engine==='katex'?'KaTeX Main':FONTS[s.font];
  for (const b of $('colors').querySelectorAll('button'))press(b,b.title===s.color);
  $('picker').value=$('hex').value=s.color;
  $('custom').classList.toggle('selected',!swatches.includes(s.color));
  $('custom').style.setProperty('--ink',swatches.includes(s.color)?'white':s.color);
  if(document.activeElement!==$('size'))$('size').value=s.size;
  for(const name of ['weight','padding']){
    $(name).value=s[name];$(name).nextElementSibling.value=(s[name]/(name==='padding'?100:1000))+' em';
  }
  $('localInfo').hidden=s.engine!=='local';
  $('compile').hidden=!local;$('compile').disabled=!!compilingKey||!s.tex.trim();
  $('localInfo').firstChild.textContent=t(local?(compilingKey?'XeLaTeX で組版中…':'この Mac の TeX Live を使用'):'XeLaTeX を使うには、Mac で SlideMath Editor を開いてください。');
  syncFooter();
}
// A new preview can start while PowerPoint is still replacing a resized box.
function syncProgress(){
  const active=previewPending||reflowPending||(s.engine==='local'&&compilingKey===compileKey(s));
  const indicator=$('renderProgress'),hidden=!active;
  if(indicator.hidden===hidden)return;
  indicator.hidden=hidden;
  $('viewport').setAttribute('aria-busy',String(active));
}
function syncFooter(){
  syncProgress();
  const enabled=!!current&&!busy;
  $('primary').disabled=!enabled||(inOffice&&!ready);
  $('primary').firstChild.replaceWith(ico(inOffice?(target?'Check':'Plus'):'Download'));
  $('primary').querySelector('span').textContent=t(inOffice?(target?(s.box?'ボックスを更新':'数式を更新'):'スライドに挿入'):'SVG を保存');
  $('asNew').hidden=!ready||!target;
  $('read').hidden=!ready;
  $('useShape').hidden=!ready||!target?.state.box||!s.box;
  $('read').disabled=busy;
  $('asPng').hidden=!ready;
  $('pdf').hidden=!ready;
  $('pdf').disabled=busy;
  $('activation').hidden=!ready||!window.Office?.addin?.showAsTaskpane;
  for (const id of ['svg','png','copyPng','asNew','asPng'])$(id).disabled=!enabled;
  $('copyText').disabled=!s.tex;
}
// Display the same SVG used for insertion. A neutral backing under pale
// ink is part of the UI only, including for colors specified inside TeX.
const colorProbe=document.createElement('canvas').getContext('2d');
function previewImage(img,r,tex){
  const paints=new Set();
  for(const [,paint] of r.svg.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)){
    if(paint!=='none')paints.add(paint);
  }
  const pale=[...paints].some(paint=>{
    colorProbe.fillStyle='#000000';
    colorProbe.fillStyle=paint;
    const rgb=colorProbe.fillStyle.match(/^#([0-9a-f]{6})$/i);
    if(!rgb)return false;
    const [red,green,blue]=rgb[1].match(/../g).map(c=>parseInt(c,16));
    return .2126*red+.7152*green+.0722*blue>175;
  });
  img.classList.toggle('paleInk',pale);
  img.src=imageURL(r);img.alt=tex;
}
function resize(){
  if(!current)return;
  const area=$('viewport');
  const margin=result.classList.contains('paleInk')?14:6;
  const ratio=Math.min((area.clientWidth-margin)/(current.width*4/3),(area.clientHeight-margin)/(current.height*4/3));
  if (autoZoom) zoom=Math.min(small.matches&&!stage.classList.contains('full')?1:1.6,ratio);
  zoom=Math.max(0.005,zoom);
  result.style.width=current.width*4/3*zoom+'px';
  result.style.height=current.height*4/3*zoom+'px';
  $('scale').textContent=Math.round(zoom*100)+'%';
  area.scrollTop=(area.scrollHeight-area.clientHeight)/2;area.scrollLeft=(area.scrollWidth-area.clientWidth)/2;
}
new ResizeObserver(resize).observe($('viewport'));
result.addEventListener('load',resize);
function zoomAt(value){autoZoom=false;zoom=clamp(value,0.05,10);resize()}
on('plusZoom',()=>zoomAt(zoom*1.25));on('minusZoom',()=>zoomAt(zoom*.8));
on('scale',()=>zoomAt(1));on('fit',()=>{autoZoom=true;resize()});
on('expand',()=>{
  stage.classList.toggle('full');$('expand').replaceChildren(ico(stage.classList.contains('full')?'Minimize2':'Maximize2'));
  autoZoom=true;resize();
});
function hint(text){
  current=null;result.hidden=true;$('hint').hidden=false;$('hint').textContent=t(text);
  $('dimensions').textContent='';$('zoom').hidden=true;syncFooter();
}
function issue(err){
  const raw=t(err.message||String(err)).replace(/^KaTeX parse error: /,'');
  const invalid=raw.match(/Undefined control sequence:?\s*(\\\w+)/);
  const message=invalid&&english()?'Unsupported command '+invalid[1]+(s.engine==='katex'?'. Try MathJax.':''):invalid?'未対応のコマンド '+invalid[1]+(s.engine==='katex'?'　MathJax も試せます。':''):raw.includes('Expected')||/brace|Missing close/i.test(raw)?'括弧や引数の数を確認してください。':raw;
  $('problem').textContent=t(message).slice(0,180);$('problem').hidden=false;
  hint('入力を確認してください');
}
const compileKey=v=>JSON.stringify([v.tex,v.font,v.bold,v.upright,v.display]);
function queue(delay=0){
  const id=++seq;clearTimeout(pending);current=null;previewPending=false;$('problem').hidden=true;
  if (!s.tex.trim())return hint(s.box?'文章または数式を入力してください':'数式を入力してください');
  if (s.engine==='local' && compiled?.key!==compileKey(s))return hint(compilingKey===compileKey(s)?'組版しています…':local?'「組版する」でプレビュー':'Mac 版で利用できます');
  previewPending=!delay;syncFooter();
  pending=setTimeout(async()=>{
    if(delay){previewPending=true;syncProgress()}
    try {
      const r=s.box?await compose(s):await render(s,compiled?.svg);
      if(id!==seq)return;
      current=r;
      previewImage(result,r,s.tex);
      result.hidden=$('zoom').hidden=false;$('hint').hidden=true;
      $('dimensions').textContent=r.lines?(r.width/ptPerCm).toFixed(1)+' × '+(r.height/ptPerCm).toFixed(1)+' cm · '+r.lines+(english()?(r.lines===1?' line':' lines'):' 行'):Math.round(r.width)+' × '+Math.round(r.height)+' pt';
      if(r.fontDependent&&!s.box){$('problem').textContent=t('別の端末では一部の文字の見た目が変わることがあります。');$('problem').hidden=false}
      resize();syncFooter();
    }catch(err){if(id===seq) issue(err)}
    finally{if(id===seq){previewPending=false;syncProgress()}}
  },delay);
}
on('compile',async()=>{
  if(!local||compilingKey)return;
  const key=compileKey(s);
  compilingKey=key;sync();queue();
  try{
    const res=await fetch('/typeset',{method:'POST',headers:{'Content-Type':'application/json','X-SlideMath':local},body:JSON.stringify({...s,tex:expandLetters(normalizeLines(unwrap(s.tex)))})});
    if(!res.ok)throw Error((await res.text())||'ローカル組版に失敗しました。');
    const svg=await res.text();
    if(key===compileKey(s)&&s.engine==='local'){compiled={key,svg};queue()}
  }catch(e){if(key===compileKey(s)&&s.engine==='local')issue(e)}
  finally{compilingKey=null;sync();if(!current && key!==compileKey(s) && s.engine==='local')queue()}
});
const panel=$('panel'),content=$('panelContent');
function dialog(title){
  panel.querySelector('h2').textContent=t(title);content.replaceChildren();
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
}
function textFontDialog(){
  dialog('本文のフォント');
  const input=document.createElement('input');input.type='search';input.className='border';
  input.placeholder=t('書体名で検索');input.setAttribute('aria-label',input.placeholder);
  const list=document.createElement('div');list.className='fontList';
  content.append(input,list);
  const normalize=x=>x.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'');
  function draw(){
    const q=normalize(input.value),fragment=document.createDocumentFragment();
    const section=name=>{const h=document.createElement('h3');h.textContent=t(name);fragment.append(h)};
    const option=(id,title,sub,sample)=>{
      const b=btn('',()=>{panel.close();patchBox({face:id});syncBox(true)});
      b.dataset.face=id;press(b,s.box?.face===id);
      const line=document.createElement('span'),caption=document.createElement('small');
      line.textContent=title;caption.textContent=sub;
      const preview=document.createElement('b');preview.textContent='Aa';preview.style.fontFamily='"'+sample+'"';
      line.append(caption);b.append(line,preview);fragment.append(b);
    };
    if(!q){
      section('標準フォント');
      for(const [id,font] of Object.entries(textFonts))option(id,english()?font:fontLabels[id]||font,'',font);
    }
    const results=[...catalog.values()].filter(f=>!q||normalize([f.family,f.style,f.local,f.localStyle,f.ps].join(' ')).includes(q));
    if(results.length){
      section(t('この Mac のフォント')+' · '+results.length);
      for(const f of results)option(f.id,faceName(f.id,english()),f.ps,f.family);
    }
    if(!fragment.childNodes.length)section('該当する書体はありません');
    list.replaceChildren(fragment);list.scrollTop=0;
  }
  input.oninput=draw;
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&input.value)list.querySelector('button')?.click()};
  draw();input.focus();
  if(nativeFonts)refreshFonts().then(()=>{if(panel.open&&input.isConnected)draw();syncBox()}).catch(()=>toast('フォント一覧を取得できませんでした。'));
}
on('macTypeface',textFontDialog);
if(nativeFonts)refreshFonts().then(()=>syncBox()).catch(()=>{});
function library(recent) {
  dialog(recent?'最近使った数式':'テンプレート');
  const items=recent?recents().map(t=>[t.tex,t]):templates.map(([name,tex])=>[name,{tex}]);
  if (!items.length) {content.textContent=t('この端末で挿入または保存した数式を、新しい順に20件まで表示します。');return}
  const input=document.createElement('input');input.type='search';input.className='border';
  input.placeholder=t('名前や TeX コマンドで検索');input.setAttribute('aria-label',t('数式を検索'));
  const gallery=document.createElement('div');gallery.className='gallery';
  content.append(input,gallery);
  for (const [name,patch] of items){
    const b=btn('',()=>{
      panel.close();
      if(recent){
        mode(false,false);
        if(!!patch.box!==!!s.box)switchKind(!!patch.box);
      }
      if(!recent&&s.box){insertText(patch.tex,false,true);return}
      set(patch);if(visual&&field.errors?.length)mode(false,false);
    });
    const label=document.createElement('span');label.textContent=recent?name:t(name);
    const img=new Image();img.alt='';b.append(label,img);b.title=patch.tex;
    gallery.append(b);
    if(patch.box)compose(patch).then(r=>img.src=imageURL(r)).catch(()=>{});
    else thumbnail(img,patch.tex,patch.font,20);
  }
  input.oninput=()=>[...gallery.children].forEach((b,i)=>b.hidden=!(items[i][0]+b.textContent+b.title).toLowerCase().includes(input.value.trim().toLowerCase()));
  if(recent){
    const clear=btn('履歴を消去',()=>{try{localStorage.removeItem(historyKey)}catch{}panel.close()});
    clear.style.marginTop='12px';content.append(clear);
  }
  input.focus();
}
on('library',()=>library(false));on('history',()=>library(true));
on('close',()=>panel.close());
function preferences(focusKey){
  dialog('表示と言語');
  for(const [key,title,options] of [
    ['theme','外観',{auto:'自動',light:'ライト',dark:'ダーク'}],
    ['language','言語',{auto:'自動',ja:'日本語',en:'English'}]
  ]){
    const label=document.createElement('h3');label.textContent=t(title);
    const group=document.createElement('div');group.className='seg pref';group.id=key;
    group.setAttribute('role','group');group.setAttribute('aria-label',t(title));
    for(const [value,name] of Object.entries(options)){
      const button=btn(name,()=>{
        choose(key,value);
        preferences(key);
      });
      button.dataset.value=value;
      press(button,choices[key]===value);group.append(button);
    }
    content.append(label,group);
  }
  const note=document.createElement('p');
  note.className='pdfNote';note.textContent=t(inOffice?'「自動」を選ぶと、PowerPoint の設定に合わせます。':'「自動」を選ぶと、ブラウザの設定に合わせます。');
  content.append(note);
  if(focusKey)$(focusKey).querySelector('[aria-pressed=true]').focus({preventScroll:true});
}
on('preferences',()=>preferences());
let previousLanguage=document.documentElement.lang;
watchPreferences(()=>{
  if(previousLanguage!==document.documentElement.lang){
    MathfieldElement.locale=previousLanguage=document.documentElement.lang;
    field.setAttribute('aria-label',t('ビジュアル入力'));
    refreshLabels();refreshCustom();
    for(const tab of $('tabs').children)tab.textContent=t(tab.dataset.tab);
    palette(activeTab);
    sync();queue();
  }
});
panel.onclick=e=>{if(e.target===panel&&!$("close").disabled)panel.close()};
on('help',()=>{
  dialog('使い方');
  if(english()){
    content.innerHTML=`<b>Editing</b><p>Use Visual to edit fractions and scripts directly. In TeX, use ↑ and ↓ to choose a command and Tab to complete it. Select text before applying a fraction or root.</p>
    <b>Text + math</b><p>In Visual, use + Equation to insert math and Return to continue typing. In TeX, write text with $x^2$ or \\(x^2\\). Enter starts a line. Use the list buttons or start a line with - or 1. followed by a space. Enter on an empty item ends the list. Justify optimizes line breaks within each paragraph and leaves the last line ragged. Fixed keeps the exact width. Auto shrinks to the longest line up to the specified maximum. PowerPoint inserts a single picture. Reopen it in SlideMath to edit. On Mac, click the text font to search installed typefaces. With the pane open, drag a side handle to reflow. Drag a corner proportionally to scale the picture. Pending edits pause reflow. To apply a width manually, choose Use selection and Update box.</p>
    <b>Letters</b><p>Choose Letters, then pick a style and a character. To restyle existing letters, select them and choose Apply to selection. In TeX you can type \\mathbb{R}, \\mathcal{L}, \\mathscr{F} or \\mathfrak{g}.</p>
    <b>Lines</b><p>Choose Cases, Aligned or Centered. Add two columns for another alignment point. In TeX, align with &amp; and start a row with Shift + Enter.</p>
    <b>Style</b><p>Display gives operators more room. Inline keeps equations compact. Choosing a different font switches KaTeX to MathJax. On Mac, XeLaTeX runs only when you press Render. Only render source you trust.</p>
    <b>Editing in PowerPoint</b><p>Select a SlideMath equation to load it. If you have pending changes, use the lower-left arrow to load the selection. Updates replace the original shape, so you may need to restore animations.</p>
    <b>Opening the pane</b><p>Insert or update an equation and save the presentation to enable automatic startup. For existing files, choose … → Opening the pane, enable startup, then save.</p>
    <b>PDF</b><p>On Mac, use … → Export PDF to add searchable math text or copyable TeX to the entire presentation.</p>
    <b>Appearance and history</b><p>Choose … → Appearance &amp; language to override your defaults. The preview shows the actual equation colors. The gray backing behind pale ink is only for preview. SVG and PNG files have transparent backgrounds and omit editing data. This device stores your last 20 equations.</p>`;
    return;
  }
  content.innerHTML=`<b>数式の入力</b><p>「ビジュアル」では分数や添字をクリックして直接編集。「TeX」では ↑ ↓ でコマンドの候補を選択し、Tab で確定。</p>
  <b>文章＋数式</b><p>「ビジュアル」では「＋ 数式」で式を挿入し、Return で本文に戻ります。「TeX」では数式を $…$ または \\(…\\) で囲み、Enter で改行。箇条書きや番号付きリストはボタン、または行頭に「- 」「1. 」を入力。空の項目で Enter を押すとリストを終了します。「両端揃え」では段落ごとに改行位置を調整し、最終行は左揃えになります。幅を「自動」にすると、指定した最大幅まで内容に合わせて伸び縮みします。スライドには1枚の画像として挿入されます。再編集は SlideMath から。Mac 版では本文の書体名をクリックしてフォントを検索できます。パネルを開いたままボックスの左右の辺をドラッグすると、自動で折り返します。縦横比を保って角をドラッグすると、全体を拡大・縮小できます。未反映の編集がある間は自動組版が止まります。手動で反映するには「選択幅を使う」→「ボックスを更新」。</p>
  <b>特殊文字</b><p>「特殊文字」で書体を選択し、一覧から文字をクリック。入力済みの文字を変えるには、対象の文字を選択して「選択範囲に適用」をクリック。TeX で黒板文字の ℝ を入力するには \\mathbb{R} を使います。</p>
  <b>場合分けと複数行の式</b><p>「複数行」から「場合分け」「位置揃え」「中央揃え」のいずれかを選択。等号を2か所で揃えるには「位置揃え」で「2列を追加」をクリック。TeX では &amp; で列を区切り、Shift + Return で改行。</p>
  <b>組版とフォント</b><p>大きく見せたい式には「ディスプレイ」、文中に収めたい式には「インライン」を選択。KaTeX で別のフォントを選ぶと MathJax に切り替わります。XeLaTeX では式の出所を確認してから「組版する」をクリックしてください。</p>
  <b>数式の再編集</b><p>スライド上の数式をクリックし、編集後に「数式を更新」をクリック。編集中に別の式に切り替えるには左下の矢印をクリック。更新すると図形が入れ替わるため、アニメーションの再設定が必要な場合があります。</p>
  <b>パネルの開き方</b><p>数式を挿入・更新して保存すると、次に資料を開いたときも数式をクリックして編集できます。以前の資料では「… → パネルの開き方」で自動起動をオンにして保存。</p>
  <b>検索できる PDF</b><p>Mac で「… → PDF を書き出す」を選択。記号を検索するには「数式テキスト」、式を原稿に貼り付けるには「TeX ソース」を選択。</p>
  <b>表示と保存</b><p>外観と言語は「… → 表示と言語」で変更できます。プレビューの背景は保存されません。SVG や PNG を手動で貼り付けた場合、元の式は再編集できません。履歴には最近使った数式が20件まで残ります。</p>`;
});
async function copyText(){
  try{await navigator.clipboard.writeText(s.tex)}
  catch{
    const input=document.createElement('textarea');input.value=s.tex;document.body.append(input);input.select();
    const success=document.execCommand('copy');input.remove();
    if(!success){mode(false);code.select();toast('選択した TeX をコピーしてください。');return}
  }
  toast('TeX をコピーしました');
}
on('copyText',copyText);
async function save(format) {
  if(!current)return;
  try {
    if(format==='copy') {
      await navigator.clipboard.write([new ClipboardItem({'image/png':png(current)})]);
      toast('PNG をコピーしました');
    }else{
      const blob=format==='png'?await png(current):new Blob([current.svg],{type:'image/svg+xml'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='SlideMath.'+format;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    remember();
  }catch{toast('書き出せませんでした。ブラウザでの保存もお試しください。')}
}
on('svg',()=>save('svg'));on('png',()=>save('png'));on('copyPng',()=>save('copy'));
function officeHelp(text=''){$('officeHelp').textContent=t(text);$('officeHelp').hidden=!text}
async function read(force=false) {
  if(!ready||busy)return;
  const id=++selectionSeq;
  try{
    const selected=await ppt.selection();
    if(id!==selectionSeq||busy)return;
    lastSelection=selected;
    if(!selected){
      target=null;syncFooter();officeHelp();
      if(force)toast('SlideMath Editor で挿入した数式を1つ選んでください。');
      return;
    }
    if (!force&&target?.id===selected.id&&target.slideId===selected.slideId&&target.token===selected.token) return;
    if(!force&&dirty){
      target=null;syncFooter();officeHelp('編集中の数式が残っています。選んだ式に切り替えるには、左下の矢印をクリックしてください。');return;
    }
    const prev=s;
    loadState(selected.state,selected);
    if (force){past.push(prev);sync()}
    officeHelp();
  }catch(e){if(force)toast(t('読み込めませんでした。')+' '+t(e.message),4500)}
}
const legacyHint='メニューバーの ∫ から「以前の資料で自動起動を設定…」を選択し、作成したコピーを開いてください。';
let needsCopy;
async function checkVersion(){
  if(needsCopy==null){
    // Once, immediately before enabling per-file startup. Nothing leaves Office.
    needsCopy=needsMigration(await ppt.officeFile(Office.FileType.Compressed));
  }
  if(needsCopy)throw Error(legacyHint);
}
async function send(newShape=false,raster=false){
  if(!ready||busy||!current)return;
  const prev=s,old=newShape?null:target;
  busy=true;selectionSeq++;syncFooter();officeHelp('スライドに反映しています…');
  try {
    const saved=await ppt.insert(prev,current,old,raster);
    target=lastSelection=saved.target;dirty=s!==prev;remember(prev);
    toast(english()?(old?'Updated':'Inserted')+' as '+(saved.raster?'PNG':'SVG'):(saved.raster?'PNG':'SVG')+' で'+(old?'更新':'挿入')+'しました');officeHelp();
    try{await ppt.enableOnWrite(checkVersion)}catch(e){officeHelp(e.message===legacyHint?legacyHint:'数式を保存しました。次回は［ホーム］から SlideMath を開いてください。')}
  }catch(e){officeHelp(e.message)}
  finally{busy=false;syncFooter()}
}
on('read',()=>read(true));on('asNew',()=>send(true));on('asPng',()=>send(true,true));
on('pdf',()=>exportDialog({mac,dirty,dialog,panel,content,toast}));
on('activation',async()=>{
  dialog('パネルの開き方');
  content.innerHTML='<div class="pdfOptions">'+
    '<label><input type="radio" name="openWhen" value="select"><span>選択したら開く</span></label>'+
    (mac?'<label><input type="radio" name="openWhen" value="double"><span>ダブルクリックのみ（試験機能）</span></label>':'')+
    '<label><input type="radio" name="openWhen" value="manual"><span>リボンから開く</span></label></div>'+
    '<p class="pdfNote">数式を挿入・更新して資料を保存すると、次に開いたときに SlideMath が自動で起動します。共有相手にアドインの案内が表示されることがあります。</p>'+
    '<button class="pdfGo" disabled>起動設定を確認中…</button><p class="pdfStatus" role="status"></p>';
  labels(content);
  const button=content.querySelector('.pdfGo'),status=content.querySelector('.pdfStatus');
  const choices=content.querySelectorAll('input');
  let enabled=false;
  const update=()=>{
    button.textContent=t(enabled?'この資料で自動起動をオフにする':'この資料で自動起動をオンにする');
    button.disabled=false;
  };
  for(const input of choices){
    input.checked=input.value===ppt.openMode();
    input.onchange=()=>{
      ppt.setOpenMode(input.value);
      status.textContent=t('パネルの開き方を変更しました。');
    };
  }
  try {enabled=await ppt.startupEnabled();update()}
  catch {button.hidden=true;status.textContent=t('この環境では自動起動を設定できません。')}
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if(!enabled)await checkVersion();
      await ppt.startup(!enabled);
      enabled=!enabled;
      const settings=Office.context.document.settings;
      settings.set('sm.manualLaunch',!enabled);
      await new Promise((ok,fail)=>settings.saveAsync(r=>r.status===Office.AsyncResultStatus.Succeeded?ok():fail(Error())));
      status.textContent=t('設定を反映するには資料を保存してください。');
    }catch(e){status.textContent=t(e.message===legacyHint?legacyHint:'起動設定を保存できません。')}
    update();
  };
});
on('primary',()=>inOffice?send():save('svg'));
window.addEventListener('keydown',e=>{
  if(panel.open)return;
  if(e.key==='Escape'){closeMenus();if(stage.classList.contains('full'))$('expand').click()}
  if(!e.metaKey&&!e.ctrlKey)return;
  if(e.key==='Enter'){
    e.preventDefault();if(!current && s.engine==='local')$('compile').click();else $('primary').click();
  }
  if(e.key.toLowerCase()==='z'&& (!visual||s.box)){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click();
  }
},true);
mode(false,false);sync();queue();
let paneVisible=true;
const follow=$('followWidth');
try{follow.checked=localStorage.getItem('slidemath.reflow')!=='off'}catch{}
follow.onchange=()=>{try{localStorage.setItem('slidemath.reflow',follow.checked?'on':'off')}catch{}};
function canFollow(){
  return ready&&follow.checked&&paneVisible&&!document.hidden&&!panel.open&&!dirty&&s.box&&target?.state.box;
}
const badge=resizeBadge(inOffice&&mac);
window.addEventListener('pagehide',()=>badge(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)badge(false)});
const reflowTick=monitorReflow({
  getTarget:()=>!busy&&canFollow()?target:null,
  readSize:ppt.selectedSize,
  progress:active=>{reflowPending=active;syncProgress();badge(active)},
  report:()=>officeHelp('自動組版を一時停止しました。幅を確認して更新してください。'),
  async reflow(old,rect,width){
    const before=s;
    const next={...before,box:{...before.box,width,auto:false}};
    const valid=()=>!!canFollow()&&target===old&&s===before;
    const rendered=await compose(next);
    if(!valid()||busy)return;
    busy=true;selectionSeq++;syncFooter();
    try{
      const saved=await ppt.insert(next,rendered,old,old.raster,{rect,valid});
      target=lastSelection=saved.target;
      if(s===before){
        s=next;current=rendered;syncBox(true);queue();
      }else dirty=true;
      officeHelp();toast('再組版しました',1300);
    }catch(error){
      officeHelp(t('自動組版を一時停止しました。幅を確認して更新してください。')+' '+t(error.message));
    }finally{busy=false;syncFooter()}
  }
});
if(inOffice){
  officeHelp('PowerPoint に接続しています…');
  let timer,notify=()=>{};
  ppt.connect(()=>{notify();clearTimeout(timer);timer=setTimeout(()=>read(),130)}).then(()=>{
    useOffice(Office.context);ready=true;syncFooter();officeHelp();
    const watcher=setInterval(reflowTick,330);
    window.addEventListener('pagehide',()=>clearInterval(watcher),{once:true});
    notify=ppt.listenForFormula(mac,async()=>{
      clearTimeout(timer);
      await read();
      if(ppt.openMode()==='double' && !dirty && !panel.open && target) inputFocus().focus({preventScroll:true});
    },visible=>{paneVisible=visible;if(visible){resize();read()}});
    // A user may have selected a formula while Office.js was still loading.
    read().then(()=>{if(target&&ppt.openMode()==='select')notify()});
  }).catch(e=>officeHelp(e.message));
}

function rowsDialog(kind) {
  const desc=kinds[kind],existing=!s.box&&parseBlock(normalizeLines(unwrap(s.tex)),kind);
  const at=[code.selectionStart,code.selectionEnd];
  const multi=kind==='aligned';
  let cols=existing?.rows[0]?.length||desc.labels.length;
  dialog(desc.title);
  const editor=document.createElement('div');editor.className='rowsEditor';content.append(editor);
  editor.style.setProperty('--cols',String(cols));
  const preview=document.createElement('div');preview.className='rowPreview';editor.append(preview);
  const textInput=(value,name)=>{
    const x=document.createElement('input');x.type='text';x.value=value;
    x.className='border';x.autocomplete='off';x.autocapitalize='off';x.spellcheck=false;
    x.setAttribute('aria-label',t(name));x.maxLength=1800;
    return x;
  };
  const prefix=textInput(existing?.prefix??desc.prefix??'','左辺');
  if(kind==='cases'){
    const p=document.createElement('label');p.textContent=t('左辺（省略可）');p.append(prefix);editor.append(p);
  }
  const grid=document.createElement('div');grid.className='lineGrid';
  const labels=document.createElement('div');labels.className='lineRow';
  const lines=document.createElement('div');grid.append(labels,lines);editor.append(grid);
  const buttons=document.createElement('div');buttons.className='row gridTools';editor.append(buttons);
  const add=btn('行を追加',()=>{
    addLine(Array(cols).fill(''));lines.lastChild.querySelector('input').focus();refresh();
  });
  add.prepend(ico('Plus'));add.className='addRow';buttons.append(add);
  const single=btn('列を追加',()=>expand(1)),pair=btn('2列を追加',()=>expand(2));
  single.className='addCol';pair.className='addPair';pair.title=t('等号をもう1か所揃える');
  if(multi)for(const b of [single,pair]){b.prepend(ico('Plus'));buttons.append(b)}
  const note=document.createElement('p');
  note.textContent=t(multi?'等号を揃えるには、2列目や4列目の先頭に = を入力。左辺は空欄でもかまいません。':
    kind==='cases'?'条件には x > 0 や x \\le 0 のように TeX を使えます。':'各行を中央に揃えます。');
  editor.append(note);
  const colLabel=i=>cols<=2?t(desc.labels[i]):english()?'Col '+(i+1):(i+1)+'列目';
  function cell(text,i){
    const el=document.createElement('div');el.className='cell';
    el.append(textInput(text,colLabel(i)));return el;
  }
  function headers(){
    labels.replaceChildren();
    editor.style.setProperty('--cols',cols);
    grid.classList.toggle('many',multi&&cols>2);
    for(let i=0;i<cols;i++){
      const label=document.createElement('span');label.textContent=colLabel(i);
      if(multi&&cols>2) {
        const del=btn('',()=>{
          for(const line of lines.children)line.querySelectorAll('input')[i].parentElement.remove();
          cols--;headers();refresh();
        });
        del.className='icon removeCol';del.title=english()?'Remove column '+(i+1):(i+1)+'列目を削除';del.setAttribute('aria-label',del.title);
        del.append(ico('X'));label.append(del);
      }
      labels.append(label);
    }
    for(const line of lines.children)line.querySelectorAll('input').forEach((x,i)=>x.setAttribute('aria-label',colLabel(i)));
    single.disabled=cols>=24;pair.disabled=cols>=23;
  }
  function expand(count){
    const start=cols;cols+=count;
    for(const row of lines.children){
      for(let i=start;i<cols;i++)row.lastChild.before(cell('',i));
    }
    headers();
    lines.firstChild.querySelectorAll('input')[start].focus();
    grid.scrollLeft=grid.scrollWidth;
    refresh();
  }
  function addLine(data) {
    const line=document.createElement('div');line.className='lineRow';
    data.forEach((v,i)=>line.append(cell(v,i)));
    const del=btn('',()=>{line.remove();refresh()});
    del.className='icon';del.title=t('行を削除');del.setAttribute('aria-label',del.title);
    del.append(ico('X'));line.append(del);lines.append(line);
  }
  headers();
  for(const row of existing?.rows||desc.rows)addLine(row);
  function value(){
    const nonempty=[...lines.children].map(row=>[...row.querySelectorAll('input')].map(i=>i.value.trim())).filter(r=>r.some(Boolean));
    return nonempty.length?blockText(kind,prefix.value,nonempty):'';
  }
  function apply(append){
    const block=value();
    if(!block)return;
    panel.close();
    if(s.box){if(!visual)code.setSelectionRange(...at);insertText(block,false,true)}
    else if(append){
      mode(false,false);code.setSelectionRange(...at);insertText(block);
    }else{
      set({tex:block});
      if(!visual)code.setSelectionRange(block.length,block.length);
    }
    $('entry').scrollIntoView({block:'nearest'});
  }
  const actions=document.createElement('div');actions.className='row applyBlock';
  const use=btn(existing?'編集を反映':'この式を使う',()=>apply(false));
  const insert=btn('カーソル位置に挿入',()=>apply(true));
  insert.hidden=!!existing||visual||!!s.box||!s.tex.trim();
  actions.append(insert,use);editor.append(actions);
  let revision=0;
  async function refresh(){
    const id=++revision;
    const tex=value();
    add.disabled=lines.children.length>=40;
    lines.querySelectorAll('button').forEach(x=>x.disabled=lines.children.length<=1);
    use.disabled=insert.disabled=!tex;
    preview.setAttribute('aria-busy',String(!!tex));
    if(!tex){preview.textContent=t('数式を入力してください');return}
    try{
      const r=await render({...s,engine:s.engine==='katex'?'katex':'mathjax',tex,size:20,weight:0});
      if(id!==revision)return;
      const img=new Image();previewImage(img,r,tex);preview.replaceChildren(img);
    }catch{
      if(id===revision)preview.textContent=t('入力内容を確認してください');
    }finally{
      if(id===revision)preview.setAttribute('aria-busy','false');
    }
  }
  editor.addEventListener('input',refresh);
  editor.addEventListener('keydown',e=>{
    if(e.key==='Enter' && e.target.tagName==='INPUT'){
      e.preventDefault();
      if(e.metaKey||e.ctrlKey)use.click();else add.click();
    }
  });
  refresh();
}


function legacyDialog(){
  dialog('以前の資料で自動起動を設定');
  const note=document.createElement('p'),status=document.createElement('p');
  note.textContent=t('資料を開くと SlideMath が自動で起動するように設定し、コピーを保存します。元のファイルは変更せず、すべてブラウザ内で処理します。');
  status.className='pdfStatus';status.setAttribute('role','status');
  const input=document.createElement('input');input.type='file';input.accept='.pptx';input.hidden=true;
  const pick=btn('資料を選択（.pptx）…',()=>input.click());pick.className='pdfGo';
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    pick.disabled=true;status.textContent=t('コピーを作成しています…');
    try{
      if(!/\.pptx$/i.test(file.name)||file.size>100*1024*1024)throw Error('100 MB 以下の .pptx を選んでください。');
      const bytes=startupCopy(new Uint8Array(await file.arrayBuffer()));
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}));
      a.download=file.name.replace(/\.pptx$/i,'-SlideMath.pptx');
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      status.textContent=t('保存したコピーを PowerPoint で開いてください。');
    }catch(e){status.textContent=t(e.message)}
    finally{pick.disabled=false;input.value=''}
  };
  content.append(note,status,input,pick);
}
if(!inOffice){
  $('legacy').hidden=false;
  on('legacy',legacyDialog);
  if(location.hash==='#startup')legacyDialog();
  if(location.hash==='#text'||document.body.dataset.example==='text')switchKind(true);
}
