(function(root){
'use strict';
const VERSION='2.0.1';
function compareVersions(a,b){const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d)}return 0}
function cacheName(scope,version=VERSION){return 'scrollshot-'+encodeURIComponent(new URL(scope).pathname)+'-v'+version}
function mount(options={}){
const get=id=>document.getElementById(id),dialog=get('update-dialog'),later=get('update-later'),close=get('update-close'),now=get('update-now'),banner=get('update-banner'),entry=get('show-update'),manual=get('check-updates'),status=get('update-status'),checkStatus=get('update-check-status'),offline=get('offline-status');
const scope=new URL('./',location.href).href;let registration=null,release=null,checking=null,lastCheck=0,updating=false,waitingForReload=false,dismissed='',checkMessageTimer=null;
try{dismissed=sessionStorage.getItem('scrollshot-preview201-dismissed-update')||''}catch(_){}
const busy=()=>!!options.isBusy?.();
function refresh(){const locked=busy();now.disabled=locked||updating;now.textContent=updating?'正在准备更新…':locked?'处理完成后可更新':'更新并重新载入';get('update-warning').hidden=!options.hasData?.();if(dialog.open&&!updating)status.textContent=locked?'请等待当前处理或图片同步完成，再进行更新。':''}
function offer(force=false){if(!release)return;banner.hidden=false;get('available-version').textContent='v'+release.version;get('update-version').textContent='v'+release.version;const list=get('update-notes');list.replaceChildren();for(const note of release.notes){const li=document.createElement('li');li.textContent=note;list.appendChild(li)}refresh();if(!dialog.open&&(force||dismissed!==release.version)&&(force||!busy())&&!document.querySelector('dialog[open]'))dialog.showModal()}
function dismiss(){if(release){dismissed=release.version;try{sessionStorage.setItem('scrollshot-preview201-dismissed-update',dismissed)}catch(_){}}dialog.close()}
close.addEventListener('click',dismiss);later.addEventListener('click',dismiss);dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});entry.addEventListener('click',()=>offer(true));
function checkMessage(text,loading=false){clearTimeout(checkMessageTimer);checkMessageTimer=null;checkStatus.textContent=text;if(text&&!loading)checkMessageTimer=setTimeout(()=>{checkStatus.textContent='';checkMessageTimer=null},3500)}
function valid(data){return data&&/^\d+\.\d+\.\d+$/.test(data.version)&&Array.isArray(data.notes)&&data.notes.every(x=>typeof x==='string')}
async function check(force=false){if(checking)return checking;if(!force&&Date.now()-lastCheck<300000)return;if(!navigator.onLine){if(force)checkMessage('请联网后检查更新。');return}lastCheck=Date.now();if(force){manual.disabled=true;checkMessage('正在检查更新…',true)}checking=(async()=>{try{const response=await fetch(new URL('version.json?check='+Date.now(),scope),{cache:'no-store'});if(!response.ok)throw Error('check failed');const data=await response.json();if(!valid(data))throw Error('invalid release');if(compareVersions(data.version,VERSION)>0){release={version:data.version,notes:data.notes.slice(0,12).map(x=>x.slice(0,300))};offer(force);checkMessage('发现新版本 v'+data.version)}else if(force)checkMessage('当前已是最新版本 v'+VERSION);registration?.update().catch(()=>{})}catch(_){if(force)checkMessage('暂时无法检查更新，请联网后重试。')}finally{manual.disabled=false;checking=null}})();return checking}
function workerVersion(worker){return new Promise(resolve=>{if(!worker){resolve(null);return}const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(null)},2500);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.version||null)};worker.postMessage({type:'GET_VERSION'},[channel.port2])})}
async function offlineStatus(){
 if(!('caches' in root)||!navigator.serviceWorker){offline.hidden=true;return}
 try{
  const marker=await caches.match(new URL('__ready__',scope),{cacheName:cacheName(scope)});
  const ready=!!navigator.serviceWorker.controller&&marker&&await marker.text()===VERSION;
  offline.textContent=ready?'可离线使用':'缓存就绪后可离线使用';
 }catch(_){offline.textContent='缓存未就绪'}
}
async function adoptCurrent(){const worker=registration?.waiting;if(worker&&await workerVersion(worker)===VERSION&&registration.waiting===worker)worker.postMessage({type:'ACTIVATE_VERSION',version:VERSION})}
function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed'){adoptCurrent();offlineStatus();check()}})}
function waitForWaiting(){return new Promise((resolve,reject)=>{if(registration.waiting){resolve(registration.waiting);return}let target=registration.installing;const timer=setTimeout(()=>finish(null,Error('更新尚未准备好，请稍后重试。')),20000);function finish(worker,error){clearTimeout(timer);registration.removeEventListener('updatefound',found);target?.removeEventListener('statechange',changed);error?reject(error):resolve(worker)}function changed(){if(target?.state==='installed'){finish(registration.waiting||target)}else if(target?.state==='redundant')finish(null,Error('更新下载失败，请联网后重试。'))}function found(){target=registration.installing;target?.addEventListener('statechange',changed);changed()}registration.addEventListener('updatefound',found);target?.addEventListener('statechange',changed);changed()})}
now.addEventListener('click',async()=>{if(!release||busy()||updating)return;if(options.hasData?.()&&!confirm('更新会重新载入页面，当前录屏、编辑内容与未保存的图片将清除。请确认已保存需要的图片，是否继续更新？'))return;updating=true;refresh();status.textContent='正在下载并准备新版本，请保持联网…';try{if(!registration){if(!navigator.serviceWorker?.controller){location.reload();return}throw Error('当前浏览器暂时无法自动更新，请保存图片后关闭此页并重新打开。')}await registration.update();const worker=await waitForWaiting(),version=await workerVersion(worker);if(version!==release.version)throw Error('新版本文件尚未同步完成，请稍后重试。');waitingForReload=true;worker.postMessage({type:'ACTIVATE_VERSION',version});setTimeout(()=>{if(waitingForReload){waitingForReload=false;updating=false;refresh();status.textContent='更新未完成，请稍后重试。'}},12000)}catch(e){updating=false;refresh();status.textContent=e.message}});
manual.addEventListener('click',()=>check(true));
if('serviceWorker' in navigator){navigator.serviceWorker.addEventListener('controllerchange',()=>{if(waitingForReload){waitingForReload=false;location.reload()}else offlineStatus()});navigator.serviceWorker.register(new URL('sw.js',scope),{updateViaCache:'none'}).then(async reg=>{registration=reg;watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));await adoptCurrent();await navigator.serviceWorker.ready;offlineStatus()}).catch(()=>{offline.textContent='缓存未就绪，请联网刷新'})}else offline.hidden=true;
window.addEventListener('online',()=>{offlineStatus();lastCheck=0;check()});window.addEventListener('offline',offlineStatus);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check()});document.addEventListener('close',()=>{if(!dialog.open)offer()},true);
new MutationObserver(()=>{refresh();if(release&&!dialog.open&&dismissed!==release.version&&!busy())offer()}).observe(get('file'),{attributes:true,attributeFilter:['disabled']});new MutationObserver(refresh).observe(get('share'),{attributes:true,attributeFilter:['disabled']});
setInterval(()=>{if(document.visibilityState==='visible')check()},300000);check();return {check,refresh};
}
root.ScrollshotUpdates={VERSION,compareVersions,cacheName,mount};
})(typeof globalThis==='object'?globalThis:this);

