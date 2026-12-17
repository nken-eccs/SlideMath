import {t,english,labels} from './i18n.js';
import {officeFile} from './office.js';
import {slidesFromPackage} from './pptx.js';
import {searchablePDF} from './pdf.js';

export function exportDialog({mac,dirty,dialog,panel,content,toast}){
  dialog('PDF を書き出す');
  content.innerHTML='<b>PDF に埋め込むテキスト</b><div class="pdfOptions">'+
    '<label><input type="radio" name="pdfMode" value="plain" checked><span>数式テキスト<code>α + x² = √(2)</code></span></label>'+
    '<label><input type="radio" name="pdfMode" value="tex"><span>TeX ソース<code>\\alpha + x^2 = \\sqrt{2}</code></span></label></div>'+
    '<p class="pdfNote">すべてのスライドを書き出します。数式は見た目を変えずに検索・コピーできるようになります。文字に変換できない式には TeX ソースを使います。</p>'+
    '<p class="pdfStatus" role="status"></p><button class="pdfGo">保存先を選ぶ…</button>';
  labels(content);
  const go=content.querySelector('.pdfGo'),status=content.querySelector('.pdfStatus');
  const inputs=content.querySelectorAll('input');
  const note=content.querySelector('.pdfNote');
  const standard=note.textContent;
  for(const input of inputs)input.onchange=()=>{
    note.textContent=input.value==='tex'?t('すべてのスライドの数式を TeX 形式でコピーできるようにします。コメントも含まれるため、共有前に内容をご確認ください。'):standard;
  };
  let running=false;
  const prevent=e=>{if(running)e.preventDefault()};
  panel.addEventListener('cancel',prevent);
  panel.addEventListener('close',()=>panel.removeEventListener('cancel',prevent),{once:true});
  const close=document.getElementById('close');
  if(dirty)status.textContent=t('編集中の内容も書き出すには、先にスライド上の数式を更新してください。');
  if(!mac){
    go.disabled=true;
    status.textContent=t('Mac で SlideMath Editor を起動し、資料を開き直してください。');
  }
  go.onclick=async()=>{
    const mode=content.querySelector('input:checked').value;
    running=close.disabled=go.disabled=true;inputs.forEach(input=>input.disabled=true);
    try {
      status.textContent=t('数式を確認しています…');
      const deck=slidesFromPackage(await officeFile(Office.FileType.Compressed));
      status.textContent=t('PowerPoint から PDF を取得しています…');
      const pdf=await officeFile(Office.FileType.Pdf);
      status.textContent=t('検索用のテキストを埋め込んでいます…');
      const result=await searchablePDF(pdf,deck,mode);
      if(result.bytes.length>200*1024*1024)throw Error('PDF が 200 MB を超えています。');
      status.textContent=t('保存先を選んでください。');
      const response=await fetch('/save-pdf',{method:'POST',headers:{'X-SlideMath':mac,'Content-Type':'application/pdf'},body:result.bytes});
      const outcome=await response.text();
      if(!response.ok)throw Error(outcome);
      status.textContent=t('');
      if(outcome==='saved'){
        panel.close();
        toast(english()?'PDF saved · '+result.pages+' pages · '+result.count+' equations'+(result.fallback?' ('+result.fallback+' as TeX)':''):'PDF を保存しました。'+result.pages+' ページ、数式 '+result.count+' 件'+(result.fallback?'（うち TeX '+result.fallback+' 件）':''),5000);
      }
    } catch(e){status.textContent=t('書き出せませんでした。')+t(e.message||'PowerPoint との接続を確認してください。').slice(0,180)}
    finally {running=close.disabled=go.disabled=false;inputs.forEach(input=>input.disabled=false)}
  };
}
