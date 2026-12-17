// The source stays editable. Line breaks inserted by the layout are never
// written back into it. Dimensions are points, font and spacing ratios are em.
export const ptPerCm=72/2.54;
export const textFonts={
  yu:'YuGothic',hiragino:'Hiragino Sans',mincho:'YuMincho',hmincho:'Hiragino Mincho ProN',
  arial:'Arial',times:'Times New Roman',georgia:'Georgia'
};
export const fontLabels={yu:'游ゴシック',hiragino:'ヒラギノ角ゴ',mincho:'游明朝',hmincho:'ヒラギノ明朝 ProN'};
// Persist the PostScript name, not a volatile index into the Mac's list.
export const systemFace=name=>typeof name==='string'&&/^sys:[^\u0000-\u001f\u007f\u0022<>]{1,256}$/u.test(name);
export const mathFace=s=>s.engine==='katex'?'katex':s.font;
export const ratio=(box,id)=>box.scales[id]??100;
export function cleanBox(input={},fonts={}) {
  const box={face:(Object.hasOwn(textFonts,input.face)||systemFace(input.face))?input.face:'yu',scales:{},
    color:/^#[a-f0-9]{6}$/i.test(input.color)?input.color.toUpperCase():'#182238',
    auto:input.auto===true,align:['left','center','right','justify'].includes(input.align)?input.align:'left'};
  for(const [key,value,min,max] of [['width',18,1,60],['leading',1.55,1,3],['gap',0.25,0,1]]){
    const n=input[key];box[key]=Number.isFinite(n)?Math.min(max,Math.max(min,n)):value;
  }
  const custom=Object.keys(input.scales||{}).filter(systemFace).slice(-64);
  if(systemFace(box.face))custom.push(box.face);
  for(const key of [...Object.keys(textFonts),'katex',...Object.keys(fonts),...custom]){
    const n=input.scales?.[key];
    if(Number.isFinite(n))box.scales[key]=Math.min(200,Math.max(50,n));
  }
  return box;
}

// Scan escaped characters in pairs so that \$ in prose is a literal dollar
// and \\ within an equation (e.g. a matrix) is always left to the renderer.
export function splitText(source,partial=false) {
  let start=0,i=0,plain='',end='';
  const runs=[];
  const flush=()=>{if(plain)runs.push({text:plain});plain=''};
  while(i<source.length){
    if(end){
      if(source.startsWith(end,i)){
        const tex=source.slice(start,i);
        if(!tex.trim()&&!partial)throw Error('数式の中が空です。');
        runs.push({tex,start,stop:i,close:end});
        i+=end.length;end='';continue;
      }
      i+=source[i]==='\\'?2:1;continue;
    }
    if(source[i]==='$'||source.startsWith('\\(',i)){
      flush();end=source[i]==='$'?'$':'\\)';i+=end.length;start=i;
    }else if(source.startsWith('\\$',i)){plain+='$';i+=2}
    else if(source.startsWith('\\\\',i)){plain+='\n';i+=source[i+2]==='\n'?3:2}
    else plain+=source[i++];
  }
  if(end){
    if(!partial)throw Error('数式を閉じる $ または \\) が必要です。');
    runs.push({tex:source.slice(start),start,stop:source.length,close:''});
  }
  flush();
  return runs;
}
export function atMath(source,a,b=a){
  return splitText(source,true).find(part=>part.tex!=null&&a>=part.start&&b<=part.stop);
}
const afterOpen=/[（［｛〈《「『【〔“‘(\[{]$/u;
const beforeClose=/^[、。，．！？：；％）］｝〉》」』】〕”’),.!?;:\]}]/u;
const noStart=/^[ゃゅょっぁぃぅぇぉゎァィゥェォヵヶッャュョヮー々]/u;
const whitespace=/^\s+$/u;
const latin=/^[\p{Script=Latin}\p{N}'’_-]+$/u;
const segmenter=new Intl.Segmenter('ja',{granularity:'grapheme'});
const words=new Intl.Segmenter('ja',{granularity:'word'});

const marker=/^([-*•]|(\d{1,6})[.)])[ \t]+/;
const kind=m=>m?.[2]?'number':m?'bullet':'';
function renumber(rest,count){
  return rest.replace(/^(?:\n\d{1,6}[.)][ \t]+[^\n]*)+/,block=>
    block.replace(/\n\d{1,6}[.)][ \t]+/g,()=>'\n'+(++count)+'. '));
}
export function toggleList(source,a,b,type){
  const from=source.slice(0,a).lastIndexOf('\n')+1;
  const end=source.indexOf('\n',b>a?b-1:b);
  const to=end<0?source.length:end;
  const lines=source.slice(from,to).split('\n');
  const remove=lines.every(line=>kind(line.match(marker))===type);
  const prev=source.slice(0,Math.max(0,from-1)).split('\n').pop().match(marker);
  let count=Number(prev?.[2]||0);
  const updated=lines.map(line=>{
    const prefix=remove?'':type==='number'?(++count)+'. ':'- ';
    return prefix+line.replace(marker,'');
  }).join('\n');
  const rest=source.slice(to);
  return {tex:source.slice(0,from)+updated+(!remove&&type==='number'?renumber(rest,count):rest),pos:from+updated.length};
}
export function nextItem(source,a,b){
  const from=source.slice(0,a).lastIndexOf('\n')+1;
  const line=source.slice(from,a),m=line.match(marker);
  const empty=m&&!line.slice(m[0].length).trim()&&(b===source.length||source[b]==='\n');
  const start=empty?from:a;
  const added=empty?'':'\n'+(!m?'':m[2]?(+m[2]+1)+'. ':'- ');
  const rest=source.slice(b);
  const tail=m?.[2]&&!empty?rest.replace(/\n[\s\S]*/,block=>renumber(block,+m[2]+1)):rest;
  return {tex:source.slice(0,start)+added+tail,pos:start+added.length};
}

// One box per word, Japanese grapheme or indivisible inline equation.
// Put glue *between* boxes so a break drops it on both line edges.
// Use identical word/grapheme boundaries for the native shaping request
// and for the wrap algorithm. Include individual letters for long words.
export function textUnits(runs){
  const units=new Set();
  let atStart=true;
  for(const run of runs){
    if(run.text==null){atStart=false;continue}
    for(const line of run.text.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')){
      const m=atStart&&line.match(marker);
      atStart=true;
      if(m)units.add(m[2]?m[2]+'.':'•');
      const content=m?line.slice(m[0].length):line;
      let word='',spaces='';
      for(const {segment} of segmenter.segment(content)){
        if(latin.test(segment))word+=segment;
        else {if(word)units.add(word);word=''}
        if(whitespace.test(segment))spaces+=segment;
        else {if(spaces)units.add(spaces);spaces='';units.add(segment)}
      }
      if(word)units.add(word);
      if(spaces)units.add(spaces);
    }
    atStart=false;
  }
  return [...units];
}
function tokenize(parts,measure,limit,em,gap){
  const tokens=[];
  let spaces='';
  function push(item){
    const prev=tokens.at(-1);
    if(item.width>limit+.0001)throw Error(item.math?'数式が幅に収まりません。幅を広げるか、数式の倍率を下げてください。':'文字が幅に収まりません。幅を広げてください。');
    const stick=afterOpen.test(prev?.text||'')||beforeClose.test(item.text||'')||noStart.test(item.text||'');
    const math=prev?.math||item.math;
    let space=0,plus=0,minus=0;
    if(prev){
      if(spaces){
        space=measure(spaces);plus=space*.96;minus=space*.38;
      }else if(math){
        if(!stick&&!(prev.math&&item.math))space=gap;
      }else if(!stick){
        plus=em*.16;minus=em*.035;
      }
    }
    // Prefer word boundaries when the extra spacing is modest. Never
    // require a whole Japanese word to fit (long loanwords are common).
    const kana=/[ァ-ヿ]$/u.test(prev?.text||'')&&/^[ァ-ヿ]/u.test(item.text||'');
    const penalty=stick?1e11:kana?9500:item.inside?2600:0;
    tokens.push({...item,space,plus,minus,penalty});
    spaces='';
  }
  const letter=text=>push({text,width:measure(text)});
  for(const part of parts){
    if(part.math){push(part);continue}
    let word='';
    function flush(){
      if(!word)return;
      if(measure(word)<=limit)letter(word);
      else for(const {segment} of segmenter.segment(word))letter(segment);
      word='';
    }
    const starts=new Set(Array.from(words.segment(part.text),s=>s.index));
    for(const {segment,index} of segmenter.segment(part.text)){
      if(latin.test(segment))word+=segment;
      else{
        flush();
        if(whitespace.test(segment))spaces+=segment;
        else push({text:segment,width:measure(segment),inside:!starts.has(index)});
      }
    }
    flush();
  }
  return tokens;
}

// Knuth–Plass with Japanese break penalties and no automatic hyphenation.
// Keep the best path to every breakpoint in each of four fitness classes.
// A very loose line with no usable stretch remains ragged, e.g. a single
// equation. Penalize it rather than stretching a formula or clipping ink.
function breaks(items,limit,em,justify){
  const n=items.length,paths=Array.from({length:n+1},()=>[]);
  paths[0][1]={cost:0,fitness:1};
  for(let a=0;a<n;a++){
    let w=0,stretch=0,shrink=0;
    for(let j=a;j<n;j++){
      const item=items[j],end=j+1;
      if(j>a){w+=item.space;stretch+=item.plus;shrink+=item.minus}
      w+=item.width;
      const diff=limit-w,last=end===n;
      if(diff < -(justify?shrink:0)-.0001)break;
      const ratio=diff<0?diff/Math.max(shrink,.001):last?0:diff/Math.max(stretch,em*.14);
      const fit=ratio<-.5?0:ratio<=.5?1:ratio<=1?2:3;
      const fitness=justify?fit:1;
      const badness=justify?Math.min(10000,100*Math.abs(ratio)**3):last?0:90*(diff/limit)**2;
      const orphan=last&&a>0&&w<Math.min(2.2*em,limit*.28)?(justify?3200:220):0;
      const penalty=items[end]?.penalty||0;
      const base=(10+badness)**2+(!justify&&penalty<1e10?penalty*.04:penalty)+orphan;
      const prevBest=paths[end][fitness]?.cost??Infinity;
      let best=prevBest,prior;
      for(const prev of paths[a]){
        if(!prev)continue;
        const cost=prev.cost+base+(Math.abs(prev.fitness-fitness)>1?3000:0);
        if(cost<best){best=cost;prior=prev}
      }
      if(prior)paths[end][fitness]={cost:best,fitness,prior,a,end,w,ratio:justify?Math.min(2.5,ratio):0};
      if(last&&a===0)return [paths[end][fitness]];
    }
  }
  const lines=[];
  let p=paths[n].filter(Boolean).sort((a,b)=>a.cost-b.cost)[0];
  for(;p?.prior;p=p.prior)lines.unshift(p);
  return lines;
}

export function layout(runs,{measure,limit,gap,leading,ascent,descent,em=ascent+descent,align='left',auto=false}){
  const rows=[],paragraphs=[[]];
  for(const run of runs){
    if(run.math)paragraphs.at(-1).push(run);
    else run.text.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n').forEach((text,index)=>{
      if(index)paragraphs.push([]);
      if(text)paragraphs.at(-1).push({text});
    });
  }
  const lists=paragraphs.map(parts=>parts[0]?.text?.match(marker));
  const numberWidth=Math.max(em*.78,...lists.filter(m=>m?.[2]).map(m=>measure(m[2]+'.')));
  for(const [index,parts] of paragraphs.entries()){
    const m=lists[index],mark=m?(m[2]?m[2]+'.':'•'):'';
    if(m)parts[0].text=parts[0].text.slice(m[0].length);
    const indent=m?(m[2]?numberWidth+em*.42:em*1.06):0;
    const max=limit-indent;
    if(max<=0)throw Error('文字が幅に収まりません。幅を広げてください。');
    const tokens=tokenize(parts,measure,max,em,gap);
    const lines=breaks(tokens,max,em,align==='justify');
    if(!lines.length)lines.push({a:0,end:0,ratio:0});
    for(const line of lines){
      const items=[];
      let x=indent;
      if(mark&&line.a===0){
        const width=measure(mark);
        items.push({text:mark,x:m[2]?numberWidth-width:(indent-width)*.4,width,marker:true});
      }
      for(let i=line.a;i<line.end;i++){
        const token=tokens[i],r=line.ratio;
        if(i>line.a)x+=token.space+r*(r<0?token.minus:token.plus);
        items.push({...token,x});x+=token.width;
      }
      rows.push({items,width:x,list:!!m});
    }
  }
  const boxWidth=auto?Math.max(1,...rows.map(row=>row.width)):limit;
  let y=0,prior=0;
  for(const line of rows){
    const up=Math.max(ascent,...line.items.map(i=>i.up||0));
    const down=Math.max(descent,...line.items.map(i=>i.down||0));
    y+=line===rows[0]?up:Math.max(leading,prior+up+0.08*em);
    line.y=y;prior=down;
    line.x=line.list?0:(boxWidth-line.width)*(align==='center'?.5:align==='right'?1:0);
  }
  return {rows,width:boxWidth,height:y+prior};
}
