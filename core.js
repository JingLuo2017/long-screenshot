/* Pure, injectable stitching pipeline; no DOM or video seeks during export. */
(function(root){
function score(a,b,w,h,d){let err=0,n=0;let end=Math.min(h-d-1,Math.round(h*.95)-d);for(let y=Math.max(1,Math.round(h*.05));y<end;y+=3)for(let x=5;x<w-5;x+=3){let i=(y*w+x)*4,j=((y+d)*w+x)*4;let edge=Math.abs(a[j]-a[j+4])+Math.abs(a[j]-a[j+w*4]);if(edge<8)continue;err+=Math.min(Math.abs(a[j]-b[i])+Math.abs(a[j+1]-b[i+1])+Math.abs(a[j+2]-b[i+2]),120);n++}return n<18?999:err/(n*3)}
function match(a,b,w,h,max){let best=999,shift=0,values=[];for(let d=0;d<max;d++){let s=score(a,b,w,h,d);values[d]=s;if(s<best){best=s;shift=d}}let second=999;for(let d=0;d<values.length;d++)if(Math.abs(d-shift)>3)second=Math.min(second,values[d]);return {best,shift,ambiguous:shift>=2&&second-best<1&&second<best*1.1}}
// A fixed wallpaper can win the full-frame comparison at displacement zero.
// Use changed, textured patches as a second opinion. Each tile gets one vote.
function luminance(rgba){
 const gray=new Uint8Array(rgba.length/4);
 for(let i=0,j=0;i<rgba.length;i+=4,j++)gray[j]=(rgba[i]*77+rgba[i+1]*150+rgba[i+2]*29)>>8;
 return gray;
}
function patchError(a,b,i,j,stride,radius){
 const row=stride*radius;
 return Math.abs(a[i]-b[j])+Math.abs(a[i-radius]-b[j-radius])+Math.abs(a[i+radius]-b[j+radius])+
        Math.abs(a[i-row]-b[j-row])+Math.abs(a[i+row]-b[j+row]);
}
function movingPatches(a,b,w,h,radius){
 const tile=Math.max(6,Math.round(Math.sqrt(w*h/650))),step=Math.max(2,radius),patches=[];
 let stableTiles=0;
 for(let top=radius;top<h-radius;top+=tile){
  for(let left=radius;left<w-radius;left+=tile){
   let patch=null,strongest=0,stable=false;
   for(let y=top;y<Math.min(top+tile,h-radius);y+=step){
    for(let x=left;x<Math.min(left+tile,w-radius);x+=step){
     const i=y*w+x;
     const edge=Math.max(Math.abs(b[i]-b[i+radius]),Math.abs(b[i]-b[i+w*radius]));
     if(edge<15)continue;
     const change=patchError(a,b,i,i,w,radius);
     if(change<28)stable=true;
     const strength=Math.min(edge,change/4);
     if(change>90&&strength>strongest){
      strongest=strength;patch={i,x,y,limit:Math.min(100,change*.48)};
     }
    }
   }
   if(patch)patches.push(patch);
   if(stable)stableTiles++;
  }
 }
 return {patches,stableTiles};
}
function foregroundShift(previous,current,w,h,minimum,maximum,coarse){
 const a=luminance(previous),b=luminance(current),radius=Math.max(1,Math.round(w/160));
 const {patches,stableTiles}=movingPatches(a,b,w,h,radius);
 if(patches.length<8||(coarse&&stableTiles<8))return null;
 const scores=[];
 for(let d=minimum;d<=maximum;d++){
  if(Math.abs(d)<2)continue;
  let votes=0,support=0,left=w,right=0,top=h,bottom=0;
  for(const p of patches){
   const y=p.y+d;
   if(y<radius||y>=h-radius)continue;
   const error=patchError(a,b,p.i+d*w,p.i,w,radius);
   if(error>=p.limit)continue;
   support++;votes+=1-error/p.limit;
   left=Math.min(left,p.x);right=Math.max(right,p.x);
   top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
  }
  if(support>=8&&support>=patches.length*.18&&right-left>=w*.10&&bottom-top>=h*.08)
   scores.push({d,votes});
 }
 if(!scores.length)return null;
 scores.sort((x,y)=>y.votes-x.votes);
 const best=scores[0];
 if(best.votes<6)return null;
 const runner=scores.find(candidate=>Math.abs(candidate.d-best.d)>Math.max(2,radius));
 if(runner&&runner.votes>best.votes*.82)return null;
 return best.d;
}
// A fixed wallpaper can keep the best displacement at zero while messages move.
// Ignore small codec differences and isolated changes such as a blinking cursor.
function visiblyChanged(a,b){
 const threshold=Math.ceil(a.length/4*.01);
 let changed=0;
 for(let i=0;i<a.length;i+=4){
  const diff=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
  if(diff>72&&++changed>=threshold)return true;
 }
 return false;
}
function seam(data,w,h,base,lower){let lo=Math.max(3,lower,base-15),hi=Math.min(h-4,base+15),best=Infinity,chosen=Math.min(h-4,Math.max(3,lower,base));for(let y=lo;y<=hi;y++){let e=Math.abs(y-base)*2;for(let x=8;x<w-8;x+=2){let i=(y*w+x)*4;for(let c=0;c<3;c++)e+=Math.abs(data[i+c]-data[i-w*4+c])+Math.abs(data[i+c]-data[i+4+c])}if(e<best){best=e;chosen=y}}return chosen}
async function build(o){let {crop,w,h,fw,fh,percent,duration,startTime=0,endTime=duration,read,encode,onProgress=()=>{}}=o;
const clipStart=Math.max(0,Math.min(Number.isFinite(startTime)?startTime:0,duration));
const clipEnd=Math.max(clipStart,Math.min(Number.isFinite(endTime)?endTime:duration,duration));
let parts=[],total=0,previous=null,cut=Math.round(crop*percent/100),retained=null,residual=0,lastAttempt=clipStart,lastObserved=null,matches=0,retries=0,failed=0,initialFailures=0,reads=0;
const end=Math.max(clipStart,clipEnd-1/60),minimum=1/30;
async function commit(frame,pixels){let start=cut-pixels;if(start<0)throw Error('internal overlap range');let row=seam(frame.coarse,w,h,Math.round(h*percent/100),Math.ceil((start+2)*h/crop));let next=Math.max(start+1,Math.min(crop-1,Math.round(row*crop/h))),height=next-start;
const blob=await encode(frame,start,height);if(retained&&retained.release)retained.release();retained=frame;
parts.push({blob,h:height,time:frame.time,y:start});total+=height;cut=next;previous={time:frame.time,coarse:frame.coarse,fine:frame.fine};matches++;initialFailures=0;
}
async function visit(time,force=false,depth=0){const from=Math.max(lastAttempt,previous?previous.time:clipStart);let frame=await read(time);reads++;
try{if(!previous){parts=[{blob:await encode(frame,0,cut),h:cut,time:frame.time,y:0}];total=cut;if(retained&&retained.release)retained.release();retained=frame;previous={time:frame.time,coarse:frame.coarse,fine:frame.fine};lastObserved=frame.coarse;lastAttempt=time;return}
let max=Math.max(3,Math.floor(h*Math.min(.6,percent/100))),m=match(previous.coarse,frame.coarse,w,h,max);
let foreground=false;
if(m.shift<2||m.best>=20||m.ambiguous){
 let shift=foregroundShift(previous.coarse,frame.coarse,w,h,1-max,max-1,true);
 // For an ambiguous final sample, check the original fine features before
 // splitting time. The last scroll can be followed by several identical frames.
 if(shift===null&&depth===0&&time===end&&matches>0&&m.shift<2&&visiblyChanged(previous.coarse,frame.coarse)){
  const fineMax=Math.min(fh-2,Math.ceil(max*fh/h));
  const fineShift=foregroundShift(previous.fine,frame.fine,fw,fh,-fineMax,fineMax,false);
  if(fineShift>0)shift=fineShift*h/fh;
 }
 if(shift>0){
  // After a gap, a similar older message can mimic an upward displacement.
  // Check the most recent sampled interval for motion in the opposite direction.
  const recent=lastObserved&&lastAttempt>previous.time&&time>lastAttempt
   ?foregroundShift(lastObserved,frame.coarse,w,h,1-max,max-1,true):null;
  if(!(recent<0)){m={shift,best:0,ambiguous:false};foreground=true;}
 }
}
const changedTail=time===end&&matches>0&&m.shift<2&&visiblyChanged(previous.coarse,frame.coarse);
let risky=changedTail||m.best>=20||m.ambiguous||m.shift>=max*.72;
if(risky&&time-from>minimum*1.15&&depth<5){if(frame.release)frame.release();frame=null;retries++;let mid=(from+time)/2;await visit(mid,true,depth+1);await visit(time,force,depth+1);return}
if(m.best<20&&m.shift>=(force?2:20)&&!m.ambiguous){
 const center=m.shift*fh/h,lo=Math.max(0,Math.floor(center)-5),hi=Math.min(fh-2,Math.ceil(center)+5);
 let best=Infinity,shift=0;
 if(foreground){
  const fineShift=foregroundShift(previous.fine,frame.fine,fw,fh,lo,hi,false);
  if(fineShift!==null){best=0;shift=fineShift;}
 }else{
  for(let d=lo;d<=hi;d++){let s=score(previous.fine,frame.fine,fw,fh,d);if(s<best){best=s;shift=d}}
 }
let exact=(best<20?shift*crop/fh:m.shift*crop/h)+residual,pixels=Math.max(1,Math.round(exact));
// Subdivide before any source rows would fall outside the viewport.
if(pixels>cut&&time-from>minimum*1.15&&depth<5){if(frame.release)frame.release();frame=null;retries++;await visit((from+time)/2,true,depth+1);await visit(time,force,depth+1);return}
if(pixels<=cut){residual=exact-pixels;await commit(frame,pixels)}else failed++;
}else if(m.best>=20||m.ambiguous){failed++;if(matches===0&&++initialFailures>=4){parts=[{blob:await encode(frame,0,cut),h:cut,time:frame.time,y:0}];total=cut;if(retained&&retained.release)retained.release();retained=frame;previous={time:frame.time,coarse:frame.coarse,fine:frame.fine};residual=0;initialFailures=0}}
lastObserved=frame.coarse;lastAttempt=time;
}finally{if(frame&&frame!==retained&&frame.release)frame.release();onProgress({time,reads,matches,retries,failed})}}
try{await visit(clipStart);for(let t=clipStart+.25;t<end;t+=.25)await visit(t);if(end>lastAttempt)await visit(end,true);
if(!matches)throw Error('没有识别到连续滚动内容，请检查画面区域设置。');
const tailUnconfirmed=previous.time<end&&visiblyChanged(previous.coarse,lastObserved);
parts.push({blob:await encode(retained,cut,crop-cut),h:crop-cut,time:previous.time,y:cut});total+=crop-cut;return {parts,total,matches,retries,failed,reads,tailUnconfirmed}}finally{if(retained&&retained.release)retained.release()}}
root.ScrollshotCore={score,match,seam,build};
})(typeof globalThis==='object'?globalThis:this);
