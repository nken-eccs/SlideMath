import {MathfieldElement} from 'mathlive';
import {splitText,nextItem,toggleList} from './text-box.js';
import {normalizeLines} from './lines.js';
import {expandLetters} from './letters.js';
import {t} from './i18n.js';

const escapeText=text=>text.replaceAll('\u200b','').replaceAll('$','\\$').replaceAll('\u00a0',' ');
export function mixedEditor(root,change){
  let slot=null,saved=null,building=false;
  const active=()=>root.contains(slot)?slot:null;
  function source(node=root){
    if(node.nodeType===3)return escapeText(node.data);
    if(node.classList?.contains('mathSlot')){
      const [a,b]=node.dataset.delim==='paren'?['\\(','\\)']:['$','$'];
      return a+node.dataset.tex+b;
    }
    if(node.localName==='br')return node===root.lastChild?'':'\n';
    return Array.from(node.childNodes,source).join('');
  }
  function notify(){
    if(!building)change(source());
  }
  function track(){
    const sel=getSelection();
    if(!sel?.rangeCount||!root.contains(sel.anchorNode)||!root.contains(sel.focusNode))return;
    const range=sel.getRangeAt(0);
    if(!range.startContainer.parentElement?.closest('.mathSlot'))saved=range.cloneRange();
  }
  document.addEventListener('selectionchange',track);
  function restore(){
    const range=saved&&root.contains(saved.startContainer)?saved.cloneRange():document.createRange();
    if(!root.contains(range.startContainer)){range.selectNodeContents(root);range.collapse(false)}
    return range;
  }
  // Map DOM ranges to the same plain source used by TeX mode. Keep a caret
  // stop at a trailing newline, which WebKit may otherwise collapse.
  function point(node,offset){
    const r=document.createRange();
    r.setStart(root,0);r.setEnd(node,offset);
    return source(r.cloneContents()).length;
  }
  function selectSource(pos){
    const r=document.createRange();
    r.selectNodeContents(root);r.collapse(false);
    for(const node of root.childNodes){
      const length=source(node).length;
      if(pos<=length&&node.nodeType===3){
        let offset=0,n=0;
        while(offset<node.length&&n<pos)n+=escapeText(node.data[offset++]).length;
        if(offset===node.length&&node.data.endsWith('\n')){
          node.appendData('\u200b');offset++;
        }
        r.setStart(node,offset);r.collapse(true);break;
      }
      if(pos<=length){
        if(pos)r.setStartAfter(node);else r.setStartBefore(node);
        r.collapse(true);break;
      }
      pos-=length;
    }
    select(r);
  }
  function edit(fn){
    track();
    const r=restore();
    const a=point(r.startContainer,r.startOffset),b=point(r.endContainer,r.endOffset);
    const {tex,pos}=fn(source(),a,b);
    load(tex,true);selectSource(pos);notify();
  }
  function select(range){
    slot=null;root.focus({preventScroll:true});
    const sel=getSelection();sel.removeAllRanges();sel.addRange(range);saved=range.cloneRange();
  }
  function move(node,after=true){
    const r=document.createRange();
    if(after)r.setStartAfter(node);else r.setStartBefore(node);
    r.collapse(true);select(r);
  }
  function exit(node,after=true){
    const holder=node.parentElement;
    if(!holder?.parentElement)return;
    // MathLive's input event may arrive one microtask after a fast Enter.
    // Save the committed value before a list edit can rebuild this field.
    if(!holder.dataset.tex&&node.value)holder.dataset.tex=node.value;
    node.blur();
    move(holder,after);
    if(!node.value.trim())holder.remove();
    notify();
  }
  function math(tex,paren=false){
    const holder=document.createElement('span');
    holder.contentEditable='false';holder.className='mathSlot';
    holder.dataset.tex=tex;holder.dataset.delim=paren?'paren':'dollar';
    const f=new MathfieldElement();
    f.mathVirtualKeyboardPolicy='manual';f.defaultMode='inline-math';
    f.setAttribute('aria-label',t('文中の数式'));
    f.smartFence=true;
    holder.append(f);
    f.setValue(expandLetters(normalizeLines(tex)),{silenceNotifications:true});
    f.addEventListener('focus',()=>{slot=f});
    f.addEventListener('input',e=>{
      e.stopPropagation();
      if(!root.contains(holder))return;
      holder.dataset.tex=f.value;notify();
    });
    f.addEventListener('move-out',e=>{
      if(['forward','backward'].includes(e.detail.direction)){
        e.preventDefault();exit(f,e.detail.direction==='forward');
      }
    });
    return holder;
  }
  function fragment(runs){
    const out=document.createDocumentFragment();
    for(const run of runs){
      if(run.tex==null)out.append(run.text);
      else out.append(math(run.tex,run.close==='\\)'));
    }
    return out;
  }
  function load(tex,partial=false){
    const runs=splitText(tex,partial);
    building=true;slot=null;saved=null;
    try{
      root.replaceChildren(fragment(runs));
      if(!partial)for(const field of root.querySelectorAll('math-field')){
        if(field.errors?.length)throw Error('この式にはビジュアル入力で扱えないコマンドが含まれています。TeX で編集してください。');
      }
    }finally{building=false}
  }
  function replace(node){
    const r=restore(),last=node.nodeType===11?node.lastChild:node;
    if(!last)return;
    r.deleteContents();r.insertNode(node);move(last);notify();
  }
  // MathLive normally delays keyboard focus. Delegate to the element now
  // so the first keystroke after $ doesn't land in the surrounding prose.
  function focusMath(f){
    HTMLElement.prototype.focus.call(f,{preventScroll:true});
    f.focus();
  }
  function add(tex){
    const existing=active();
    if(existing)return existing;
    const selection=restore().toString();
    const holder=math(tex??selection);
    replace(holder);
    const field=holder.firstChild;
    slot=field;focusMath(field);field.position=field.lastOffset;
    return field;
  }
  function insert(tex,where,literal){
    const f=active()||add('');
    focusMath(f);
    if(where){
      const [a,b]=where;
      tex=tex.slice(0,a)+(a===0?'#@':'#0')+tex.slice(b);
    }
    f.insert(tex,{format:'latex',selectionMode:literal?'after':'placeholder',focus:true});
    f.parentElement.dataset.tex=f.value;notify();
  }
  function key(e){
    if(e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return;
    const f=e.target.closest('math-field');
    if(f){
      if(['$','Escape','Enter'].includes(e.key)){
        e.preventDefault();e.stopPropagation();exit(f);
      }
      return;
    }
    if(e.key==='$'){e.preventDefault();track();add()}
    if(e.key==='Enter'){e.preventDefault();edit(nextItem)}
  }
  root.addEventListener('keydown',key,true);
  root.addEventListener('pointerdown',event=>{
    const f=event.target.closest('math-field');
    if(!f)slot=null;
    else focusMath(f);
  },true);
  root.addEventListener('focus',()=>{slot=null});
  root.addEventListener('beforeinput',e=>{
    if(e.target!==root||e.isComposing)return;
    if(['insertLineBreak','insertParagraph'].includes(e.inputType)){
      e.preventDefault();edit(nextItem);
    }else if(e.inputType.startsWith('format'))e.preventDefault();
  });
  root.addEventListener('input',e=>{if(e.target===root&&!e.isComposing){slot=null;track();notify()}});
  root.addEventListener('compositionend',e=>{if(e.target===root){track();notify()}});
  root.addEventListener('paste',e=>{
    if(e.target!==root)return;
    e.preventDefault();track();
    const text=e.clipboardData.getData('text/plain');
    try{replace(fragment(splitText(text)))}
    catch{replace(document.createTextNode(text))}
  });
  root.addEventListener('copy',e=>{
    if(e.target!==root)return;
    track();
    if(!saved||saved.collapsed)return;
    e.preventDefault();e.clipboardData.setData('text/plain',source(saved.cloneContents()));
  });
  root.addEventListener('drop',e=>e.preventDefault());
  return {load,add,insert,active,list:type=>edit((s,a,b)=>toggleList(s,a,b,type)),focus:()=>select(restore()),exit:()=>{if(active())exit(slot)},
    selection:()=>active()?(slot.selectionIsCollapsed?'':slot.getValue(slot.selection,'latex')):restore().toString()};
}
