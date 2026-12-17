import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
const manifest='58116fd2-8d8c-4ea9-aa99-5e8ee345a24b';
const version='1.1.0.0';
const ns='http://schemas.microsoft.com/office/webextensions/webextension/2010/11';
const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const uri='{0858819E-0033-43BF-8937-05EC82904868}';
const notSupported='以前のバージョンの SlideMath で数式を挿入した .pptx ファイルを選んでください。';
const metadata=/^ppt\/webextensions\/webextension\d+\.xml$/i;

// Unpack only the Office add-in metadata during compatibility checks.
// The current presentation is never rewritten by this module.
function lookup(bytes){
  let total=0;
  const matches=[];
  const entries=unzipSync(bytes,{filter:item=>{
    if(!metadata.test(item.name))return false;
    total+=item.originalSize;
    if(total>4*1024*1024)throw Error(notSupported);
    return true;
  }});
  for(const [path,data] of Object.entries(entries)){
    const text=strFromU8(data);
    if(/<!DOCTYPE/i.test(text))throw Error(notSupported);
    const doc=new DOMParser().parseFromString(text,'application/xml');
    const root=doc.documentElement;
    if(root.localName!=='webextension'||root.namespaceURI!==ns)continue;
    const ref=Array.from(root.children).find(el=>el.namespaceURI===ns&&el.localName==='reference');
    if(ref?.getAttribute('id')?.toLowerCase()===manifest&&ref.getAttribute('store')==='developer'&&ref.getAttribute('storeType')==='Registry')
      matches.push({path,doc,root,ref});
  }
  return matches;
}
export function needsMigration(bytes){
  return lookup(bytes).some(({ref})=>ref.getAttribute('version')!==version);
}
// Used only on an explicit file selection in the browser. Change the existing
// SlideMath registration. Do not introduce add-ins into unrelated documents.
export function startupCopy(bytes){
  const matches=lookup(bytes);
  if(matches.length!==1)throw Error(notSupported);
  const [{path,doc,root,ref}]=matches;
  if(!/^1\.0\.\d+\.\d+$/.test(ref.getAttribute('version')))throw Error(notSupported);
  const seen=new Set();
  let total=0;
  const files=unzipSync(bytes,{filter:entry=>{
    total+=entry.originalSize;
    if(total>256*1024*1024 || seen.size>30000 || seen.has(entry.name) ||
       /(^\/|\\|(?:^|\/)\.\.(?:\/|$)|^_xmlsignatures\/|vbaProject\.bin$)/i.test(entry.name))throw Error(notSupported);
    seen.add(entry.name);
    return true;
  }});
  if(!files['ppt/presentation.xml'] || !files['[Content_Types].xml'] ||
     !strFromU8(files['[Content_Types].xml']).includes('presentationml.presentation.main+xml'))throw Error(notSupported);
  ref.setAttribute('version',version);
  function child(parent,namespace,name){
    const existing=Array.from(parent.children).find(el=>el.localName===name.split(':')[1]&&el.namespaceURI===namespace);
    return existing||parent.appendChild(doc.createElementNS(namespace,name));
  }
  const list=child(root,ns,'we:extLst');
  let extension=Array.from(list.children).find(el=>el.namespaceURI===drawing&&el.getAttribute('uri')===uri);
  if(!extension){
    extension=list.appendChild(doc.createElementNS(drawing,'a:ext'));
    extension.setAttribute('uri',uri);
  }
  const app=child(extension,ns,'we:backgroundApp');
  app.setAttribute('state','1');
  app.setAttribute('runtimeId','Pane.Url');
  for(const prop of root.getElementsByTagNameNS(ns,'property')){
    if(prop.getAttribute('name')==='sm.manualLaunch')prop.setAttribute('value','false');
  }
  files[path]=strToU8(new XMLSerializer().serializeToString(doc));
  return zipSync(files,{level:1});
}
