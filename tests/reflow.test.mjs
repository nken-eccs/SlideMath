import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean,encodeTags,decodeTags} from '../src/model.js';
import {monitorReflow,reflowTracker,resizeBadge} from '../src/reflow.js';
import {textUnits} from '../src/text-box.js';
const target={shapeWidth:300,shapeHeight:100};
test('Ignore opening, vertical and proportional resize, react once after a side drag',()=>{
  const tracker=reflowTracker();
  const read=(width,height,time)=>tracker.observe(target,{width,height},time);
  assert.equal(read(300,100,0),null);
  assert.equal(read(450,150,200),null);
  assert.equal(read(450,150,900),null);
  assert.equal(read(450,170,1200),null);
  assert.equal(read(450,170,1900),null);
  assert.equal(read(470,170,2100),null);
  assert.equal(read(500,170,2400),null);
  assert.equal(read(500,170,2700),null);
  assert.equal(read(500,170,3050),17.639);
  assert.equal(read(500,170,3750),null);
  assert.equal(read(300,170,4200),null);
  assert.equal(read(300,170,4950),10.583);
});
test('A different selection cancels pending work and already resized pictures stay untouched',()=>{
  const t=reflowTracker();
  const pic={...target,width:123,height:45};
  assert.equal(t.observe(pic,{width:300,height:100},1),null);
  assert.equal(t.observe(pic,{width:370,height:100},100),null);
  assert.equal(t.observe(pic,null,600),null);
  assert.equal(t.observe(target,{width:300,height:100},1200),null);
  assert.equal(t.observe(target,{width:300,height:100},2000),null);
});
test('PostScript names, labels and per-face scaling round trip in shape tags',()=>{
  const s=clean({tex:'質量$m$',box:{face:'sys:HiraginoSans-W6',scales:{'sys:HiraginoSans-W6':106,'sys:HelveticaNeue':92}}});
  const tags=Object.entries(encodeTags(s,190,100)).map(([key,value])=>({key,value}));
  assert.equal(s.box.face,'sys:HiraginoSans-W6');
  assert.equal(s.box.scales['sys:HiraginoSans-W6'],106);
  assert.deepEqual(decodeTags(tags).state,s);
  assert.equal(clean({tex:'x',box:{face:'sys:<unsafe>'}}).box.face,'yu');
  const units=textUnits([{text:'1. 質量 ABC'},{tex:'x'},{text:'\n- 力'}]);
  for(const value of ['1.','•','質','量','ABC','力'])assert.ok(units.includes(value));
  assert.ok(!units.includes('x'));
});

test('Signal reflow only for a horizontal resize and clear after success, cancellation or failure',async t=>{
  let now=0,selected=target,fail=false,rect,errors=0;
  t.mock.method(Date,'now',()=>now);
  const signals=[];
  const tick=monitorReflow({
    getTarget:()=>selected,readSize:async()=>rect,
    progress:value=>signals.push(value),report:()=>errors++,
    reflow:async()=>{
      assert.equal(signals.at(-1),true);
      if(fail)throw Error('deliberate failure');
    }
  });
  const sample=async(width,height)=>{rect={width,height};now+=600;await tick()};
  await sample(300,100);await sample(450,150);await sample(450,150);
  await sample(450,140);await sample(450,140);
  assert.deepEqual(signals,[]);
  await sample(500,140);await sample(530,140);
  assert.deepEqual(signals,[true]);
  await sample(530,140);
  assert.deepEqual(signals,[true,false]);
  assert.equal(errors,0);
  await sample(560,140);selected=null;await tick();
  assert.deepEqual(signals,[true,false,true,false]);
  fail=true;selected=target;
  await sample(330,100);await sample(330,100);await sample(330,100);
  assert.equal(errors,1);
  assert.deepEqual(signals,[true,false,true,false,true,false]);
});

test('Mac badge pairs a cancelled resize with its own request even when responses arrive late',async t=>{
  const sent=[],resolvers=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.method,'POST');
    assert.equal(init.headers['X-SlideMath'],'test');
    assert.equal(init.body,undefined);
    sent.push([url,init.headers['X-Reflow-Id']]);
    if(url.endsWith('start'))return new Promise(resolve=>resolvers.push(id=>resolve({ok:true,text:async()=>id})));
    return {ok:true,text:async()=>''};
  });
  const off=resizeBadge(null);
  off(true);off(false);assert.deepEqual(sent,[]);
  const notify=resizeBadge('test');
  notify(true);notify(true);
  const old=notify(false);
  notify(true);
  resolvers[1]('2');
  await notify(false);
  resolvers[0]('1');
  await old;
  assert.deepEqual(sent,[['/reflow/start',undefined],['/reflow/start',undefined],['/reflow/stop','2'],['/reflow/stop','1']]);
});
