'use strict';
const assert=require('node:assert/strict');
const {createCanvas}=require(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.cwd()]}));
require(process.env.SCROLLSHOT_TEST_CORE||'../core.js');
const width=480,height=720,duration=1.5;
function wallpaper(){
 const canvas=createCanvas(width,height),g=canvas.getContext('2d');
 g.fillStyle='#629875';g.fillRect(0,0,width,height);
 let seed=91;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<2200;i++){
  g.fillStyle=i%2?'#32593d':'#c7d5ad';
  const x=random()*width,y=random()*height;
  g.fillRect(x,y,2+random()*13,2+random()*8);
 }
 return canvas;
}
function messages(){
 const canvas=createCanvas(width,height*4),g=canvas.getContext('2d');
 for(let n=0,y=12;y<canvas.height;n++,y+=90+n%4*6){
  const x=n%2?265:38,w=110+23*(n%4);
  g.fillStyle=n%2?'#a0ef75':'#fff';g.fillRect(x,y,w,46);
  g.fillStyle='#263139';g.font='bold 17px sans-serif';g.fillText('Chat '+(n+1)+' at '+(n*7%59),x+6,y+25);
  g.fillStyle=['#48383c','#29788d','#4f459b'][n%3];g.fillRect(n%2?width-29:6,y,22,25);
 }
 return canvas;
}
const paper=wallpaper(),chat=messages(),frame=createCanvas(width,height),g=frame.getContext('2d');
function draw(mode,offset,frameNumber){
 g.fillStyle='#e8edeb';g.fillRect(0,0,width,height);
 if(mode==='plain'){g.drawImage(chat,0,-offset);return;}
 g.drawImage(paper,0,0);
 const y=mode==='reverse'?height-offset:mode==='static'?0:offset;
 if(mode==='blink'){
  if(frameNumber%2){g.fillStyle='white';g.fillRect(120,220,23,22);}
 }else g.drawImage(chat,0,-y);
}
function sample(canvas,w,h){
 const result=createCanvas(w,h),ctx=result.getContext('2d');
 ctx.drawImage(canvas,0,0,w,h);return ctx.getImageData(0,0,w,h).data;
}
async function test(mode,speed,clipDuration=duration){
 const parts=[];
 function pos(t) {
  if (mode === 'variable') {
   const seconds = Math.min(t,.5) * .4 + Math.max(0,Math.min(t,1)-.5)*1.8 + Math.max(0,t-1.25)*.7;
   return Math.round(seconds * speed);
  }
  if (mode === 'paused') t = Math.min(t,1);
  if (mode === 'held-tail') t = Math.min(t,duration-1/60);
  return Math.round(t * speed);
 }
 const output=await ScrollshotCore.build({crop:height,w:160,h:240,fw:width,fh:height,percent:45,duration:clipDuration,
  read:async time=>{
   draw(mode,pos(time),Math.round(time*24));
   if(mode==='cut'&&time>1.25){g.fillStyle='#dab576';g.fillRect(0,0,width,height);}
   return {time,coarse:sample(frame,160,240),fine:g.getImageData(0,0,width,height).data};
  },
  encode:async(f,y,h)=>{parts.push({offset:pos(f.time),y,h});return {};},
 });
 let stitched=0;
 for(const part of parts){
  assert(Math.abs(part.offset+part.y-stitched)<=2,mode+' missing or duplicate rows at '+stitched);
  stitched+=part.h;
 }
 assert.equal(output.tailUnconfirmed,mode==='cut',mode+' tail status');
 const lastTime=mode==='cut'?1.25:clipDuration-1/60;
 assert(Math.abs(output.total-(height+pos(lastTime)))<=2,mode+' final height '+output.total);
 return output.total;
}
async function main(){
 if(process.argv[2]==='--video-frames'){
  const {once}=require('node:events');
  for(let i=0;i<48;i++){
   draw('wallpaper',Math.round(i*240/24),i);
   const bytes=Buffer.from(g.getImageData(0,0,width,height).data.buffer);
   if(!process.stdout.write(bytes))await once(process.stdout,'drain');
  }
  return;
 }
 for(const [mode,speed] of [['wallpaper',252],['wallpaper',91],['plain',252],['variable',240],['plain',1080],['paused',252],['cut',252]]){
  console.log(mode,speed,await test(mode,speed));
 }
 console.log('held tail',await test('held-tail',252,3));
 for(const mode of ['static','reverse','blink']){
  await assert.rejects(test(mode,252),/没有识别到连续滚动/,mode);
  console.log(mode,'correctly rejected');
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
