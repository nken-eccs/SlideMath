// Split only at the current TeX level, keeping nested matrices and braced text intact.
export function splitOuter(tex,separator) {
  const parts=[];
  let start=0,groups=0,envs=0;
  const pattern=/\\(?:begin|end)\s*\{[a-zA-Z*]+\}|\\\\|\\[a-zA-Z]+|\\[^\n]|[{}&\n]/g;
  for(const m of tex.matchAll(pattern)) {
    const t=m[0];
    if(t.startsWith('\\begin{')||/^\\begin\s+\{/.test(t))envs++;
    if(t.startsWith('\\end{')||/^\\end\s+\{/.test(t))envs--;
    if(t==='{')groups++;
    if(t==='}')groups--;
    if(groups===0&&envs===0&&t===separator){
      parts.push(tex.slice(start,m.index).trim());start=m.index+t.length;
    }
  }
  parts.push(tex.slice(start).trim());
  return parts;
}
export function normalizeLines(source) {
  let text=source.trim();
  const block=text.match(/^\\begin\{(alignat|align|gather|equation)\*?\}([\s\S]+)\\end\{\1\*?\}$/);
  if (block) {
    if(block[1]==='equation')return block[2].trim();
    const env=block[1]==='align'?'aligned':block[1]==='alignat'?'alignedat':'gathered';
    return '\\begin{'+env+'}'+block[2]+'\\end{'+env+'}';
  }
  let rows=splitOuter(text,'\\\\');
  const aligned=splitOuter(text,'&').length>1;
  if(rows.length<2 && !aligned)return text;
  if(rows.length<2&&aligned) {
    const lines=splitOuter(text,'\n').filter(Boolean);
    if(lines.length>1&&lines.every(line=>splitOuter(line,'&').length>1))rows=lines;
  }
  const env=aligned?'aligned':'gathered';
  return '\\begin{'+env+'}\n'+rows.join(' \\\\\n')+'\n\\end{'+env+'}';
}
export const kinds={
  cases:{title:'場合分け',labels:['値','条件'],prefix:'f(x) = ',rows:[['x^2','x \\ge 0'],['-x','x < 0']]},
  aligned:{title:'位置揃え',labels:['左側','右側（= から入力）'],rows:[['f(x)','= (x+1)^2'],['','= x^2+2x+1']]},
  gathered:{title:'中央揃え',labels:['数式'],rows:[['x + y = 3'],['2x - y = 0']]}
};
export function blockText(kind,prefix,rows) {
  return (prefix.trim()?prefix.trim()+' ':'')+'\\begin{'+kind+'}\n'+rows.map(row=>'  '+row.map(s=>s.trim()).join(' & ')).join(' \\\\\n')+'\n\\end{'+kind+'}';
}
export function parseBlock(tex,kind) {
  const begin='\\begin{'+kind+'}',end='\\end{'+kind+'}';
  const i=tex.indexOf(begin);
  if(i<0||!tex.endsWith(end)||(i>0&&kind!=='cases'))return null;
  const contents=tex.slice(i+begin.length,-end.length);
  if(/\\\\\s*\[/.test(contents))return null;
  const rows=splitOuter(contents,'\\\\').map(r=>splitOuter(r,'&'));
  if(rows.length>40)return null;
  if(kind==='aligned'){
    const width=Math.max(2,...rows.map(r=>r.length));
    if(width>24)return null;
    for(const row of rows)while(row.length<width)row.push('');
  }else if(rows.some(r=>r.length!==kinds[kind].labels.length))return null;
  return {prefix:tex.slice(0,i).trim(),rows};
}
