import {PDFDocument,PDFString,PDFHexString,TextRenderingMode,pushGraphicsState,popGraphicsState,beginText,endText,setTextRenderingMode,setTextMatrix,setFontAndSize,showText} from 'pdf-lib';
import {parse} from 'opentype.js';
import {ttfs} from 'tex-fonts';
import {splitText} from './text-box.js';
import {searchText} from './plain-math.js';

const hex=n=>n.toString(16).padStart(4,'0').toUpperCase();
// CID widths determine the selectable area. ToUnicode maps each code back to
// its exact scalar, including non-Latin text regardless of the installed fonts.
function invisibleFont(ctx,texts) {
  const chars=Array.from(new Set(texts.flatMap(t=>Array.from(t))));
  if(chars.length>65534)throw Error('使用している文字の種類が多いため、PDF に埋め込めません。');
  const codes=new Map(chars.map((c,i)=>[c,hex(i+1)]));
  const raw=Uint8Array.from(atob(ttfs['KaTeX_Typewriter-Regular']),c=>c.charCodeAt(0));
  const font=parse(raw.buffer);
  const gids=new DataView(new ArrayBuffer((chars.length+1)*2));
  const rows=chars.map((c,i)=>{
    gids.setUint16(2*(i+1),font.charToGlyphIndex(c)||font.charToGlyphIndex('?'));
    return '<'+codes.get(c)+'> <'+PDFHexString.fromText(c).asString().slice(4)+'>';
  });
  const cmap=['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /SlideMath-UCS def','/CMapType 2 def','1 begincodespacerange','<0000> <FFFF>','endcodespacerange'];
  for(let i=0;i<rows.length;i+=96) {
    const chunk=rows.slice(i,i+96);
    cmap.push(chunk.length+' beginbfchar',...chunk,'endbfchar');
  }
  cmap.push('endcmap','CMapName currentdict /CMap defineresource pop','end','end');
  const stream=(bytes,dict)=>ctx.register(ctx.flateStream(bytes,dict));
  const name='KaTeX_Typewriter-Regular';
  const descriptor=ctx.register(ctx.obj({Type:'FontDescriptor',FontName:name,Flags:5,
    FontBBox:[-40,-250,800,850],ItalicAngle:0,Ascent:800,Descent:-200,CapHeight:680,StemV:80,
    FontFile2:stream(raw,{Length1:raw.length})}));
  const cid=ctx.register(ctx.obj({Type:'Font',Subtype:'CIDFontType2',BaseFont:name,FontDescriptor:descriptor,DW:525,
    CIDSystemInfo:{Registry:PDFString.of('Adobe'),Ordering:PDFString.of('Identity'),Supplement:0},
    CIDToGIDMap:stream(new Uint8Array(gids.buffer))}));
  const ref=ctx.register(ctx.obj({Type:'Font',Subtype:'Type0',BaseFont:name,Encoding:'Identity-H',DescendantFonts:[cid],ToUnicode:stream(cmap.join('\n'))}));
  return {ref,encode:s=>PDFHexString.of(Array.from(s,c=>codes.get(c)).join(''))};
}

export async function searchablePDF(input,deck,mode='plain'){
  const pdf=await PDFDocument.load(input,{updateMetadata:false});
  const pages=pdf.getPages();
  let slides=deck.slides;
  if(slides.length!==pages.length)slides=slides.filter(s=>!s.hidden);
  if(slides.length!==pages.length)throw Error('PDF のページ数とスライド数が合いません。非表示スライドや印刷設定をご確認ください。');
  const jobs=[];
  let fallback=0;
  slides.forEach((slide,i)=>{
    const page=pages[i],box=page.getCropBox();
    const sx=box.width/deck.width,sy=box.height/deck.height;
    if(slide.formulas.length && (Math.abs(sx/sy-1)>0.015||page.getRotation().angle%360!==0))
      throw Error('スライドと PDF の向きや縦横比が異なります。');
    for(const f of slide.formulas){
      let text;
      if(f.mixed&&mode!=='tex'){
        text=splitText(f.tex,true).map(run=>run.tex!=null?(searchText(run.tex,mode)||run.tex):run.text).join('').replace(/[\n\r\t]+/g,' ');
      }else text=searchText(f.tex,mode);
      if(!text){text=searchText(f.tex,'tex');fallback++}
      if(text)jobs.push({page,text,cx:box.x+f.cx*sx,cy:box.y+box.height-f.cy*sy,w:f.width*sx,h:f.height*sy,angle:-f.rotation});
    }
  });
  if(!jobs.length)throw Error('書き出すスライドに SlideMath の数式がありません。先にスライドに数式を挿入してください。');
  const font=invisibleFont(pdf.context,jobs.map(j=>j.text));
  const names=new Map();
  for(const {page,text,cx,cy,w,h,angle} of jobs) {
    if(!names.has(page))names.set(page,page.node.newFontDictionary('SlideMath',font.ref));
    const length=Array.from(text).length;
    const height=Math.max(.1,Math.min(h*.86,w/length*2.25,64));
    const scale=w*.96/(length*.525*height);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const x=cx-.48*w*cos+.30*height*sin,y=cy-.48*w*sin-.30*height*cos;
    page.pushOperators(pushGraphicsState(),beginText(),setFontAndSize(names.get(page),height),
      setTextRenderingMode(TextRenderingMode.Invisible),setTextMatrix(scale*cos,scale*sin,-sin,cos,x,y),
      showText(font.encode(text)),endText(),popGraphicsState());
  }
  return {bytes:await pdf.save({useObjectStreams:false,updateFieldAppearances:false}),count:jobs.length,fallback,pages:pages.length};
}
