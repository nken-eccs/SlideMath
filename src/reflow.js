import {ptPerCm} from './text-box.js';

const tolerance=.6; // PowerPoint rounds positions to fractions of a point.
const same=(a,b)=>Math.abs(a.width-b.width)<tolerance&&Math.abs(a.height-b.height)<tolerance;
const sizeOf=target=>({width:target.shapeWidth??target.width,height:target.shapeHeight??target.height});

function reflowWidth(old,rect){
  if(Math.abs(rect.width-old.width)<tolerance)return null;
  const proportional=Math.abs(rect.height-old.height*rect.width/old.width)<tolerance;
  if(proportional&&Math.abs(rect.height-old.height)>=tolerance)return null;
  const width=+(rect.width/ptPerCm).toFixed(3);
  return width>=1&&width<=60?width:null;
}

// The host can deliver several selection notifications during a single drag.
// Ignore the size on initial selection, proportional resizing, and tiny
// round-trip differences. Consume a completed drag once, including failures.
export function reflowTracker(){
  let previous=null,base=null,candidate=null,since=0;
  function reset(){previous=base=candidate=null}
  function observe(target,rect,now){
    if(!rect||!target||!Number.isFinite(rect.width)||!Number.isFinite(rect.height)
        ||rect.width<=0||rect.height<=0){reset();return null}
    if(previous!==target){
      previous=target;base=sizeOf(target);candidate=null;
    }
    if(same(base,rect)){candidate=null;return null}
    if(!candidate||!same(candidate,rect)){candidate=rect;since=now;return null}
    if(now-since<540)return null;
    const old=base;
    base=rect;candidate=null;
    return reflowWidth(old,rect);
  }
  return {reset,observe,get pending(){return !!candidate&&reflowWidth(base,candidate)!=null}};
}

// The panel may close while a read is pending. Recheck the same document,
// selection, size and draft just before handing off to the guarded insert.
export function monitorReflow({getTarget,readSize,reflow,report,progress=()=>{}}){
  const tracker=reflowTracker();
  let running=false,active=false;
  function indicate(next){
    if(active===next)return;
    active=next;progress(next);
  }
  return async function tick(){
    if(running)return;
    const target=getTarget();
    if(!target){tracker.reset();indicate(false);return}
    running=true;
    try{
      const rect=await readSize(target);
      if(getTarget()!==target)return;
      const width=tracker.observe(target,rect,Date.now());
      // Include the settling interval, but never flash during routine size polls.
      indicate(tracker.pending||width!=null);
      if(width!=null)await reflow(target,rect,width);
    }catch(e){
      indicate(false);
      if(getTarget()===target)report(e);
    }finally{
      running=false;
      if(getTarget()!==target||!tracker.pending)indicate(false);
    }
  };
}

// The Mac helper draws the badge outside the file. Rendering never waits for
// the helper, including when an older launcher doesn't support this feature.
export function resizeBadge(token){
  let pending=null;
  const signal=async(action,headers={})=>{
    try{
      const r=await fetch('/reflow/'+action,{method:'POST',keepalive:true,
        headers:{'X-SlideMath':token,...headers}});
      if(r.ok)return await r.text();
    }catch{/* The pane indicator still works without the local helper. */}
  };
  return active=>{
    if(!token)return;
    if(active){
      pending??=signal('start');
    }else if(pending){
      const current=pending;
      pending=null;
      return current.then(id=>id&&signal('stop',{'X-Reflow-Id':id}));
    }
  };
}
