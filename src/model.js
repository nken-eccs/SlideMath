import {cleanBox} from './text-box.js';
export const FONTS = {
  newcm: 'New Computer Modern', stix2: 'STIX Two Math', fira: 'Fira Math',
  pagella: 'TeX Gyre Pagella', termes: 'TeX Gyre Termes'
};
export const initial = {
  tex: String.raw`\int_{-\infty}^{\infty} e^{-x^2} \,\mathrm{d}x = \sqrt{\pi}`,
  engine:'katex', font: 'newcm', size: 32, color: '#182238', display: true, bold: false,
  upright: false, weight: 0, padding: 4
};
export const swatches = ['#182238','#000000','#64748B','#5146DB','#1665DB','#07866F','#E47516','#D93554','#FFFFFF'];
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const maxLength = 6000;
export function clean(v) {
  if (typeof v?.tex !== 'string' || v.tex.length > maxLength) throw Error('数式データを読み取れません。');
  const out = {...initial,tex:v.tex};
  if (['katex','mathjax','local'].includes(v.engine)) out.engine=v.engine;
  if (Object.hasOwn(FONTS,v.font)) out.font = v.font;
  if (/^#[0-9a-f]{6}$/i.test(v.color)) out.color = v.color.toUpperCase();
  for (const k of ['upright','bold','display']) if (typeof v[k] === 'boolean') out[k] = v[k];
  for (const [k,min,max] of [['size',6,200],['weight',0,35],['padding',0,36]])
    if (Number.isFinite(v[k])) out[k] = clamp(v[k], min, max);
  if(v.box && typeof v.box==='object'){
    out.box=cleanBox(v.box,FONTS);
    out.display=false;
    if(out.engine==='local')out.engine='katex';
  }
  return out;
}
export function unwrap(tex) {
  tex = tex.trim();
  for (const [a,b] of [['$$','$$'],['\\[','\\]'],['\\(','\\)'],['$','$']]) {
    if (tex.startsWith(a) && tex.endsWith(b) && tex.length>=a.length+b.length)
      return tex.slice(a.length,-b.length).trim();
  }
  return tex;
}
// Hex preserves case even on Office hosts that uppercase tag contents.
// This on-slide format is shared with the original release.
const prefix = 'TEXPANE_V1_';
export function encodeTags(state, width, height) {
  const body = JSON.stringify({s:clean(state), w:width, h:height});
  const hex = Array.from(new TextEncoder().encode(body), b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  return Object.fromEntries(hex.match(/.{1,220}/g).map((chunk,i)=>[prefix+i,chunk]));
}
export function decodeTags(items) {
  const chunks = items.filter(t=>t.key.toUpperCase().startsWith(prefix))
    .sort((a,b)=>Number(a.key.slice(prefix.length))-Number(b.key.slice(prefix.length)));
  if (!chunks.length || chunks.length>450 || chunks.some((t,i)=>t.key.toUpperCase()!==prefix+i)) return null;
  const hex = chunks.map(t=>t.value).join('');
  if (!/^(?:[A-Fa-f0-9]{2})+$/.test(hex) || hex.length>99000) return null;
  try {
    const payload=JSON.parse(decodeURIComponent(hex.replace(/../g,b=>'%'+b)));
    if (![payload.w,payload.h].every(n=>Number.isFinite(n) && n>0)) return null;
    return {state:clean(payload.s),width:payload.w,height:payload.h,token:hex};
  } catch {return null}
}
export const palettes = {
  '基本': [
    ['分数','\\frac{a}{b}'],['上付き','x^{n}'],['下付き','x_{i}'],['平方根','\\sqrt{x}'],['総和','\\sum_{i=1}^{n}'],['積分','\\int_{a}^{b}'],
    ['極限','\\lim_{x\\to 0}'],['総乗','\\prod_{i=1}^{n}'],['偏微分','\\partial '],['無限大','\\infty '],['プラスマイナス','\\pm '],['不等号','\\neq ']
  ],
  'ギリシャ文字': 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega varepsilon varphi vartheta varrho'.split(' ').map(s=>[s,'\\'+s+' ']),
  '演算子': 'times div cdot approx equiv propto leq geq ll gg sim simeq nabla int iint oint forall exists in notin subset supset subseteq supseteq cap cup emptyset perp parallel oplus otimes to rightarrow Rightarrow leftrightarrow Leftrightarrow'.split(' ').map(s=>[s,'\\'+s+' ']),
  '構造': [
    ['丸括弧','\\left(x\\right)'],['角括弧','\\left[x\\right]'],['波括弧','\\left\\{x\\right\\}'],['絶対値','\\left|x\\right|'],['ノルム','\\lVert x\\rVert'],['二項係数','\\binom{n}{k}'],
    ['行列','\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}'],['角括弧の行列','\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}'],['行列式','\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}'],['ベクトル','\\vec{x}'],['ハット','\\hat{x}'],['平均','\\bar{x}'],
    ['上線','\\overline{AB}'],['点','\\dot{x}'],['二階微分','\\ddot{x}'],['n乗根','\\sqrt[n]{x}'],['実数','\\mathbb{R}'],['筆記体','\\mathcal{L}']
  ]
};
// Each snippet's first editable part becomes the current selection.
export function snippet(tex) {
  const alphabet=tex.match(/^\\(?:mathbb|mathcal|mathscr|mathfrak|mathsf|mathtt)\{([A-Za-z0-9])\}$/);
  if(alphabet)return [tex.length-2,tex.length-1];
  const first = {
    '\\frac{a}{b}':'a', 'x^{n}':'x', 'x_{i}':'x', '\\sqrt{x}':'x', '\\sum_{i=1}^{n}':'i=1',
    '\\int_{a}^{b}':'a', '\\lim_{x\\to 0}':'x','\\prod_{i=1}^{n}':'i=1','\\binom{n}{k}':'n',
    '\\overline{AB}':'AB'
  }[tex] ?? (tex.includes('matrix}')?'a':tex.match(/(?:^|[^a-zA-Z])x(?![a-zA-Z])/)?'x':null);
  if (!first) return null;
  const offset = tex.indexOf(first,tex.includes('matrix}')?tex.indexOf('}')+1:tex.startsWith('\\frac')?6:0);
  return [offset,offset+first.length];
}
const t=String.raw;
export const templates = [
  ['ガウス積分',initial.tex],['二次方程式の解',t`x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}`],
  ['オイラーの等式',t`e^{i\pi}+1=0`],['ピタゴラスの定理',t`a^2+b^2=c^2`],
  ['二項定理',t`(x+y)^n=\sum_{k=0}^{n}\binom{n}{k}x^{n-k}y^k`],
  ['テイラー展開',t`f(x)=\sum_{n=0}^{\infty}\frac{f^{(n)}(a)}{n!}(x-a)^n`],
  ['フーリエ変換',t`\hat{f}(\xi)=\int_{-\infty}^{\infty}f(x)e^{-2\pi i x\xi} \,\mathrm{d}x`],
  ['正規分布',t`p(x)=\frac{1}{\sqrt{2\pi\sigma^2}}e^{-\frac{(x-\mu)^2}{2\sigma^2}}`],
  ['ベイズの定理',t`P(A\mid B)=\frac{P(B\mid A)P(A)}{P(B)}`],
  ['回転行列',t`R(\theta)=\begin{pmatrix}\cos\theta&-\sin\theta\\ \sin\theta&\cos\theta\end{pmatrix}`],
  ['固有値方程式',t`A\mathbf{v}=\lambda\mathbf{v}`],
  ['場合分け',t`|x|=\begin{cases}x&x\geq 0\\-x&x<0\end{cases}`],
  ['式の展開',t`\begin{aligned} f(x)&=(x+1)^2\\ &=x^2+2x+1 \end{aligned}`],
  ['等号を2か所で揃える',t`\begin{aligned} x &= a+b & u &= 2a \\ y_1 &= c & v_2 &= c+d \end{aligned}`],
  ['質量とエネルギー',t`E=mc^2`],
  ['シュレーディンガー方程式',t`i\hbar\frac{\partial}{\partial t}\Psi=\hat{H}\Psi`],
  ['波動方程式',t`\frac{\partial^2 u}{\partial t^2}=c^2\nabla^2u`],
  ['マクスウェル方程式',t`\begin{aligned}\nabla\cdot\mathbf{E}&=\frac{\rho}{\varepsilon_0}\\\nabla\cdot\mathbf{B}&=0\\\nabla\times\mathbf{E}&=-\frac{\partial\mathbf{B}}{\partial t}\\\nabla\times\mathbf{B}&=\mu_0\mathbf{J}+\mu_0\varepsilon_0\frac{\partial\mathbf{E}}{\partial t}\end{aligned}`],
  ['ブラケット',t`\langle\psi|\hat{A}|\psi\rangle`]
];
