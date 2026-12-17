import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {mkdtemp,writeFile,rm,readFile,stat} from 'node:fs/promises';
import {clean,unwrap} from './src/model.js';

const exec = promisify(execFile);
const bin='/Library/TeX/texbin/';
const fonts={newcm:'NewCMMath-Regular.otf',stix2:'STIXTwoMath-Regular.otf',fira:'FiraMath-Regular.otf',
  pagella:'texgyrepagella-math.otf',termes:'texgyretermes-math.otf'};
export const available=process.platform==='darwin' && ['/usr/bin/sandbox-exec',bin+'xelatex',bin+'dvisvgm'].every(f=>existsSync(f));
const environments=new Set('aligned alignedat gathered matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix smallmatrix array cases split'.split(' '));
const commands=new Set(`begin end frac dfrac tfrac cfrac sqrt binom dbinom tbinom overset underset stackrel substack atop over choose
  mathbf mathrm mathsf mathit mathtt mathcal mathbb mathfrak mathscr mathnormal mathop mathbin mathrel mathord mathpunct mathopen mathclose boldsymbol bm symbf symup symit symbfup symbfit symbb symsf symcal symfrak
  text textrm textit textbf textsf texttt operatorname hbox mbox rm it bf sf cal displaystyle textstyle scriptstyle scriptscriptstyle
  left right middle big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr bigm Bigm biggm Biggm
  overline underline hat widehat tilde widetilde dot ddot dddot ddddot bar acute grave check breve vec overrightarrow overleftarrow overleftrightarrow overbrace underbrace boxed
  phantom hphantom vphantom smash quad qquad enspace thinspace negative thinspace medspace thickspace limits nolimits displaylimits
  alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa varkappa lambda mu nu xi omicron pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega
  Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega
  sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth exp log ln lg max min gcd lcm inf sup lim liminf limsup arg det dim hom ker deg Pr mod bmod pmod pod
  sum prod coprod int iint iiint iiiint idotsint oint oiint oiiint bigcup bigcap bigvee bigwedge bigoplus bigotimes bigodot biguplus bigsqcup
  partial nabla infty Re Im hbar ell imath jmath aleph emptyset varnothing angle triangle square Box Diamond diamond circ star ast bullet cdot cdotp times div pm mp oplus ominus otimes oslash odot dagger ddagger perp parallel propto
  neq ne leq le geq ge leqslant geqslant ll gg approx sim simeq equiv congruent cong asymp doteq not lesssim gtrsim prec succ preceq succeq
  forall exists nexists neg lnot in notin ni subset supset subseteq supseteq subsetneq supsetneq cup cap sqcup sqcap vee wedge land lor setminus complement mid
  to mapsto gets rightarrow leftarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow longrightarrow longleftarrow longleftrightarrow Longrightarrow Longleftarrow Longleftrightarrow implies iff uparrow downarrow updownarrow Uparrow Downarrow xrightarrow xleftarrow
  lvert rvert lVert rVert vert Vert langle rangle lceil rceil lfloor rfloor lbrace rbrace lbrack rbrack backslash
  dots ldots cdots vdots ddots dotsb dotsc dotsi dotsm therefore because prime colon hline cr top bot models vdash
  color textcolor abs norm dv pdv dd bra ket braket expval qty comm anticommutator tr Tr grad curl div laplacian vb va vu R C N Z`.split(/\s+/));
export function validate(source) {
  if (!source || source.length>6000 || /\^\^|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f#%]/u.test(source.replace(/\\[%#]/g,'')))
    throw Error('数式の長さ、コメント、特殊文字を確認してください。');
  for (const m of source.matchAll(/\\([a-zA-Z]+|[\s\S]|$)/g)) {
    const name=m[1];
    if (!name || !(commands.has(name)|| (name.length===1 && '\\{}|,;:! %#$&_'.includes(name))))
      throw Error('ローカル組版に使えないコマンドです。 '+m[0]);
    if (name==='begin'||name==='end') {
      const env=source.slice(m.index+m[0].length).match(/^\s*\{([a-zA-Z]+)\}/)?.[1];
      if (!environments.has(env)) throw Error('この環境はローカル組版に使えません。');
    }
  }
}
function documentText(state) {
  let math=unwrap(state.tex);
  validate(math);
  if (state.upright) math='\\mathrm{'+math+'}';
  if (state.bold) math='\\boldsymbol{'+math+'}';
  const cjk=/[\u3000-\u9FFF\uFF00-\uFFEF]/u.test(math);
  return String.raw`\documentclass[10pt]{article}
\usepackage{amsmath,mathtools,xcolor,unicode-math,physics}
\setmathfont{${fonts[state.font]}}
${cjk?'\\usepackage{xeCJK}\\setCJKmainfont{HaranoAjiMincho-Regular.otf}':''}
\providecommand{\bm}[1]{\boldsymbol{#1}}
\newcommand{\R}{\mathbb{R}}\newcommand{\C}{\mathbb{C}}\newcommand{\N}{\mathbb{N}}\newcommand{\Z}{\mathbb{Z}}
\pagestyle{empty}
\begin{document}
\noindent\hbox{$${state.display?'\\displaystyle':'\\textstyle'} ${math}$}
\end{document}
`;
}
function profile(dir) {
  return `(version 1)
(deny default)
(import "system.sb")
(allow file-map-executable (subpath "/usr/local/texlive"))
(allow process-exec (subpath "/usr/local/texlive"))
(allow sysctl-read file-read-metadata)
(allow mach-lookup (global-name "com.apple.FontObjectsServer") (global-name "com.apple.system.logger"))
(allow file-read* (subpath "/System") (subpath "/Library/Fonts") (subpath "/Library/TeX")
 (subpath "/usr/lib") (subpath "/usr/share") (subpath "/usr/local/texlive")
 (subpath "/private/etc") (subpath "/private/var/db/timezone") (subpath "/dev"))
(allow file-read* file-write* (subpath "${dir}") (literal "/dev/null"))`;
}
export async function typeset(input) {
  if (!available) throw Error('この Mac に XeLaTeX と dvisvgm がインストールされているか確認してください。');
  const state=clean(input), source=documentText(state);
  const dir=await mkdtemp('/private/tmp/slidemath-');
  const env={PATH:bin+':/usr/bin:/bin',HOME:dir,TEXMFHOME:dir,TEXMFVAR:dir,TEXMFCONFIG:dir,
    TMPDIR:dir,openin_any:'p',openout_any:'p',shell_escape:'f',LC_ALL:'C',TZ:'UTC'};
  const run=(name,args)=>exec('/usr/bin/sandbox-exec',['-p',profile(dir),bin+name,...args],
    {timeout:12000,killSignal:'SIGKILL',maxBuffer:1024*1024,cwd:dir,env});
  try {
    await writeFile(dir+'/eq.tex',source);
    const {stdout}=await run('xelatex',['-no-pdf','-no-shell-escape','-halt-on-error','-interaction=nonstopmode','eq.tex']);
    if (/Missing character:/.test(stdout)) throw Error('このフォントに含まれない文字があります。');
    if ((await stat(dir+'/eq.xdv')).size>1500000) throw Error('数式が大きすぎます。');
    await run('dvisvgm',['--no-specials=dvisvgm,html,pdf,em,tpic,bgcolor,papersize','--no-mktexmf',
      '--no-fonts=1','--no-styles','--exact-bbox','--precision=4','--output=eq.svg','eq.xdv']);
    if ((await stat(dir+'/eq.svg')).size>4000000) throw Error('数式が大きすぎます。');
    const svg=await readFile(dir+'/eq.svg','utf8');
    if (!svg.includes('<path') || /<(?:use|script|image|foreignObject|text)\b/i.test(svg)) throw Error('輪郭の変換に失敗しました。');
    return svg;
  } catch(e) {
    if (e.cmd) {
      if(process.env.SLIDEMATH_TEST) console.error(e.signal,e.code,e.stderr,e.stdout?.slice(-1400));
      const msg=e.stdout?.match(/^! (.{1,140})/m)?.[1];
      throw Error(e.killed?'組版に時間がかかりすぎました。':'XeLaTeX で組版できません。'+(msg||'TeX Live の設定を確認してください。'));
    }
    throw e;
  } finally {await rm(dir,{recursive:true,force:true})}
}
