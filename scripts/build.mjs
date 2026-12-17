import fs from 'node:fs';
import {mark,png} from './marks.mjs';
import {bundle} from './bundle.mjs';
const read=f=>fs.readFileSync(f,'utf8');
fs.mkdirSync('dist',{recursive:true});
await bundle('src/app.js','dist/app.js');
for(const width of [16,32,64,80])fs.writeFileSync('dist/icon-'+width+'.png',png(mark(width),width));
const katex=read('node_modules/katex/dist/katex.min.css').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^;}]+/g,(_,font)=>
  'src:url(data:font/woff2;base64,'+fs.readFileSync('node_modules/katex/dist/'+font,'base64')+') format("woff2")');
if(katex.includes('url(fonts/')) throw Error('Font embed failed');
const css=katex+'\n'+read('src/ui.css');
const html=read('public/index.html').replace(/mark(-small)?\.svg/g,(_,small)=>
  'data:image/svg+xml,'+encodeURIComponent(mark(small?23:30)));
fs.writeFileSync('dist/ui.css',css);
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/office.html',html.replace('<!--office-->','<script data-office src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js"></script>'));
if(process.argv.includes('--offline')) {
  const js=read('dist/app.js').replace(/<\/script/gi,'<\\/script');
  fs.writeFileSync('SlideMath-Editor.html',html.replace('<link rel="stylesheet" href="ui.css">',()=>'<style>'+css+'</style>').replace('<script src="app.js"></script>',()=>'<script>'+js+'\n//# sourceURL=SlideMath-Editor.js\n</script>'));
}
