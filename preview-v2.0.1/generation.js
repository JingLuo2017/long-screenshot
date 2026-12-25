(function(root){
'use strict';
const abortError=()=>new DOMException('已取消生成','AbortError');
function checkAbort(signal){if(signal.aborted)throw abortError();}
function cancellable(signal,start){
 checkAbort(signal);
 return new Promise((resolve,reject)=>{
  let settled=false,dispose=null;
  const finish=(callback,value)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);dispose?.();callback(value);};
  const abort=()=>finish(reject,abortError());
  signal.addEventListener('abort',abort,{once:true});
  try{dispose=start(value=>finish(resolve,value),error=>finish(reject,error));if(settled)dispose?.();}catch(error){finish(reject,error);}
 });
}
const mediaEvents=['loadedmetadata','loadeddata','canplay','progress','durationchange','playing'];
function mediaReady(video,signal,{stage,minState,timeout,kick,kickAt=[1500],resumeKick=false}){
 return cancellable(signal,(resolve,reject)=>{
  let remaining=timeout,last=performance.now(),foreground=!document.hidden,timer=null,kickIndex=0;
  const failed=()=>reject(Error(stage==='metadata'?'无法读取录屏':'无法解码录屏'));
  function check(){
   clearTimeout(timer);
   const now=performance.now();
   if(foreground)remaining-=now-last;
   last=now;const resumed=!foreground&&!document.hidden;foreground=!document.hidden;
   if(video.error){failed();return;}
   if(video.readyState>=minState){resolve();return;}
   if(remaining<=0){
    reject(Object.assign(Error(stage==='metadata'?'读取录屏信息超时':'读取首帧超时'),{code:'MEDIA_TIMEOUT',stage}));
    return;
   }
   if(!foreground)return;
   timer=setTimeout(check,Math.min(180,remaining));
   if(kick&&(resumed&&resumeKick||kickIndex<kickAt.length&&timeout-remaining>=kickAt[kickIndex])){
    if(kickIndex<kickAt.length)kickIndex++;kick();
   }
  }
  for(const type of mediaEvents)video.addEventListener(type,check);
  video.addEventListener('error',failed);document.addEventListener('visibilitychange',check);check();
  return ()=>{clearTimeout(timer);for(const type of mediaEvents)video.removeEventListener(type,check);video.removeEventListener('error',failed);document.removeEventListener('visibilitychange',check);};
 });
}
function metadata(video,signal){
 return mediaReady(video,signal,{stage:'metadata',minState:1,timeout:16000});
}
function firstFrame(video,signal){
 return mediaReady(video,signal,{stage:'first-frame',minState:2,timeout:18000,kick(){
  // If the browser only preloads metadata, request muted inline decoding once.
  // Autoplay can be denied; readiness still comes from the media element.
  try{video.play()?.then(()=>video.pause(),()=>{});}catch{}
 }});
}
const MAX_DURATION=90;
function openMedia(source,signal,probe=false){
 const url=URL.createObjectURL(source),video=document.createElement('video');
 video.preload='auto';video.defaultMuted=video.muted=true;video.playsInline=true;
 // Keep the decoder attached for mobile browsers that defer detached video rendering.
 video.style.cssText='position:fixed;width:2px;height:2px;left:0;bottom:0;opacity:.01;pointer-events:none';video.setAttribute('aria-hidden','true');document.body.appendChild(video);
 if(probe){video.style.width='32px';video.style.height='32px';video.setAttribute('muted','');video.setAttribute('playsinline','');video.setAttribute('preload','auto');}
 const ready=metadata(video,signal);
 let closed=false;
 function close(){
  if(closed)return;closed=true;
  signal.removeEventListener('abort',close);
  video.pause();video.removeAttribute('src');video.load();video.remove();URL.revokeObjectURL(url);
 }
 signal.addEventListener('abort',close,{once:true});
 video.src=url;
 if(probe)video.load();
 return {video,ready,close};
}
function videoInfo(video){
 const duration=video.duration,width=video.videoWidth,height=video.videoHeight;
 if(!Number.isFinite(duration)||duration<=0||!width||!height)throw Error('无法读取录屏');
 if(duration>MAX_DURATION)throw Error('录屏超过 90 秒');
 return {duration,width,height};
}
// Selection-only probe: a bounded retry never changes generation or stitching.
function probeLog(event,attempt,video,started,error){
 if(typeof console==='undefined')return;
 console.debug?.('[scrollshot media]',{event,attempt,elapsedMs:Math.round(performance.now()-started),readyState:video?.readyState,networkState:video?.networkState,stage:error?.stage,code:error?.code,mediaError:video?.error?.code});
}
function probeFrame(video,signal,attempt){
 let pending=false;
 return mediaReady(video,signal,{stage:'first-frame',minState:2,timeout:attempt===1?6000:18000,kickAt:[350,1800,4000],resumeKick:true,kick(){
  if(pending||signal.aborted||video.readyState>=2||document.hidden)return;
  try{
   pending=true;
   const playing=video.play();
   if(playing&&typeof playing.then==='function')playing.then(()=>{pending=false;video.pause();},()=>{pending=false;});
   else{pending=false;video.pause();}
  }catch{pending=false;}
 }});
}
async function inspect(source,signal,onRecover,preview){
 checkAbort(signal);if(!source||source.size===0)throw Error('录屏为空');
 for(let attempt=1;attempt<=2;attempt++){
  checkAbort(signal);const started=performance.now(),media=openMedia(source,signal,true);
  try{
   await media.ready;checkAbort(signal);
   const info=videoInfo(media.video);
   await probeFrame(media.video,signal,attempt);checkAbort(signal);
   // A missing thumbnail must not block processing the recording.
   try { preview?.(media.video); } catch {}
   probeLog('ready',attempt,media.video,started);
   if(root.FixedBars){
    try{info.bars=await root.FixedBars.scan(media.video,signal,seek);}catch{info.bars=null;}
    checkAbort(signal);
   }
   return info;
  }catch(error){
   probeLog('failed',attempt,media.video,started,error);
   if(signal.aborted||error?.code!=='MEDIA_TIMEOUT'||attempt===2)throw error;
  }finally{media.close();}
  checkAbort(signal);onRecover?.();
 }
}
function inspectError(error){
 const message=String(error?.message||'');
 if(message.includes('90 秒'))return '这段录屏超过 90 秒。请在相册中裁短后重新选择。';
 if(error?.code==='MEDIA_TIMEOUT')return error.stage==='metadata'?'读取录屏信息超时。请确认文件已下载到本机，再点「重试读取」。':'读取首帧超时。请保持页面在前台，再点「重试读取」。';
 return '无法读取这段录屏。请确认它能在相册播放，或选择另一段录屏。';
}
function seek(video,time,signal){
 checkAbort(signal);
 const maxTime=Number.isFinite(video.duration)&&video.duration>0?Math.max(0,video.duration-0.001):time;
 const targetTime=Math.max(0,Math.min(time,maxTime));
 if(Math.abs(video.currentTime-targetTime)<.0001&&video.readyState>=2&&!video.seeking)return Promise.resolve();
 return cancellable(signal,(resolve,reject)=>{
  let doneSeek=false,doneFrame=false,callback=null,frameTimer=null,raf=null;
  const finish=()=>{if(doneSeek&&doneFrame)resolve();};
  const fallback=()=>{raf=requestAnimationFrame(()=>{raf=requestAnimationFrame(()=>{doneFrame=true;finish();});});};
  const sought=()=>{doneSeek=true;if(!video.requestVideoFrameCallback)fallback();else if(!doneFrame)frameTimer=setTimeout(fallback,180);finish();};
  const failed=()=>reject(Error('无法解码录屏'));
  const timeout=setTimeout(()=>reject(Error('读取画面超时')),10000);
  video.addEventListener('seeked',sought);video.addEventListener('error',failed);
  const watch=()=>{callback=video.requestVideoFrameCallback((_,frame)=>{if(Math.abs(frame.mediaTime-targetTime)<=.075){doneFrame=true;finish();}else watch();});};
  if(video.requestVideoFrameCallback)watch();
  try{video.currentTime=targetTime;}catch(error){reject(error);}
  return ()=>{clearTimeout(timeout);clearTimeout(frameTimer);if(raf!==null)cancelAnimationFrame(raf);if(callback!==null)video.cancelVideoFrameCallback?.(callback);video.removeEventListener('seeked',sought);video.removeEventListener('error',failed);};
 });
}
function encode(canvas,signal,type='image/png',quality){
 return cancellable(signal,(resolve,reject)=>{canvas.toBlob(blob=>blob?resolve(blob):reject(Error('图片编码失败')),type,quality);});
}
async function decode(blob,signal){
 const url=URL.createObjectURL(blob);
 try{return await cancellable(signal,(resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('图片编码失败'));image.src=url;return ()=>{image.onload=image.onerror=null;};});}
 finally{URL.revokeObjectURL(url);}
}
// Most sampled frames need only a small thumbnail. Keep the source canvas
// until the stitcher accepts or discards it, and read fine pixels on demand.
function snapshotFrame(video, time, y0, crop, smallContext, fineContext) {
 const source = document.createElement('canvas');
 source.width = video.videoWidth;
 source.height = crop;
 function sample(ctx) {
  const {width, height} = ctx.canvas;
  ctx.drawImage(source, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
 }
 function release() { source.width = source.height = 0; }
 try {
  const context = source.getContext('2d');
  if (!context) throw Error('内存不足');
  context.drawImage(video, 0, y0, source.width, crop, 0, 0, source.width, crop);
  let details;
  return {
   time, canvas: source, coarse: sample(smallContext), release,
   get fine() {
    if (!details) details = sample(fineContext);
    return details;
   }
  };
 } catch (error) {
  release();
  throw error;
 }
}

// Pack consecutive original rows into bounded, lossless pages. Never keep
// a canvas per strip. A short recording can be drawn without a PNG roundtrip.
function createStripBuffer(width, signal) {
 const capacity = Math.max(1, Math.min(2048, Math.floor(1600000 / width)));
 const page = document.createElement('canvas');
 page.width = width;
 page.height = capacity;
 const context = page.getContext('2d');
 const pages = [];
 let filled = 0;
 function release() {
  page.width = page.height = 0;
  pages.length = 0;
 }
 if (!context) {
  release();
  throw Error('内存不足');
 }
 async function append(frame, y, height) {
  while (height > 0) {
   checkAbort(signal);
   if (filled === capacity) {
    pages.push(await encode(page, signal));
    filled = 0;
   }
   const rows = Math.min(capacity - filled, height);
   context.drawImage(frame.canvas, 0, y, width, rows, 0, filled, width, rows);
   filled += rows;
   height -= rows;
   y += rows;
  }
 }
 async function draw(out, total, onProgress) {
  let position = 0;
  for (let i = 0; i <= pages.length; i++) {
   checkAbort(signal);
   const last = i === pages.length;
   const image = last ? page : await decode(pages[i], signal);
   const rows = last ? filled : capacity;
   const start = Math.round(position * out.canvas.height / total);
   position += rows;
   const end = Math.round(position * out.canvas.height / total);
   if (end > start) out.drawImage(image, 0, 0, width, rows, 0, start, out.canvas.width, end - start);
   if (!last) pages[i] = null;
   onProgress(position / total);
  }
  if (position !== total) throw Error('图片编码失败');
 }
 function restart() { pages.length = 0; filled = 0; }
 return {append, draw, release, restart};
}

function guidance(error){
 const message=String(error?.message||'');
 if(message.includes('90 秒'))return '录屏超过 90 秒。请在相册裁剪成 90 秒以内，再返回选择。';
 if(message.includes('片段过短'))return '截取片段过短，请调整起点和终点至少保留 0.5 秒以上。';
 if(message.includes('连续滚动'))return '没有识别到连续滚动。请检查蓝线之间是否包含滚动内容；也可以重新录屏，缓慢向同一方向滑动。';
 if(message.includes('超时'))return '读取画面超时。请保持页面在前台，再点“生成长截图”重试。';
 if(message.includes('内存')||message.includes('编码'))return '生成图片时遇到尺寸或内存限制。请把录屏裁成较短的片段后重试。';
 if(message.includes('录屏'))return '无法读取这段录屏。请确认它能在相册播放，或返回选择另一段录屏。';
 return '未能生成长截图。请保持页面在前台重试；如果仍失败，可先将录屏裁成较短的一段。';
}
function mount({cropEditor,onBusy,onResult}){
 const get=id=>document.getElementById(id),file=get('file'),progress=get('progress'),label=get('progress-percent'),phase=get('generate-phase'),hint=get('generate-hint'),cancel=get('cancel-generation'),status=get('status'),fields=get('generation-settings');
 let job=null;
 cancel.addEventListener('click',()=>{if(!job||job.signal.aborted)return;cancel.disabled=true;phase.textContent='正在取消…';hint.textContent='正在停止当前处理，录屏和设置会保留。';job.abort();});
 async function run(){
  if(job||!file.files.length)return false;
  const cropValues=cropEditor.values(),invalid=ScrollshotCrop.validate(cropValues);
  if(invalid){status.textContent=invalid.message;cropEditor.showError(invalid);return false;}
  const {top,bottom,seam:percent}=cropValues,format=get('format').value,source=file.files[0];
  const controller=new AbortController(),signal=controller.signal;job=controller;
  let media,small,fine,out,result,strips,success=false,stage='',start=0;
  function report(nextStage,value,stageRatio){
   if(signal.aborted)return;
   if(stage!==nextStage){stage=nextStage;start=performance.now();phase.textContent=stage;}
   progress.value=Math.min(1,Math.max(progress.value,value));label.textContent=Math.floor(progress.value*100)+'%';
   const seconds=(performance.now()-start)/1000,remaining=Math.ceil(seconds*(1-stageRatio)/stageRatio);
   hint.textContent=seconds>=2&&stageRatio>=.15&&stageRatio<.98&&remaining>=2&&remaining<180?`本阶段预计还需约 ${remaining} 秒，请保持页面在前台。`:'正在本机处理，请保持页面在前台。';
  }
  file.disabled=true;fields.disabled=true;onBusy(true);cropEditor.suspend();cancel.disabled=false;status.textContent='';progress.value=0;report('正在识别画面',0,0);cancel.focus({preventScroll:true});
  try{
   media=openMedia(source,signal);await media.ready;checkAbort(signal);
   const video=media.video,{duration,width:W,height:H}=videoInfo(video);
   await firstFrame(video,signal);checkAbort(signal);
   const trim=cropEditor.trim?.()||{};
   const clipStart=Math.max(0,Math.min(Number.isFinite(trim.startTime)?trim.startTime:0,duration));
   const clipEnd=Math.max(clipStart,Math.min(Number.isFinite(trim.endTime)&&trim.endTime>0?trim.endTime:duration,duration));
   if(clipEnd-clipStart<0.25)throw Error('截取片段过短');
   const clipSpan=Math.max(0.01,clipEnd-clipStart);
   const y0=Math.round(H*top/100),crop=Math.round(H*(1-bottom/100))-y0,w=160,h=Math.round(crop*w/W),fw=480,fh=Math.round(crop*fw/W);
   small=document.createElement('canvas');fine=document.createElement('canvas');small.width=w;small.height=h;fine.width=fw;fine.height=fh;
   const sx=small.getContext('2d',{willReadFrequently:true}),fx=fine.getContext('2d',{willReadFrequently:true});if(!sx||!fx)throw Error('内存不足');
   strips=createStripBuffer(W,signal);
   result=await ScrollshotCore.build({crop,w,h,fw,fh,percent,duration,startTime:clipStart,endTime:clipEnd,
    read:async time=>{
     await seek(video,time,signal);
     checkAbort(signal);
     return snapshotFrame(video,time,y0,crop,sx,fx);
    },
    encode:strips.append,
    restart:strips.restart,
    onProgress:({time})=>{const ratio=Math.min(1,Math.max(0,(time-clipStart)/clipSpan));report('正在识别画面',ratio*.85,ratio);}
   });
   checkAbort(signal);report('正在生成图片',.85,0);
   const {total,failed}=result,factor=Math.min(1,14500/total,Math.sqrt(12000000/(W*total)));
   out=document.createElement('canvas');out.width=Math.max(1,Math.floor(W*factor));out.height=Math.max(1,Math.floor(total*factor));const ox=out.getContext('2d');if(!ox)throw Error('内存不足');
   await strips.draw(ox,total,ratio=>report('正在生成图片',.85+.14*ratio,ratio));
   strips.release();
   strips=null;
   const blob=await encode(out,signal,format==='png'?'image/png':'image/jpeg',.94);checkAbort(signal);
   const rawCanvas=out;out=null;
   onResult(blob,rawCanvas);success=true;
   const warnings=[];
   if(result.tailUnconfirmed)warnings.push('末尾画面有变化，请对照录屏核对最后一屏。');
   if(failed)warnings.push(`录屏第 ${result.firstUncertain.toFixed(1)} 秒附近重叠不足，请核对接缝。`);
   if(factor<1)warnings.push('图片较长，已自动缩小。');
   status.textContent=warnings.join(' ');
   report('正在生成图片',1,1);return true;
  }catch(error){status.textContent=signal.aborted?'已取消生成。录屏和设置已保留，可直接重新生成。':guidance(error);return false;}
  finally{
   media?.close();
   for(const canvas of [small,fine,out])if(canvas)canvas.width=canvas.height=0;
   strips?.release();
   job=null;file.disabled=false;fields.disabled=false;cancel.disabled=true;onBusy(false);
   if(!success){cropEditor.resume();requestAnimationFrame(()=>get('go').focus({preventScroll:true}));}
  }
 }
 return {run};
}
root.ScrollshotGeneration={mount,guidance,inspect,inspectError};
})(typeof globalThis==='object'?globalThis:this);
