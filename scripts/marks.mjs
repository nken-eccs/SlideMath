import fs from 'node:fs';
import {Resvg} from '@resvg/resvg-js';

const normal=fs.readFileSync('public/mark.svg','utf8');
const compact=fs.readFileSync('public/mark-small.svg','utf8');
// Choose the stroke weight by the displayed size, including on Retina screens.
export const mark=size=>size<=24?compact:normal;
export const png=(svg,width)=>new Resvg(svg,{
  font:{loadSystemFonts:false},
  fitTo:{mode:'width',value:width}
}).render().asPng();

export function menuTemplate() {
  // NSStatusItem uses only the glyph's alpha channel, never the background.
  const glyph=compact.match(/<path id="integral" [^>]+\/>/)?.[0];
  if(!glyph) throw Error('Missing SlideMath integral glyph');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="8 8 84 84" width="36" height="36">'+
    glyph.replaceAll('="white"','="black"')+'</svg>';
}
