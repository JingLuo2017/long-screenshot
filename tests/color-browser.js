/* Synthetic fixture; native input/change events feed the same editing pipeline. */
async function runColorChecks(){
const get=id=>document.getElementById(id),assert=(v,m)=>{if(!v)throw Error(m)},result=[],pass=m=>result.push('PASS '+m),layer=get('privacy-layer'),viewport=get('editor-viewport'),remove=get('privacy-delete'),oldLayerCapture=layer.setPointerCapture,oldViewCapture=viewport.setPointerCapture;
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
// Model iOS's silent showPicker() failure; neither code path should call it.
const nativeShowPicker=HTMLInputElement.prototype.showPicker, oldCapture=HTMLInputElement.prototype.setPointerCapture;
let scriptedOpens=0;
HTMLInputElement.prototype.showPicker=()=>{scriptedOpens++};
HTMLInputElement.prototype.setPointerCapture=()=>{};
const picker=index=>layer.querySelector(`[data-rect="${index}"] input[type=color]`);
const click=target=>target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
const ready=()=>new Promise((resolve,reject)=>{const started=Date.now(),poll=()=>{if(!get('share').disabled)return resolve();if(Date.now()-started>8000)return reject(Error('save synchronization timeout'));setTimeout(poll,50)};poll()});
const color=(target,value,event='input')=>{const el=typeof target==='string'?get(target):target;el.value=value;el.dispatchEvent(new Event(event,{bubbles:true}))};
async function pixels(){await ready();const image=new Image();image.src=get('result').src;await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return ctx}
try{
assert(get('wm-size').value==='34'&&get('wm-opacity').value==='20','defaults unchanged');
for(const id of ['wm-color'])assert(get(id).type==='color'&&get(id).classList.contains('system-color'),'same native color input '+id);
assert(!get('privacy-color')&&!get('privacy-native-picker')&&remove.querySelector('svg path')&&![...remove.childNodes].some(node=>node.nodeType===Node.TEXT_NODE&&node.textContent.trim()),'no hidden programmatic picker and icon-only removal');
const c=document.createElement('canvas');c.width=750;c.height=1800;const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,750,1800);const blob=await new Promise(r=>c.toBlob(r));get('result').src=URL.createObjectURL(blob);watermarkEditor.setBase(blob);imageViewer.reset();await get('result').decode();
get('watermark-tab').click();get('wm-enabled').checked=true;get('wm-enabled').dispatchEvent(new Event('input',{bubbles:true}));
const wmStyle=getComputedStyle(get('wm-color'));assert(parseFloat(wmStyle.height)>=32,'watermark keeps the native color control');
get('wm-enabled').checked=false;get('wm-enabled').dispatchEvent(new Event('input',{bubbles:true}));get('watermark-tab').click();
get('draw-mode').click();assert(!get('privacy-panel').hidden&&get('mask-mosaic-styles').hidden&&get('mask-style-solid').getAttribute('aria-pressed')==='true','solid mode hides mosaic style choices');
layer.setPointerCapture=()=>{};await frame();const b=layer.getBoundingClientRect();
const fire=(target,type,x,y,id=71)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,pointerType:'touch',clientX:b.left+x*b.width,clientY:b.top+y*b.height}));
function draw(x1,y1,x2,y2){fire(layer,'pointerdown',x1,y1);fire(layer,'pointermove',x2,y2);fire(layer,'pointerup',x2,y2)}
draw(.1,.01,.35,.12);draw(.6,.01,.85,.12);assert(layer.children.length===2&&scriptedOpens===0,'two masks created without picker');let out=await pixels();assert(out.getImageData(150,100,1,1).data[2]===0,'default black applied to first mask');await frame();assert(!remove.hidden&&remove.dataset.side==='below','delete sits below a mask near the top');pass('drawing preserves default colors and places delete below top mask');
const first=picker(0),second=picker(1);
assert(first?.type==='color'&&second?.type==='color','each mask has a native color input');
const q=first.getBoundingClientRect(),hit=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
assert(hit===first,'native input is the real center hit target');
assert(fire(first,'pointerdown',.2,.08),'native pointerdown is not cancelled');
fire(first,'pointerup',.2,.08);assert(picker(0)===first&&click(first)&&scriptedOpens===0,'tap leaves native default action intact on the same connected input');
color(first,'#123456');assert(layer.firstElementChild.style.background==='rgb(18, 52, 86)','live preview matches the chosen color');out=await pixels();assert([...out.getImageData(150,100,1,1).data].join(',')==='18,52,86,255','first mask input color');assert([...out.getImageData(500,100,1,1).data].join(',')==='0,0,0,255','second mask unchanged');
color(first,'#d93025','change');out=await pixels();assert(picker(0)===first&&[...out.getImageData(150,100,1,1).data].join(',')==='217,48,37,255','stable native input and change-only color commit');pass('native hit target survives repaint, tap retains its default action, and color updates only its mask');
assert(click(second)&&second.value==='#000000','native click selects the second mask');
get('watermark-tab').click();get('wm-enabled').checked=true;get('wm-enabled').dispatchEvent(new Event('input',{bubbles:true}));color('wm-text','TEST');color('wm-position','top-left');color('wm-opacity','50');color('wm-color','#ff0000');out=await pixels();const block=out.getImageData(20,20,150,60).data;let red=0;for(let i=0;i<block.length;i+=4)if(block[i]>block[i+1]+20&&block[i]>block[i+2]+20)red++;assert(red>20,'red watermark rendered');assert([...out.getImageData(150,100,1,1).data].join(',')==='217,48,37,255','mask preserved during watermark edits');
color('wm-color','#0000ff','change');out=await pixels();const blueBlock=out.getImageData(20,20,150,60).data;let blue=0;for(let i=0;i<blueBlock.length;i+=4)if(blueBlock[i+2]>blueBlock[i]+20&&blueBlock[i+2]>blueBlock[i+1]+20)blue++;assert(blue>20,'blue watermark rendered after change-only event');assert(out.canvas.width===750&&out.canvas.height===1800,'export dimensions unchanged');pass('watermark native colors render correctly with independent opacity and saved dimensions');
get('wm-enabled').checked=false;get('wm-enabled').dispatchEvent(new Event('input',{bubbles:true}));await ready();get('watermark-tab').click();get('draw-mode').click();await frame();
const box=layer.getBoundingClientRect(),shift=84/box.height;
fire(first,'pointerdown',.2,.08);fire(first,'pointermove',.2,.08+shift);fire(first,'pointerup',.2,.08+shift);await frame();
assert(!click(first)&&scriptedOpens===0&&remove.dataset.side==='above'&&!remove.hidden,'drag does not open picker and delete follows moved mask');
const handle=layer.querySelector('[data-rect="0"] [data-handle="se"]');fire(handle,'pointerdown',.35,.12+shift);fire(layer,'pointermove',.4,.13+shift);fire(layer,'pointerup',.4,.13+shift);assert(scriptedOpens===0&&parseFloat(layer.firstElementChild.style.width)>29,'resizing does not open picker');
const selected=layer.firstElementChild.getBoundingClientRect();viewport.scrollTop=viewport.scrollHeight;await frame();assert(remove.hidden,'offscreen mask does not show delete');viewport.scrollTop=0;await frame();assert(!remove.hidden&&remove.getBoundingClientRect().bottom<=selected.top,'delete above the selected mask');
remove.click();out=await pixels();assert(layer.children.length===1&&remove.hidden,'delete removes selected mask only');assert([...out.getImageData(150,Math.floor((.08+shift)*1800),1,1).data].join(',')==='255,255,255,255'&&[...out.getImageData(500,100,1,1).data].join(',')==='0,0,0,255','only targeted mask removed in export');pass('move/resize do not open picker; delete follows mask, hides offscreen, and removes only the selected region');
fire(second,'pointerdown',.7,.08);fire(second,'pointerup',.7,.08);assert(click(second)&&!second.disabled,'second mask editable before browsing');
get('draw-mode').click();await frame();viewport.setPointerCapture=()=>{};
const v=viewport.getBoundingClientRect(),vp=(type,id,x,y,target=viewport)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,pointerType:'touch',clientX:x,clientY:y}));const remain=layer.firstElementChild.getBoundingClientRect(),tx=(remain.left+remain.right)/2,ty=(remain.top+remain.bottom)/2;
const browseTarget=document.elementFromPoint(tx,ty);assert(!browseTarget.closest('[data-rect]')&&second.disabled&&remove.hidden&&!layer.querySelector('.selected'),'browse mode disables edit targets and clears selection');
vp('pointerdown',81,tx,ty,browseTarget);vp('pointerup',81,tx,ty);assert(remove.hidden&&!layer.querySelector('.selected'),'browse tap does not select');
vp('pointerdown',81,tx,ty,browseTarget);vp('pointerdown',82,tx-70,ty);vp('pointermove',82,tx-135,ty);vp('pointerup',82,tx-135,ty);vp('pointerup',81,tx,ty);
assert(imageViewer.getScale()>1&&scriptedOpens===0,'browse pinch remains available');pass('browse mode does not select masks or open colors, and still pinches');
qaFlow.show(2);qaFlow.show(3);assert(get('wm-color').value==='#0000ff'&&layer.children.length===1,'back preserves colors and masks');watermarkEditor.reset();assert(get('wm-color').value==='#1d3437'&&get('wm-opacity').value==='20'&&layer.children.length===0&&remove.hidden,'reset defaults');pass('navigation preserves colors; reset clears masks and restores defaults');
}catch(error){result.push('FAIL '+error.message)}finally{HTMLInputElement.prototype.showPicker=nativeShowPicker;HTMLInputElement.prototype.setPointerCapture=oldCapture;layer.setPointerCapture=oldLayerCapture;viewport.setPointerCapture=oldViewCapture;get('qa-results').textContent=result.join('\n')}
}
const qaButton=document.createElement('button');qaButton.textContent='运行颜色回归检查';qaButton.id='qa-check';qaButton.style.cssText='position:fixed;right:20px;bottom:20px;z-index:99';document.body.appendChild(qaButton);const qaResults=document.createElement('pre');qaResults.id='qa-results';qaResults.style.cssText='position:fixed;left:10px;top:10px;max-width:calc(100% - 20px);white-space:pre-wrap;background:white;color:black;z-index:99;pointer-events:none';qaResults.hidden=true;document.body.appendChild(qaResults);qaButton.addEventListener('click',async()=>{qaButton.disabled=true;await runColorChecks();qaResults.hidden=false});
