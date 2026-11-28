// Local video compositing only; no video frames are uploaded by this module.
const VERSION='0.10.22-rc.20250304';
const MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';
export function attachBackground(video,canvas,toggle,onState){
 let closed=false,frame=0,segmenter=null,loading=null,last=-1,previous=0;
 const ctx=canvas.getContext('2d'), mask=document.createElement('canvas'), mctx=mask.getContext('2d');
 const input=document.createElement('canvas'), ictx=input.getContext('2d');
 const bg=new Image();bg.src='/medical-room.svg';
 const original=()=>{canvas.hidden=true;video.classList.remove('composited');};
 function cancel(){cancelAnimationFrame(frame);frame=0;original();}
 function fallback(e){cancel();toggle.checked=false;onState('Original background · virtual background unavailable');console.warn('Virtual background:',e);}
 async function init(){
  const {FilesetResolver,ImageSegmenter}=await import('@mediapipe/tasks-vision');
  const files=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+VERSION+'/wasm');
  const task=await ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate:'CPU'},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false});
  if(closed){task.close();return;}segmenter=task;
 }
 function tick(now){
  if(closed||!toggle.checked)return;
  frame=requestAnimationFrame(tick);
  if(video.readyState<2||!video.videoWidth||video.currentTime===last||now-previous<66||!bg.complete||!bg.naturalWidth)return;
  last=video.currentTime;previous=now;
  try{
   const w=640,h=Math.round(w*video.videoHeight/video.videoWidth);
   if(input.width!==w||input.height!==h){input.width=w;input.height=h;canvas.width=w;canvas.height=h;}
   ictx.drawImage(video,0,0,w,h);
   segmenter.segmentForVideo(input,now,result=>{
    const confidence=result.confidenceMasks?.[0];if(!confidence)throw Error('No person mask');
    const mw=confidence.width,mh=confidence.height,values=confidence.getAsFloat32Array();
    if(mask.width!==mw||mask.height!==mh){mask.width=mw;mask.height=mh;}
    const data=mctx.createImageData(mw,mh);
    for(let i=0;i<values.length;i++){data.data[i*4+3]=Math.round(255*Math.max(0,Math.min(1,(values[i]-.25)/.55)));}
    mctx.putImageData(data,0,0);
    ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,w,h);
    ctx.drawImage(input,0,0,w,h);
    ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,w,h);
    ctx.globalCompositeOperation='destination-over';ctx.drawImage(bg,0,0,w,h);
    ctx.globalCompositeOperation='source-over';
    canvas.hidden=false;video.classList.add('composited');onState('Virtual examination room');
   });
  }catch(e){fallback(e);}
 }
 async function change(){
  cancel();if(closed)return;
  if(!toggle.checked){onState('Original background');return;}
  onState('Loading virtual room…');
  try{
   if(!segmenter){loading??=init().finally(()=>{loading=null;});await loading;}
   if(closed||!toggle.checked||!segmenter)return;
   cancel();last=-1;frame=requestAnimationFrame(tick);
  }catch(e){if(!closed)fallback(e);}
 }
 toggle.addEventListener('change',change);void change();
 return ()=>{closed=true;cancel();toggle.removeEventListener('change',change);segmenter?.close();onState('');};
}
