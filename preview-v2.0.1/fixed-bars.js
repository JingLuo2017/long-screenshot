(function(root){
'use strict';
// Look for persistent motion across several parts of the screen. A single
// clock, caret, floating button or edge scrollbar should not define a row.
function detect(frames,w,h){
 if(frames.length<4)return null;
 const votes=new Uint8Array(h),mass=new Float32Array(h);
 let usable=0;
 for(let i=1;i<frames.length;i++){
  const a=frames[i-1],b=frames[i],rows=new Float32Array(h);
  let moving=0;
  for(let y=0;y<h;y++){
   let n=0,blocks=0;
   for(let x=4;x<w-4;x++){
    const p=(y*w+x)*4;
    if(Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))>23){
     n++;blocks|=1<<Math.floor(x*16/w);
    }
   }
   if(n>=w*.05&&(blocks&(blocks-1))){
    rows[y]=Math.min(1,n/(w*.2));
    if(y>h*.28&&y<h*.72)moving++;
   }
  }
  if(moving<h*.075)continue;
  usable++;
  for(let y=0;y<h;y++)if(rows[y]){votes[y]++;mass[y]+=rows[y];}
 }
 if(usable<2)return null;
 function edge(reverse){
  const at=i=>reverse?h-1-i:i;
  const active=i=>votes[at(i)]>=Math.max(2,Math.ceil(usable*.34))&&mass[at(i)]>=usable*.18;
  const span=Math.max(5,Math.round(h*.018));
  for(let i=0;i<=h*.30;i++){
   if(!active(i))continue;
   let count=0,after=0;
   for(let j=0;j<span*4;j++)if(active(i+j)){if(j<span)count++;else after++;}
   if(count<span*.45||after<span*.7)continue;
   if(i<h*.01)return 0;
   if(i<h*.022)return null;
   // Reject scattered motion inside a purported fixed bar.
   let noise=0;
   for(let j=0;j<i-1;j++)if(votes[at(j)]>=2)noise++;
   if(noise>Math.max(3,i*.13))return null;
   return Math.round(i*1000/h)/10;
  }
  return null;
 }
 const top=edge(false),bottom=edge(true);
 return top===null&&bottom===null?null:{top,bottom};
}
async function scan(video,signal,seek){
 const canvas=document.createElement('canvas'),local=new AbortController();
 const cancel=()=>local.abort(),timer=setTimeout(cancel,2600);
 signal.addEventListener('abort',cancel,{once:true});
 try{
  const w=canvas.width=192,h=canvas.height=Math.min(512,Math.round(w*video.videoHeight/video.videoWidth));
  if(h<96||video.duration<.35)return null;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),frames=[];
  for(const t of [0,.14,.31,.49,.66,.83,.96]){
   if(t)await seek(video,video.duration*t,local.signal);
   ctx.drawImage(video,0,0,w,h);
   frames.push(ctx.getImageData(0,0,w,h).data);
  }
  return detect(frames,w,h);
 }finally{
  clearTimeout(timer);signal.removeEventListener('abort',cancel);canvas.width=canvas.height=0;
 }
}
root.FixedBars={detect,scan};
})(globalThis);
