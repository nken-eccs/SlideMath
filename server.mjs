import http from 'node:http';
import https from 'node:https';
import {randomBytes} from 'node:crypto';
import {spawn,execFile} from 'node:child_process';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import path from 'node:path';
import {available,typeset} from './local-tex.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const preview=process.argv.includes('--preview');
const port=preview?47832:47831;
const config=path.join(homedir(),'Library/Application Support/SlideMath Editor');
const read=p=>fs.readFileSync(path.join(root,'dist',p));
const token=randomBytes(32).toString('hex');
const launcher=!preview && process.argv.includes('--menu') && process.env.SLIDEMATH_LAUNCHER;
const waiting=new Set();
let stopTimer,resizeId=0;
if (launcher) {
  process.stdin.on('data',data=>{
    if(data.includes(68)) for(const reply of [...waiting])reply(Date.now());
  });
  process.stdin.on('end',()=>process.exit(0));
}
let saving=false;
async function savePDF(req,end) {
  if (saving) return end(409,'PDF の保存ダイアログが開いています。');
  saving=true;
  try {
    let total=0;
    const parts=[];
    for await (const part of req) {
      total+=part.length;
      if(total>200*1024*1024)return end(413,'PDF が 200 MB を超えています。');
      parts.push(part);
    }
    const bytes=Buffer.concat(parts);
    if (bytes.subarray(0,5).toString()!=='%PDF-')return end(400,'PDF を作成できません。');
    const result=await new Promise((resolve,reject)=>{
      const child=spawn(launcher,['--save-pdf'],{stdio:['pipe','ignore','ignore']});
      child.once('error',reject);
      child.once('close',resolve);
      child.stdin.on('error',reject);
      child.stdin.end(bytes);
    });
    if(result===2)return end(200,'cancel');
    if(result!==0)throw Error();
    end(200,'saved');
  } catch { end(500,'PDF を保存できません。保存先と空き容量をご確認ください。'); }
  finally {saving=false}
}
const mime={js:'text/javascript',css:'text/css',html:'text/html',png:'image/png'};
const pages=new Map();
for(const name of ['office.html','index.html','app.js','ui.css','icon-16.png','icon-32.png','icon-64.png','icon-80.png']){
  const render=()=>{const data=read(name);
  const meta=(available?'<meta name="tex-service" content="'+token+'">':'')+
      (launcher?'<meta name="font-service" content="'+token+'">':'')+
      (launcher && name==='office.html'?'<meta name="mac-service" content="'+token+'">':'');
  const page=name.endsWith('.html') ? data.toString().replace('</head>',meta+'</head>'):data;
  return page;};
  pages.set('/'+name,{render,type:mime[name.split('.').pop()]});
}
// Both endpoints require the same loopback origin and per-launch nonce as
// local TeX. The webview cannot supply a command, flags, or a font file path.
let listing,shaping=0;
async function fonts(req,end,list){
  if(!list&&shaping>=3)return end(429,'Busy');
  if(!list)shaping++;
  try{
    const chunks=[];
    let total=0;
    for await(const chunk of req){
      if((total+=chunk.length)>128*1024)return end(413,'Request too large');
      chunks.push(chunk);
    }
    function invoke(){
      return new Promise((resolve,reject)=>{
        const child=execFile(launcher,[list?'--list-fonts':'--text-paths'],
          {timeout:12000,maxBuffer:24*1024*1024,encoding:'buffer'},
          (error,data)=>error?reject(error):resolve(data));
        child.stdin.on('error',()=>{});
        child.stdin.end(Buffer.concat(chunks));
      });
    }
    if(list&&!listing)listing=invoke().finally(()=>{listing=null});
    const data=await (list?listing:invoke());
    return end(200,data,'application/json');
  }catch{return end(422,'Font unavailable')}
  finally{if(!list)shaping--}
}
let running=false;
async function handle(req,res){
  const end=(code,body,type='text/plain')=>{
    res.writeHead(code,{'Content-Type':type+(type==='image/png'?'':'; charset=utf-8'),'Cache-Control':type==='image/png'?'private,max-age=3600':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(body);
  };
  const host=req.headers.host;
  if(!['localhost:'+port,'127.0.0.1:'+port].includes(host)) return end(403,'Forbidden');
  const url=req.url.split('?')[0];
  if(req.method==='GET'||req.method==='HEAD'){
    if(url==='/health')return end(200,'SlideMath/2');
    const page=pages.get(url==='/'?'/index.html':url);
    try {return page?end(200,page.render(),page.type):end(404,'Not found')}catch{return end(503,'Unavailable')}
  }
  if (req.method!=='POST')return end(404,'Not found');
  if(req.headers.origin!==(preview?'http':'https')+'://'+host||req.headers['x-slidemath']!==token)return end(403,'Forbidden');
  // A late finish from one presentation must not hide a newer resize.
  if(launcher && url==='/reflow/start'){
    process.stdout.write('+');
    return end(200,String(++resizeId));
  }
  if(launcher && url==='/reflow/stop'){
    if(req.headers['x-reflow-id']===String(resizeId))process.stdout.write('-');
    return end(204,'');
  }
  if(launcher && (url==='/fonts'||url==='/text-paths') && req.headers['content-type']==='application/json')
    return fonts(req,end,url==='/fonts');
  if (launcher && url==='/save-pdf' && req.headers['content-type']==='application/pdf')return savePDF(req,end);
  if (launcher && url==='/activation') {
    if(waiting.size>=30)return end(429,'Too many windows');
    const finish=stamp=>{cleanup();end(200,String(stamp))};
    const timeout=setTimeout(()=>finish(0),23000);
    const cleanup=()=>{
      clearTimeout(timeout);
      if(waiting.delete(finish)&&!waiting.size){
        stopTimer=setTimeout(()=>{if(!waiting.size)process.stdout.write('0')},400);
      }
    };
    clearTimeout(stopTimer);
    if(!waiting.size)process.stdout.write('1');
    waiting.add(finish);
    res.once('close',cleanup);
    return;
  }
  if(url!=='/typeset'||!available||req.headers['content-type']!=='application/json')return end(404,'Not found');
  if(running)return end(409,'組版中です。少し待ってからお試しください。');
  running=true;
  try{
    const parts=[];let total=0;
    for await (const part of req) {
      total+=part.length;
      if(total>40000)return end(413,'数式が長すぎます。');
      parts.push(part);
    }
    const state=JSON.parse(Buffer.concat(parts).toString('utf8'));
    end(200,await typeset(state));
  }catch(e){end(422,e.message?.slice(0,300)||'組版エラー')}
  finally{running=false}
}
const server=preview?http.createServer(handle):https.createServer({
  key:fs.readFileSync(path.join(config,'localhost.key')), cert:fs.readFileSync(path.join(config,'localhost.pem')),
  minVersion:'TLSv1.2'
},handle);
server.requestTimeout=15000;
server.listen(port,'127.0.0.1',()=>{
  if(!launcher)console.log('SlideMath Editor  '+(preview?'http':'https')+'://localhost:'+port+'   '+(available?'XeLaTeX 有効':'ブラウザ組版のみ'));
});
if (process.argv.includes('--menu')) {
  const parent=process.ppid;
  setInterval(()=>{if(process.ppid!==parent)process.exit(0)},4000).unref();
}
