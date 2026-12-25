(function(root){
'use strict';
function mount(options){
 const get=id=>document.getElementById(id),file=get('file'),go=get('go'),quick=get('quick-generate'),recordingStatus=get('recording-status'),retryRecording=get('retry-recording'),quickStatus=get('quick-status');
 const clearDialog=get('clear-dialog');
 const originalGenerate=go.onclick,recommended=['12','12','45','jpeg'].join('|'),key=()=>{const t=options.trim?.()||{};const trimPart=t.duration?`${Number(t.startTime||0).toFixed(2)}|${Number(t.endTime||t.duration).toFixed(2)}`:'full';return ['top','bottom','seam','format'].map(id=>get(id).value).join('|')+'|'+trimPart};
 let step=1,resultKey=null,resultFile=null,resultStatus=null,resultReturnStep=2,running=false,probe=null,validatedFile=null;
 let bars=null;
 function applyBars(){
  for(const id of ['top','bottom']){
   get(id).value=String(bars?.[id]??12);
   get(id).dispatchEvent(new Event('input',{bubbles:true}));
  }
  refresh();
 }
 get('use-auto')?.addEventListener('click',applyBars);
 const busy=()=>running||file.disabled;
 const ready=()=>!!validatedFile&&validatedFile===file.files[0];
 const cached=()=>ready()&&options.hasResult()&&resultFile===file.files[0]&&resultKey===key();
 function refresh(){
  const locked=busy(),usable=ready(),reuse=cached(),baseKey=['top','bottom','seam','format'].map(id=>get(id).value).join('|'),t=options.trim?.()||{},isFull=!t.duration||(t.startTime<=0.05&&t.endTime>=t.duration-0.05),defaults=baseKey===recommended&&isFull;
  get('quick-options').hidden=!usable;
  quick.disabled=go.disabled=locked||!usable;
  for(const id of ['adjust-crop','adjust-format'])get(id).disabled=locked||!usable;
  const fmtVal=get('format').value,fmtLabel=fmtVal==='png'?'PNG':'JPEG';
  get('adjust-format').textContent='格式 · '+fmtLabel;
  if(get('format-quick')){get('format-quick').value=fmtVal;get('format-quick').disabled=locked||!usable;}
  get('format').disabled=locked||!usable;
  const suggested=!!bars&&['top','bottom'].every(id=>get(id).value===String(bars[id]??12));
  quick.textContent=reuse?'继续查看结果':suggested&&isFull?'按识别范围生成':defaults?'使用推荐设置生成':'使用当前设置生成';
  const s=get('quick-settings-summary');
  if(s){s.hidden=!usable;const label=(id,name)=>name+(suggested?(bars[id]==null?'默认':'自动'):'排除')+' '+get(id).value+'%';
   s.textContent=(!bars&&defaults?'未确认固定区域 · 上下默认各 12%':label('top','顶部')+' · '+label('bottom','底部'))+(isFull?'':' · 已截取片段');}
  const s2Fmt=get('s2-tab-format');
  if(s2Fmt)s2Fmt.textContent='格式 · '+fmtLabel;
  document.querySelectorAll('[data-back]').forEach(b=>b.disabled=locked||step===1);
  document.querySelectorAll('[data-clear]').forEach(b=>b.disabled=locked||(step===1&&!file.files.length&&!options.hasResult()));
  go.textContent=locked?'正在处理…':reuse?'继续查看结果':'生成长截图';
  get('flow-busy').hidden=!locked;get('panel-2').classList.toggle('is-generating',locked);
 }
 function show(value){
  step=value;options.onStepChange?.(step,running);
  document.body?.classList?.toggle('is-substep',step>1);
  for(let i=1;i<=3;i++){get('panel-'+i).hidden=i!==step;const li=document.querySelector(`[data-step="${i}"]`);li.classList.toggle('active',i===step);li.classList.toggle('done',i<step);if(i===step)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');}
  get('step-announcement').textContent=`第 ${step} 步 / 共 3 步：${['选择录屏','设置与生成','编辑保存'][step-1]}`;
  if(step===3)get('result-summary').textContent=resultStatus??get('status').textContent;
  refresh();get('step-announcement').focus({preventScroll:true});
 }
 function stopProbe(){const old=probe;probe=null;old?.abort();}
 function resetSelection(){stopProbe();validatedFile=null;recordingStatus.textContent='';recordingStatus.removeAttribute('data-kind');retryRecording.hidden=true;quickStatus.textContent='';}
 async function inspectSelection(){
  resetSelection();const selected=file.files[0];get('status').textContent='请选择一段录屏。';
  if(!selected){refresh();return;}
  const controller=new AbortController();probe=controller;
  recordingStatus.dataset.kind='checking';recordingStatus.textContent='正在检查录屏…';refresh();
  try{
   const info=await options.inspect(selected,controller.signal,()=>{
    if(probe===controller&&file.files[0]===selected)recordingStatus.textContent='正在自动恢复录屏读取…';
   },video=>{
    options.preview?.(video);
    if(probe===controller)recordingStatus.textContent='正在识别上下固定区域…';
   });
   if(probe!==controller||file.files[0]!==selected)return;
   bars=info.bars||null;
   if(get('use-auto'))get('use-auto').hidden=!bars;
   if('bars' in info)applyBars();
   validatedFile=selected;recordingStatus.dataset.kind='ready';
   const seconds=info.duration<1?info.duration.toFixed(2):info.duration.toFixed(1);
   recordingStatus.textContent=`录屏已就绪 · ${seconds} 秒`;
   get('status').textContent='录屏已就绪，可生成长截图。';
  }catch(error){
   if(probe!==controller||file.files[0]!==selected)return;
   recordingStatus.dataset.kind='error';recordingStatus.textContent=options.inspectError(error);
   retryRecording.hidden=error?.code!=='MEDIA_TIMEOUT';
  }finally{if(probe===controller){probe=null;refresh();}}
 }
 function clear(){
  if(busy()||clearDialog.open)return;
  clearDialog.returnValue='cancel';clearDialog.showModal();
 }
 get('clear-cancel').addEventListener('click',()=>clearDialog.close('cancel'));
 get('clear-confirm').addEventListener('click',()=>clearDialog.close('clear'));
 clearDialog.addEventListener('close',()=>{
  if(clearDialog.returnValue!=='clear'||busy())return;
  resetSelection();options.reset();resultKey=null;resultFile=null;resultStatus=null;resultReturnStep=2;
  quickStatus.textContent='已清空，可以选择新的录屏。';show(1);
  get('step-announcement').scrollIntoView({block:'nearest'});
 });
 function openSettings(section){
  if(busy()||!ready())return;
  get('panel-2').classList.toggle('show-error',false);
  get('capture-settings').open=true;show(2);
  const fineDrawer=get('s2-fine-drawer'),tabFine=get('s2-tab-fine');
  if(fineDrawer){fineDrawer.hidden=true;tabFine?.setAttribute('aria-pressed','false');}
  const target=section==='format'?get('format'):get('crop-frame');
  target?.focus({preventScroll:true});
 }
 get('adjust-crop').addEventListener('click',()=>openSettings('crop'));
 get('adjust-format').addEventListener('click',()=>openSettings('format'));
 get('format-quick')?.addEventListener('change',e=>{
  const fmt=get('format');
  if(fmt&&fmt.value!==e.target.value){fmt.value=e.target.value;fmt.dispatchEvent(new Event('change',{bubbles:true}));}
 });
 get('s2-tab-fine')?.addEventListener('click',()=>{
  const fineDrawer=get('s2-fine-drawer'),tabFine=get('s2-tab-fine');
  if(!fineDrawer)return;
  const open=fineDrawer.hidden;fineDrawer.hidden=!open;
  tabFine?.setAttribute('aria-pressed',String(open));
 });
 document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>{if(!busy()&&step>1)show(step===3?resultReturnStep:1);}));
 document.querySelectorAll('[data-clear]').forEach(b=>b.addEventListener('click',clear));
 file.addEventListener('change',inspectSelection);
 file.addEventListener('click',()=>{
  // Browsers can suppress change when the user picks the same file again.
  // Clear a failed choice before reopening the picker, never a usable one.
  if(recordingStatus.dataset.kind==='error'&&!busy()){file.value='';inspectSelection();}
 });
 retryRecording.addEventListener('click',()=>{if(!busy()&&!probe&&!retryRecording.hidden)inspectSelection();});
 for(const id of ['top','bottom','seam','format'])get(id).addEventListener('change',refresh);
 async function generate(){
  if(busy()||!ready())return;
  const origin=step;
  get('panel-2').classList.toggle('show-error',false);
  if(cached()){resultReturnStep=origin;show(3);return;}
  const thisFile=file.files[0],thisKey=key();let success=false;
  quickStatus.textContent='';running=true;
  if(origin===1)show(2);else refresh();
  try{
   success=await originalGenerate();
   if(success&&options.hasResult()&&!get('output').hidden){resultFile=thisFile;resultKey=thisKey;resultStatus=get('status').textContent;resultReturnStep=origin;show(3);}
  }finally{
   running=false;
   if(!success&&origin===2)get('panel-2').classList.toggle('show-error',true);
   if(!success&&origin===1){quickStatus.textContent=get('status').textContent;show(1);quick.focus({preventScroll:true});}
   else refresh();
  }
 }
 go.onclick=quick.onclick=generate;
 new MutationObserver(refresh).observe(file,{attributes:true,attributeFilter:['disabled']});
 show(1);if(file.files.length)inspectSelection();return {show,clear,refresh};
}
root.ScrollshotFlow={mount};
})(typeof globalThis==='object'?globalThis:this);
