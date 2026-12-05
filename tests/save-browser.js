// Synthetic test fixture. The failure is confined to a temporary canvas in this document.
(async()=>{
 const get=id=>document.getElementById(id),stage=get('image-stage'),img=get('result'),layer=get('privacy-layer'),share=get('share');
 const assertions=[],out=document.createElement('pre');
 out.id='qa-save-log';out.style.cssText='position:fixed;top:0;left:0;background:white;z-index:100;pointer-events:none';document.body.append(out);
 const assert=(ok,name)=>{if(!ok)throw Error(name);assertions.push(name);};
 const until=async(test)=>{const start=performance.now();while(!test()){if(performance.now()-start>6000)throw Error('timeout: '+test);await new Promise(r=>setTimeout(r,16));}};
 const settle=()=>until(()=>watermarkEditor.canSave()&&!stage.classList.contains('export-pending'));
 const nativeContext=HTMLCanvasElement.prototype.getContext;
 try{
  await until(()=>typeof window.qaShowStep==='function'&&img.naturalWidth);
  const source=document.createElement('canvas');source.width=480;source.height=800;
  const ctx=source.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,480,800);
  ctx.fillStyle='black';for(let x=240;x<336;x+=4)ctx.fillRect(x,400,2,161);
  const rect=()=>layer.getBoundingClientRect();
  layer.setPointerCapture=()=>{};
  function fire(type,x,y){
   const b=rect();
   layer.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:9,clientX:b.x+x*b.width,clientY:b.y+y*b.height}));
  }
  const draw=(x,y,right,bottom)=>{fire('pointerdown',x,y);fire('pointermove',right,bottom);fire('pointerup',right,bottom);};
  for(const [type,effect] of [['image/png','pixel'],['image/jpeg','glass']]){
   const blob=await new Promise(r=>source.toBlob(r,type,.94));outputFile=new File([blob],'qa',{type});img.src=URL.createObjectURL(blob);
   watermarkEditor.setBase(blob);await img.decode();await settle();
   get('draw-mode').click();get('mask-style-solid').click();draw(.1,.1,.58,.60);await settle();
   const oldFile=outputFile;
   get('mask-style-mosaic').click();await settle();get('mask-style-solid').click();await settle();
   fire('pointerdown',.8,.8);fire('pointerup',.8,.8);
   const before=outputFile;
   assert(!layer.querySelector('.selected')&&layer.querySelectorAll('.privacy-rect').length===1,type+' blank tap deselects');
   fire('pointerdown',.8,.8);fire('pointerup',.8,.8);
   assert(watermarkEditor.canSave()&&outputFile===before,type+' blank tap keeps ready file');
   get('mask-style-mosaic').click();get('mask-mosaic-'+effect).click();
   HTMLCanvasElement.prototype.getContext=function(...args){
    if(this.width===96&&this.height>=159&&this.height<=162)return null;
    return nativeContext.apply(this,args);
   };
   draw(.5,.5,.7,.7);
   const solid=layer.querySelector('.privacy-rect:not(.is-mosaic)'),mosaic=layer.querySelector('.is-mosaic');
   assert(Number(getComputedStyle(solid).zIndex)>Number(getComputedStyle(mosaic).zIndex),type+' solid mask above mosaic in live preview');
   await until(()=>!get('wm-apply').hidden);
   assert(share.disabled&&!watermarkEditor.canSave()&&outputFile===before,type+' second mask failure blocks sharing');
   assert(getComputedStyle(img).visibility==='hidden'&&stage.classList.contains('export-pending'),type+' stale image inaccessible');
   HTMLCanvasElement.prototype.getContext=nativeContext;get('wm-apply').click();await settle();
   assert(outputFile!==before&&outputFile!==oldFile&&outputFile.type===type,type+' retry publishes latest file');
   const bitmap=await createImageBitmap(outputFile);
   const check=document.createElement('canvas');check.width=480;check.height=800;const pixels=check.getContext('2d');pixels.drawImage(bitmap,0,0);bitmap.close();
   const after=pixels.getImageData(290,440,32,1).data,original=ctx.getImageData(290,440,32,1).data;
   let difference=0;for(let n=0;n<after.length;n+=4)difference+=Math.abs(after[n]-original[n]);
   assert(difference>900,type+' second mask present in exported pixels');
   assert(pixels.getImageData(80,150,1,1).data[0]<15,type+' first mask preserved');
   const overlap=pixels.getImageData(248,420,20,20).data;
   assert(overlap.every((v,i)=>i%4===3?v===255:v<15),type+' overlapping mosaic preserves opaque black pixels');
  }
  get('watermark-tab').click();get('wm-enabled').checked=true;
  const input=get('wm-text');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
  assert(!get('wm-text-error').hidden&&share.disabled,'empty watermark has inline guidance');
  input.value='最新版水印';input.dispatchEvent(new Event('change',{bubbles:true}));await settle();
  let sameFile=false,alerts=0;Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value:({files})=>{sameFile=files[0]===outputFile;return Promise.reject(new DOMException('Cancel','AbortError'));}});
  window.alert=()=>alerts++;share.click();
  assert(sameFile,'ready click immediately shares current revision');
  await until(()=>get('wm-status').textContent.includes('已取消'));
  assert(!alerts&&!get('save-dialog').open,'cancel returns without modal');
  const saved=outputFile;
  Object.defineProperty(navigator,'share',{configurable:true,value:()=>Promise.resolve()});
  share.click();await until(()=>get('save-dialog').open);
  assert(get('save-dismiss').textContent==='知道了','success reminder uses single acknowledgement');
  get('save-dismiss').click();assert(!get('save-dialog').open&&outputFile===saved&&watermarkEditor.canSave(),'closing reminder preserves latest edit');
  share.click();await until(()=>get('save-dialog').open);get('save-dismiss').click();
  assert(!alerts&&!get('save-dialog').open,'repeat save does not use alert');
  out.textContent='PASS '+assertions.length+'\n'+assertions.join('\n');
 }catch(error){out.textContent='FAIL '+error.message+'\n'+assertions.join('\n');}
 finally{HTMLCanvasElement.prototype.getContext=nativeContext;}
})();
