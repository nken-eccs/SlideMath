import {test} from 'node:test';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {bundle} from '../scripts/bundle.mjs';
import {PDFDocument,rgb} from 'pdf-lib';
import {encodeTags,initial} from '../src/model.js';
import {zipSync,strToU8} from 'fflate';
import {execFileSync} from 'node:child_process';
function fixture() {
  const files={};
  function add(path,str){files['ppt/'+path]=strToU8(str)}
  const ns='xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  add('presentation.xml','<pres '+ns+'><sldIdLst><sldId id="1" r:id="rId9"/><sldId id="2" r:id="rId8"/></sldIdLst><sldSz cx="960" cy="540"/></pres>');
  add('_rels/presentation.xml.rels','<Relationships><Relationship Id="rId9" Type="example/slide" Target="slides/slide2.xml"/><Relationship Id="rId8" Type="example/slide" Target="slides/slide1.xml"/></Relationships>');
  add('slides/slide1.xml','<sld show="0"><cSld><spTree/></cSld></sld>');
  function picture(id,y,hidden='0'){
    return '<pic><nvPicPr><cNvPr hidden="'+hidden+'"/><nvPr><custDataLst><tags r:id="rId'+id+'"/></custDataLst></nvPr></nvPicPr><spPr><xfrm><off x="30" y="'+y+'"/><ext cx="260" cy="42"/></xfrm></spPr></pic>';
  }
  add('slides/slide2.xml','<sld '+ns+'><cSld><spTree>'+picture(1,40)+picture(2,120)+picture(3,220)+picture(1,250,'1')+'<grpSp><grpSpPr><xfrm><off x="500" y="200"/><ext cx="320" cy="140"/><chOff x="0" y="0"/><chExt cx="640" cy="280"/></xfrm></grpSpPr>'+picture(2,160)+'</grpSp></spTree></cSld></sld>');
  add('slides/_rels/slide2.xml.rels','<Relationships>'+[1,2,3].map(i=>'<Relationship Id="rId'+i+'" Type="test/tags" Target="../tags/tag'+i+'.xml"/>').join('')+'</Relationships>');
  [String.raw`\alpha + x^2 = \sqrt{2}`,String.raw`\text{試験} + 42 + \mathbb{R} + \mathcal{L} + \mathfrak{g} + \mathbb{1}`,String.raw`\begin{aligned}x&=1&u&=2\\y&=3&v&=4\end{aligned}`].forEach((tex,i)=>{
    const tags=encodeTags({...initial,tex},260,42);
    add('tags/tag'+(i+1)+'.xml','<tagLst>'+Object.entries(tags).map(([k,v])=>'<tag name="'+k+'" val="'+v+'"/>').join('')+'</tagLst>');
  });
  return zipSync(files);
}
test('PDF search layer uses slide IDs, handles groups, hidden slides and Unicode',async t=>{
 const browser=await chromium.launch();
 const out='tests/.pdf-bundle.js';
 try{
  const page=await browser.newPage();
  await bundle('tests/pdf-entry.js',out);await page.addScriptTag({path:out});
  const pdf=await PDFDocument.create(),p=pdf.addPage([960,540]);
  p.drawRectangle({x:25,y:170,width:520,height:340,color:rgb(.92,.94,.98)});
  p.drawText('Presentation',{x:42,y:440,size:25});
  const bytes=await pdf.save();
  const sample=process.env.SLIDEMATH_PPTX;
  if(sample){
    const extra=await page.evaluate(d=>window.pdfTest.slidesFromPackage(Uint8Array.from(d)),[...await fs.readFile(sample)]);
    assert.equal(extra.slides[0].formulas.length,2);t.diagnostic(JSON.stringify(extra));
  }
  for(const mode of ['plain','tex']){
   const result=await page.evaluate(async([data,slide,mode])=>{
    const {slidesFromPackage,searchablePDF}=window.pdfTest;
    const deck=slidesFromPackage(new Uint8Array(slide));
    const out=await searchablePDF(new Uint8Array(data),deck,mode);
    return {deck,count:out.count,fallback:out.fallback,bytes:Array.from(out.bytes)};
   },[[...bytes],[...fixture()],mode]);
   assert.equal(result.count,4);
   assert.equal(result.fallback,0);
   assert.equal(result.deck.slides[0].formulas[3].cx,580);
   const data=Buffer.from(result.bytes);
   const reopened=await PDFDocument.load(data);
   assert.equal(reopened.getPageCount(),1);
   if(process.env.SLIDEMATH_PDF){
      const dir='build/test-pdfs';await fs.mkdir(dir,{recursive:true});
      await fs.writeFile(dir+'/base.pdf',bytes);await fs.writeFile(dir+'/'+mode+'.pdf',data);
      const text=execFileSync('pdftotext',['-raw','-','-'],{input:data,encoding:'utf8'});
      t.diagnostic(text);
      assert(text.includes('試験'));
      if(mode==='plain')assert(text.includes('ℝ+ℒ+𝔤+𝟙'));
      assert(text.includes(mode==='plain'?'α+x²=√(2)':String.raw`\alpha + x^2 = \sqrt{2}`));
      const render=b=>execFileSync('pdftoppm',['-singlefile','-png','-r','72','-'],{input:b});
      assert(render(data).equals(render(bytes)));
   }
  }
 }finally{await browser.close();await fs.rm(out,{force:true})}
});
