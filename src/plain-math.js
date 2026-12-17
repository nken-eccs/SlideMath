import {unicodeLetters,expandLetters} from './letters.js';
import katex from 'katex';
import {normalizeLines} from './lines.js';
import {unwrap} from './model.js';

function script(value,lower){
  const source='0123456789+-=()'+(lower?'aehijklmnoprstuvx':'in');
  const target=lower?'₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ':'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ';
  return value&&[...value].every(c=>source.includes(c))?[...value].map(c=>target[source.indexOf(c)]).join(''):(lower?'_':'^')+(value.length>1?'('+value+')':value);
}
function linear(el){
  const parts=Array.from(el.children,linear);
  const [a='',b='',c='']=parts;
  const wrap=t=>/^[\p{L}\p{N}]+$/u.test(t)||/^\(.+\)$/.test(t)?t:'('+t+')';
  switch(el.localName){
    case 'semantics':return a;
    case 'mi':case 'mn':return unicodeLetters(el.getAttribute('mathvariant'),el.textContent);
    case 'annotation': case 'mphantom':return '';
    case 'mspace':return ' ';
    case 'mfrac':return wrap(a)+'/'+wrap(b);
    case 'msqrt':return '√('+parts.join('')+')';
    case 'mroot':return script(b,false)+'√('+a+')';
    case 'msup':return a+script(b,false);
    case 'msub':return a+script(b,true);
    case 'msubsup':case 'munderover':return a+script(b,true)+script(c,false);
    case 'mover':return a+(b==='→'?'⃗':b);
    case 'munder':return a+script(b,true);
    case 'mtable':return parts.join(' ; ');
    case 'mtr':return parts.map((s,i)=>(i&&i%2===0?'   ':'')+s).join('');
    default:return parts.length?parts.join(''):el.textContent;
  }
}
export function searchText(tex,mode) {
  const raw=tex.trim().replace(/[\r\n\t]+/g,' ');
  if(mode==='tex')return raw;
  try{
    const markup=katex.renderToString(expandLetters(normalizeLines(unwrap(tex))),{output:'mathml',throwOnError:true,trust:false,maxExpand:600,maxSize:25,strict:'ignore'});
    const math=new DOMParser().parseFromString(markup,'text/html').querySelector('math');
    const text=linear(math).replace(/[\u200b\u2061-\u2064]/g,'').replace(/\s+/g,' ').trim();
    if(text)return text;
  }catch{}
  return null;
}
