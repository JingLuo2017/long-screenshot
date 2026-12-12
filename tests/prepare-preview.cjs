/* Local synthetic fixtures only; never includes a user recording. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist');fs.mkdirSync(dist,{recursive:true});fs.mkdirSync(path.join(root,'.openai'),{recursive:true});
if(!fs.existsSync(path.join(root,'.openai/hosting.json')))fs.writeFileSync(path.join(root,'.openai/hosting.json'),JSON.stringify({static:{directory:'dist'}}));
for(const file of fs.readdirSync(root))if(/\.(js|css|html|json|png|webmanifest)$/.test(file))fs.copyFileSync(path.join(root,file),path.join(dist,file));
fs.mkdirSync(path.join(dist,'assets'),{recursive:true});
fs.copyFileSync(path.join(root,'assets/lake.webp'),path.join(dist,'assets/lake.webp'));
const fixture=`<script>(async()=>{const c=document.createElement('canvas');c.width=750;c.height=1800;const x=c.getContext('2d');x.fillStyle='#d93025';x.fillRect(0,0,375,600);x.fillStyle='#2255c7';x.fillRect(375,0,375,600);x.fillStyle='#123456';x.fillRect(0,600,750,600);x.fillStyle='#15803d';x.fillRect(0,1200,750,600);const blob=await new Promise(r=>c.toBlob(r));outputFile=new File([blob],'qa.png',{type:'image/png'});$('result').src=URL.createObjectURL(blob);watermarkEditor.setBase(blob);$('output').hidden=false;imageViewer.reset();qaFlow.show(3);window.qaShowStep=step=>qaFlow.show(step);if(document.getElementById('gesture-results')){await $('result').decode();const test=document.createElement('script');test.src='./gestures-browser.js';document.body.append(test);}})();</script>`;
const qa=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('ScrollshotFlow.mount({','const qaFlow=ScrollshotFlow.mount({').replace('</body>',fixture+'</body>');
fs.writeFileSync(path.join(dist,'qa.html'),qa);fs.copyFileSync(path.join(__dirname,'color-browser.js'),path.join(dist,'color-browser.js'));
fs.writeFileSync(path.join(dist,'check.html'),qa.replace('</body>','<script src="./color-browser.js"></script></body>'));
fs.copyFileSync(path.join(__dirname,'gestures-browser.js'),path.join(dist,'gestures-browser.js'));
fs.writeFileSync(path.join(dist,'gestures.html'),qa.replace('<main','<div id="gesture-results" style="position:fixed;top:0;right:0;z-index:100;background:white;padding:6px">Checking…</div><main'));
fs.writeFileSync(path.join(dist,'mobile.html'),`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mobile QA</title><style>body{margin:0;background:#ccd9ef}iframe{display:block;border:0}</style><script>const params=new URLSearchParams(location.search);document.write('<iframe title="iPhone preview" src="qa.html" width="'+(Number(params.get('w'))||375)+'" height="'+(Number(params.get('h'))||812)+'"></iframe>')</script>`);
fs.writeFileSync(path.join(dist,'matrix.html'),`<!doctype html><title>iPhone layout checks</title><pre id="results">Checking…</pre><script>
const sizes=[[320,568],[375,667],[375,812],[390,844],[393,852],[414,896],[430,932],[440,956],[844,390]],rows=[];
sizes.forEach(([width,height])=>{
 const frame=document.createElement('iframe');frame.width=width;frame.height=height;frame.src='qa.html';
 frame.onload=async()=>{
  const doc=frame.contentDocument,get=id=>doc.getElementById(id),rect=id=>get(id).getBoundingClientRect();
  while(!frame.contentWindow.qaShowStep)await new Promise(r=>setTimeout(r,50));
  frame.contentWindow.qaShowStep(2);
  get('crop-preview-status').hidden=true;
  get('crop-preview').hidden=false;
  const rail=doc.querySelector('.crop-preview-rail').getBoundingClientRect();
  const checks=[doc.documentElement.scrollWidth<=width,rail.height>90,rect('trim-range').top>=rail.bottom,
    rect('go').bottom<=height,rect('trim-start-time').top===rect('trim-end-time').top];
  get('crop-preview').hidden=true;
  frame.contentWindow.qaShowStep(3);get('watermark-tab').click();
  checks.push(get('wm-opacity').value==='20',rect('editor-viewport').height>0,rect('wm-color').right<=width);
  get('draw-mode').click();
  checks.push(!get('privacy-panel').hidden,get('mask-mosaic-styles').hidden);
  get('mask-style-mosaic').click();
  checks.push(!get('mask-mosaic-styles').hidden,rect('mask-mosaic-glass').right<=width);
  rows.push((checks.every(Boolean)?'PASS ':'FAIL ')+width+' × '+height+' '+JSON.stringify(checks));
  document.getElementById('results').textContent=rows.join('\\n');
 };
 document.body.appendChild(frame);
});
</script>`);
fs.writeFileSync(path.join(dist,'save-tests.html'),qa.replace('</body>','<script src="./save-browser.js"></script></body>'));
fs.copyFileSync(path.join(__dirname,'save-browser.js'),path.join(dist,'save-browser.js'));
console.log('Prepared dist/check.html, dist/gestures.html, dist/mobile.html and dist/matrix.html');
