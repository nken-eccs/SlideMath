// The palette always inserts portable TeX. No dependence on Mac input
// sources or preinstalled mathematical Unicode fonts.
export const ranges={upper:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',lower:'abcdefghijklmnopqrstuvwxyz',digits:'0123456789'};
export const families={
  mathbb:{name:'黒板文字',example:'R',groups:['upper','lower','digits']},
  mathcal:{name:'カリグラフィー',example:'L',groups:['upper']},
  mathscr:{name:'スクリプト',example:'F',groups:['upper','lower']},
  mathfrak:{name:'フラクトゥール',example:'g',groups:['upper','lower']},
  mathsf:{name:'サンセリフ',example:'A',groups:['upper','lower','digits']},
  mathtt:{name:'等幅',example:'x',groups:['upper','lower','digits']}
};
export const letterTeX=(command,letter=families[command].example)=>'\\'+command+'{'+letter+'}';

// When changing the style of one already-styled run, replace the outer
// command. Never discard operators or neighboring groups in a selection.
export function styleRun(command,source){
  const wrapped=source.match(/^\\(mathbb|mathcal|mathscr|mathfrak|mathsf|mathtt)\{([a-zA-Z0-9]+)\}$/);
  return letterTeX(command,wrapped?wrapped[2]:source);
}

// PDF search and copy use mathematical Unicode instead of dropping a style
// that can change the meaning of a symbol (R vs the set of real numbers).
const variants={
  'double-struck':[0x1d538,0x1d552,0x1d7d8,{C:'ℂ',H:'ℍ',N:'ℕ',P:'ℙ',Q:'ℚ',R:'ℝ',Z:'ℤ'}],
  'script':[0x1d49c,0x1d4b6,null,{B:'ℬ',E:'ℰ',F:'ℱ',H:'ℋ',I:'ℐ',L:'ℒ',M:'ℳ',R:'ℛ',e:'ℯ',g:'ℊ',o:'ℴ'}],
  'fraktur':[0x1d504,0x1d51e,null,{C:'ℭ',H:'ℌ',I:'ℑ',R:'ℜ',Z:'ℨ'}],
  'sans-serif':[0x1d5a0,0x1d5ba,0x1d7e2],
  'monospace':[0x1d670,0x1d68a,0x1d7f6]
};
export function unicodeLetters(variant,value){
  if(!Object.hasOwn(variants,variant))return value;
  const [upper,lower,digits,exceptions]=variants[variant];
  return value.replace(/[a-zA-Z0-9]/g,c=>{
    if(exceptions?.[c])return exceptions[c];
    const code=c.charCodeAt(0);
    if(code>=97)return String.fromCodePoint(lower+code-97);
    if(code>=65)return String.fromCodePoint(upper+code-65);
    return digits?String.fromCodePoint(digits+code-48):c;
  });
}

// Accept math symbols pasted from other editors, while keeping the user's
// original source unchanged in the editor, PowerPoint tags and TeX export.
const symbols=new Map();
for(const [style,variant] of Object.entries({mathbb:'double-struck',mathscr:'script',mathfrak:'fraktur',mathsf:'sans-serif',mathtt:'monospace'})){
  for(const group of families[style].groups)for(const letter of ranges[group]){
    symbols.set(unicodeLetters(variant,letter),letterTeX(style,letter));
  }
}
export function expandLetters(tex){
  return tex.replace(/\\(?:text|textrm|textsf|textbf|textit|texttt|mbox|operatorname)\s*\{[^{}]*\}|[\u2100-\u214f\u{1d400}-\u{1d7ff}]/gu,c=>symbols.get(c)??c);
}
