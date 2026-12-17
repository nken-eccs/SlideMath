import fs from 'node:fs';
import {mark,menuTemplate,png} from './marks.mjs';

const folder='mac/SlideMath.iconset/';
fs.mkdirSync(folder,{recursive:true});
for(const size of [16,32,128,256,512]){
  const icon=mark(size).replace('viewBox="0 0 100 100"','viewBox="-10 -10 120 120"');
  for(const factor of [1,2]){
    const name='icon_'+size+'x'+size+(factor===2?'@2x':'')+'.png';
    fs.writeFileSync(folder+name,png(icon,size*factor));
  }
}
fs.writeFileSync('SlideMath Editor.app/Contents/Resources/menu.png',png(menuTemplate(),36));
