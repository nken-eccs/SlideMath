import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {encodeTags,initial} from '../src/model.js';
import {build} from 'esbuild';
test('Panel opens only for a stable tagged selection in edit mode',async()=>{
 const result=await build({entryPoints:['src/office.js'],bundle:true,format:'esm',write:false,plugins:[{
   name:'no-renderer',setup(b){
     b.onResolve({filter:/render\.js$/},()=>({path:'png',namespace:'dummy'}));
     b.onLoad({filter:/.*/,namespace:'dummy'},()=>({contents:'export const png=()=>null'}));
   }
 }]});
 const api=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
 globalThis.window=new EventTarget();
 const store=new Map();
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
 let shown=0,reading=false,visibility;
 globalThis.Office={VisibilityMode:{taskpane:'Taskpane'},addin:{
   showAsTaskpane:async()=>{shown++},
   onVisibilityModeChanged:async fn=>{visibility=fn}
 },context:{document:{getActiveViewAsync:cb=>cb({value:reading?'read':'edit'})}}};
 const items=Object.entries(encodeTags(initial,123,45)).map(([key,value])=>({key,value}));
 const shape={id:'a',tags:{items,load(){}}};
 let selected=[shape];
 const collection=items=>({load:()=>({items})});
 globalThis.PowerPoint={run:cb=>cb({presentation:{getSelectedSlides:()=>collection([{id:'one'}]),getSelectedShapes:()=>collection(selected)},sync:async()=>{}})};
 assert.equal(api.openMode(),'select');
 const changed=api.listenForFormula(null,async()=>{},()=>{});
 // Background startup can omit the first visibility event.
 changed();await delay(300);assert.equal(shown,1);
 visibility({visibilityMode:'Hidden'});
 selected=[{id:'2',tags:{items:[],load(){}}}];changed();await delay(300);assert.equal(shown,1);
 selected=[shape];changed();await delay(40);selected=[];changed();await delay(300);assert.equal(shown,1);
 selected=[shape];reading=true;changed();await delay(300);assert.equal(shown,1);
 reading=false;api.setOpenMode('manual');changed();await delay(300);assert.equal(shown,1);
 let behavior='none',writes=0,checks=0,manual=false;
 Office.StartupBehavior={load:'load',none:'none'};
 Office.addin.getStartupBehavior=async()=>behavior;
 Office.addin.setStartupBehavior=async value=>{behavior=value;writes++};
 Office.context.document.settings={get:()=>manual};
 const verify=async()=>{checks++};
 await api.enableOnWrite(verify);assert.equal(writes,0);
 api.setOpenMode('select');manual=true;
 await api.enableOnWrite(verify);assert.equal(behavior,'none');
 manual=false;
 await assert.rejects(api.enableOnWrite(async()=>{throw Error('legacy')}),/legacy/);
 assert.equal(writes,0);
 await api.enableOnWrite(verify);
 await api.enableOnWrite(verify);
 assert.equal(checks,1);assert.equal(behavior,'load');assert.equal(writes,1);
 await api.startup(false);assert.equal(await api.startupEnabled(),false);
 window.dispatchEvent(new Event('pagehide'));
});
