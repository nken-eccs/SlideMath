import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {clean} from '../src/model.js';

test('PowerPoint mock keeps one editable box anchored on update and reports the resized width',async()=>{
  const bundle=await build({entryPoints:['src/office.js'],bundle:true,format:'esm',write:false,plugins:[{
    name:'svg-only',setup(b){
      b.onResolve({filter:/render\.js$/},()=>({path:'png',namespace:'mock'}));
      b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const png=()=>null'}));
    }
  }]});
  const ppt=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  let selected=[],shapes=[],count=0;
  const collection=items=>({load:()=>({items})});
  const slide={id:'1',get shapes(){return collection(shapes)},setSelectedShapes:ids=>{selected=shapes.filter(s=>ids.includes(s.id))}};
  const presentation={
    slides:{getItem:()=>slide},getSelectedSlides:()=>collection([slide]),getSelectedShapes:()=>collection(selected),
    pageSetup:{load:()=>({slideWidth:960,slideHeight:540})}
  };
  globalThis.PowerPoint={run:fn=>fn({presentation,sync:async()=>{}})};
  globalThis.Office={context:{requirements:{isSetSupported:()=>true},document:{
    setSelectedDataAsync(data,options,done){
      assert.equal(options.coercionType,'SVG');
      const shape={id:String(++count),type:'Image',rotation:0,zOrderPosition:0,load(){return this},
        tags:{items:[],load(){},add(key,value){this.items.push({key,value})}},
        delete(){shapes=shapes.filter(s=>s!==this)}};
      shapes.push(shape);done({status:'success'});
    }
  }},AsyncResultStatus:{Succeeded:'success'},CoercionType:{XmlSvg:'SVG'}};
  const state=clean({tex:'1. 面積$\\pi r^2$',box:{width:18,align:'justify',scales:{katex:103}}});
  await ppt.insert(state,{width:510,height:65,svg:'<svg/>'},null);
  assert.equal(shapes.length,1);
  selected[0].left=36;selected[0].top=42;selected[0].width=300;
  const target=await ppt.selection();
  assert.deepEqual(target.state,state);assert.equal(target.shapeWidth,300);
  const update={...state,tex:state.tex+'\n2. 円周$2\\pi r$',box:{...state.box,width:300*2.54/72}};
  const rect=await ppt.selectedSize(target);
  assert.deepEqual(rect,{width:300,height:65});
  assert.equal(await ppt.selectedSize({...target,id:'another'}),null);
  const replacement={width:300,height:135,svg:'<svg/>'};
  for(const guard of [{rect,valid:()=>false},{rect:{...rect,width:330},valid:()=>true}]){
    await assert.rejects(ppt.insert(update,replacement,target,false,guard),/選択が変わりました/);
    assert.equal(shapes.length,1);
    assert.equal(selected[0].id,target.id);
  }
  await ppt.insert(update,replacement,target,false,{rect,valid:()=>true});
  assert.equal(shapes.length,1);
  const s=selected[0];
  assert.deepEqual([s.left,s.top,s.width,s.height],[36,42,300,135]);
  assert.deepEqual((await ppt.selection()).state,update);
  await assert.rejects(ppt.insert(update,{width:300,height:580,svg:'<svg/>'},await ppt.selection()),/スライドに収まりません/);
  assert.equal(shapes.length,1);
});
