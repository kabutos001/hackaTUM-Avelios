import { attachBackground } from './background.js';
import { SimliClient, LogLevel } from 'simli-client';
const $ = id => document.getElementById(id);
let active = null;
function status(s){$('status').textContent=s;}
function add(who,text){if(!text)return;const p=document.createElement('p');p.textContent=who+': '+text;$('transcript').append(p);}
function stop(message='Interview ended'){
  const s=active;active=null;
  if(s){s.stopBackground?.();s.ws?.close();s.mic?.getTracks().forEach(t=>t.stop());s.ctx?.close().catch(()=>{});s.simli?.stop().catch(()=>{});}
  $('start').disabled=false;$('stop').disabled=true;$('provider').disabled=false;$('placeholder').hidden=false;
  $('video').srcObject=null;$('audio').srcObject=null;status(message);
}
function fail(s,e){if(active!==s)return;stop('Could not continue');$('error').textContent=e instanceof Error?e.message:String(e);}
async function json(url,body){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const data=await r.json();if(!r.ok)throw Error(data.error||data.message||('HTTP '+r.status));return data;
}
// Preserve incomplete groups across chunks: 3 samples at 24 kHz -> 2 at 16 kHz.
function to16(s,buf){
 const incoming=new Int16Array(buf);const a=new Int16Array(s.tail.length+incoming.length);a.set(s.tail);a.set(incoming,s.tail.length);
 const groups=Math.floor(a.length/3);const out=new Int16Array(groups*2);
 for(let i=0;i<groups;i++){out[2*i]=a[3*i];out[2*i+1]=Math.round((a[3*i+1]+a[3*i+2])/2);}
 s.tail=a.slice(groups*3);return new Uint8Array(out.buffer);
}
async function start(){
 if(active)return;
 const s={tail:new Int16Array(0),cut:false};active=s;$('error').textContent='';$('transcript').replaceChildren();$('start').disabled=true;$('stop').disabled=false;$('provider').disabled=true;
 try{
  status('Connecting…');
  const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  if(active!==s){mic.getTracks().forEach(t=>t.stop());return;}s.mic=mic;
  s.ctx=new AudioContext({sampleRate:16000});await s.ctx.resume();await s.ctx.audioWorklet.addModule('/pcm-processor.js');
  if(active!==s)return;
  const {session_token}=await json('/simli-token',{});
  if(active!==s)return;
  const simli=new SimliClient(session_token,$('video'),$('audio'),null,LogLevel.ERROR);s.simli=simli;
  simli.on('error',e=>fail(s,'Avatar error: '+e));
  simli.on('stop',()=>{if(active===s)stop('Avatar session ended');});
  simli.on('speaking',()=>{if(active===s)status('Maya is speaking…');});
  simli.on('silent',()=>{if(active===s)status('Listening…');});
  await simli.start();if(active!==s)return;$('placeholder').hidden=true;s.stopBackground=attachBackground($('video'),$('composite'),$('room'),text=>{$('room-state').textContent=text;});
  const created=await json('/api/training-sessions/',{patientId:'maya',provider:$('provider').value});
  if(active!==s)return;
  const ws=new WebSocket(new URL('/api/roleplay/ws',location.href).href.replace(/^http/,'ws'));s.ws=ws;ws.binaryType='arraybuffer';
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('VIP voice connection timed out')),15000);
    ws.onopen=()=>ws.send(JSON.stringify({session_id:crypto.randomUUID(),training_session_id:created.data.id,hands_free:true}));
    ws.onmessage=e=>{
      if(active!==s)return;
      if(e.data instanceof ArrayBuffer){if(!s.cut){const bytes=to16(s,e.data);if(bytes.length)simli.sendAudioData(bytes);}return;}
      let m;try{m=JSON.parse(e.data);}catch{return;}
      if(m.error){clearTimeout(timer);reject(Error(m.error));fail(s,m.error);return;}
      if(m.status==='connected'){clearTimeout(timer);resolve();}
      if(m.type==='interrupted'||m.type==='truncate'){simli.ClearBuffer();s.tail=new Int16Array(0);s.cut=m.type==='truncate';}
      if(m.type==='turn_complete'){s.cut=false;s.tail=new Int16Array(0);add('Doctor',m.user_transcript);add('Maya',m.response_text);}
    };
    ws.onerror=()=>{clearTimeout(timer);reject(Error('VIP WebSocket failed'));fail(s,'VIP WebSocket failed');};
    ws.onclose=()=>{clearTimeout(timer);reject(Error('VIP WebSocket closed'));if(active===s)stop('Voice connection ended');};
  });
  if(active!==s)return;
  const source=s.ctx.createMediaStreamSource(mic),worklet=new AudioWorkletNode(s.ctx,'pcm-processor');
  const mute=s.ctx.createGain();mute.gain.value=0;
  worklet.port.onmessage=e=>{if(active===s&&ws.readyState===WebSocket.OPEN&&e.data instanceof ArrayBuffer)ws.send(e.data);};
  source.connect(worklet);worklet.connect(mute);mute.connect(s.ctx.destination);status('Listening…');
 }catch(e){fail(s,e);}
}
$('start').onclick=start;$('stop').onclick=()=>stop();window.addEventListener('pagehide',()=>stop());
