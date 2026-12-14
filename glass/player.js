// Renderer modules from jeremysball/lustreware-glass at 4d1026b0.
// Only the module extensions have changed. See the MIT notice in index.html.
import { createLuminousLens } from './luminous-lens.js'
import { createDarkLens } from './dark-lens.js'

const $=id=>document.getElementById(id), seek=$('seek'), play=$('play'), canvas=document.querySelector('canvas')
const bg=document.createElement('canvas'),g=canvas.getContext('2d'),b=bg.getContext('2d',{willReadFrequently:true})
const light=createLuminousLens(),dark=createDarkLens()

// The loop is synthesized once. Drawing and playback use the same samples.
const rate=24000, sample=new Float32Array(rate*12), sine=x=>Math.sin(2*Math.PI*x)
function tone(start, freq, vol, tail, pan=0){
  for(let i=0;i<rate*tail*5;i++){
    const t=i/rate
    const env=vol*(1-Math.exp(-t*200))*Math.exp(-t/tail)
    const y=sine(freq*t)+.34*sine((2.005+pan*.002)*freq*t)*Math.exp(-t*4)+.1*sine(3.001*freq*t)
    sample[(Math.round(start*rate)+i)%sample.length]+=env*y
  }
}
const score=[[38,57,64,69,73,76],[35,54,61,66,69,73],[31,55,62,66,69,74],[33,57,64,68,71,76]]
function hz(n){return 440*2**((n-69)/12)}
score.forEach(([low,...notes],k)=>{
  let t=k*3
  tone(t,hz(low),.24,.68);tone(t+1.5,hz(low+12),.10,.52)
  ;[0,2,3,1,4,2,1,3].forEach((v,j)=>{
    const a=t+.375*j+(j % 2 ? .03 : 0),pitch=hz(notes[v])
    tone(a,pitch,[.18,.06,.13,.065,.16,.074,.12,.04][j],.29,.5)
    tone(a+.5625,pitch*.999,.035,.38,-.3)
  })
})
let samples=sample,length=12,buffer=null,ctx=null,voice=null,offset=4.79,epoch=0,mode='luminous',drag=false,revision=0
let w,h,d,pad,r,job=0,active=false,serial=0
const fmt=(val,frac=false)=>{let cs=Math.round(val*100);return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+(frac?'.'+String(cs%100).padStart(2,'0'):'')}
function now(){return voice?(offset+ctx.currentTime-epoch)%length:offset}

// Only rebuild the unmodified scene when its size or the audio changes.
function build(){
  d=Math.min(2,window.devicePixelRatio||1)
  w=canvas.width=bg.width=Math.round(canvas.clientWidth*d);h=canvas.height=bg.height=Math.round(canvas.clientHeight*d)
  if(!w||!h)return
  revision++
  pad=Math.round(w*.043);r=Math.round(Math.min(w*.158,h*.335))
  b.fillStyle='#000';b.fillRect(0,0,w,h)
  const span=w-2*pad, count=Math.floor(span/(w/d<480?3.35:4.6))
  let peaks=[],top=.0001
  for(let j=0;j<count;j++){
    let p=0
    for(let k=Math.floor(j*samples.length/count);k<(j+1)*samples.length/count&&k<samples.length;k++)p=Math.max(p,Math.abs(samples[k]))
    peaks.push(p);top=Math.max(top,p)
  }
  const grad=b.createLinearGradient(pad,0,w-pad,0)
  ;['#6567ed','#a878ff','#f557a7','#ff995e'].forEach((v,i)=>grad.addColorStop(i/3,v))
  b.lineCap='round';b.strokeStyle=grad;b.lineWidth=Math.max(1,span/count*.48)
  b.beginPath()
  peaks.forEach((v,j)=>{let x=pad+(j+.5)*span/count,y=Math.max(d,h*.304*(v/top)**.87);b.moveTo(x,h/2-y);b.lineTo(x,h/2+y)})
  b.stroke()
  for(let j=0;j<=48;j++){
    const x=Math.round(pad+span*j/48), size=d*(j%12===0?10:j%4===0?6:3)
    b.fillStyle=j%12===0?'#939399':'#434347'
    b.fillRect(x,h*.92,Math.max(1,d),size)
    b.fillRect(x,h*.08-size,Math.max(1,d),size)
  }
  draw()
}

// Draw the playhead after the lens so the position stays precise.
function draw(){
  if(!w||!h)return
  const s=now(),x=pad+(w-2*pad)*s/length,y=h/2
  g.drawImage(bg,0,0)
  const o={x,y,radius:r,revision,time:s,fast:!!voice||drag,edge:'#654dff',tone:'#e3117d',hot:'#ffad7d',bloom:.76,shine:1,refraction:1.35}
  if(mode==='luminous')light(g,bg,o)
  else if(mode!=='off')dark(g,bg,{...o,finish:mode,edge:'#498fff',tone:'#ff4f6b',hot:'#ffbb69'})
  g.fillStyle='#fff'
  for(let f of [-1,1])g.fillRect(Math.round(x-d*.75),y+f*.42*h,1.5*d,f*11*d)
  g.fillRect(Math.round(x-d*.5),y-r*.95,Math.max(1,d),1.9*r)
  $('now').textContent=fmt(s,true);seek.value=s;seek.setAttribute('aria-valuetext',s.toFixed(2)+' seconds')
}
function frame(){draw();if(voice)job=requestAnimationFrame(frame)}

function state(on){
  $('icon').setAttribute('d',on?'M5 4H10V20H5Z M14 4H19V20H14Z':'M6 3L21 12L6 21Z')
  play.setAttribute('aria-label',on?'Pause':'Play')
}
function stop(){
  cancelAnimationFrame(job)
  if(voice){offset=now();voice.stop();voice.disconnect();voice=null}
  state(false)
}
function start(){
  if(!buffer){buffer=ctx.createBuffer(1,sample.length,rate);buffer.copyToChannel(sample,0)}
  if(offset>=length)offset=0
  voice=ctx.createBufferSource();voice.buffer=buffer;voice.loop=true;voice.connect(ctx.destination)
  epoch=ctx.currentTime;voice.start(epoch,offset);state(true);frame()
}
function audio(){return ctx??=new (window.AudioContext||window.webkitAudioContext)()}
play.onclick=async()=>{
  if(voice){stop();draw();return}
  if(active||drag)return
  active=true
  try{await audio().resume();start()}catch{ $('note').textContent='Playback is unavailable here. Open this page in a browser to hear it.' }
  finally{active=false}
}
function move(v){
  const restart=!!voice;stop();offset=Math.max(0,Math.min(length,v));if(restart)start();else draw()
}

// Avoid restarting the audio on every pointer move.
let continueAfterDrag=false
function place(e){
  const rect=canvas.getBoundingClientRect()
  move(length*((e.clientX-rect.left)*w/rect.width-pad)/(w-2*pad))
}
seek.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;e.preventDefault();seek.setPointerCapture(e.pointerId);continueAfterDrag=!!voice;stop();drag=true;place(e)}
seek.onpointermove=e=>{if(drag&&seek.hasPointerCapture(e.pointerId))place(e)}
seek.onlostpointercapture=()=>{drag=false;if(continueAfterDrag&&!voice)start();else draw();continueAfterDrag=false}
seek.oninput=()=>{if(!drag)move(Number(seek.value))}
seek.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();move(now()+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1)*(e.shiftKey?1:.1))
}
const switches=[...document.querySelectorAll('[data-lens]')]
for(const btn of switches)btn.onclick=()=>{mode=btn.dataset.lens;switches.forEach(x=>x.setAttribute('aria-pressed',x===btn));draw()}

function track(buf,name){
  stop();buffer=buf;samples=buf?buf.getChannelData(0):sample;length=buf?buf.duration:12;offset=buf?0:4.79
  seek.max=length;$('total').textContent=' / '+fmt(length);$('reset').hidden=!buf;$('note').textContent=name;build()
}
const initial=$('note').textContent
$('reset').onclick=()=>{serial++;track(null,initial)}
$('load').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value=''
  let id=++serial
  if(file.size>20*1024*1024){$('note').textContent='Choose an audio clip under 20 MB.';return}
  $('note').textContent='Reading audio on this device…'
  try{
    let buf=await audio().decodeAudioData(await file.arrayBuffer())
    if(id!==serial)return
    if(!buf.duration)throw Error()
    track(buf,file.name+' · '+(buf.numberOfChannels>1?'Left channel shown. ':'')+'Audio stays on this device.')
  }catch{if(id===serial)$('note').textContent='Couldn’t open that file. Try a short MP3 or WAV.'}
}
const resize = new ResizeObserver(build)
$('fallback').hidden = true
try {
  build()
  resize.observe(canvas)
} catch (error) {
  $('fallback').hidden = false
  throw error
}
