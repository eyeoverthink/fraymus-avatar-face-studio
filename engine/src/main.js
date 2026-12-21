import {Output,Mp4OutputFormat,WebMOutputFormat,BufferTarget,CanvasSource,canEncodeVideo} from 'mediabunny'
import {Stage,photoFit,telemetry} from './stage.js'
import {catalog} from './actor.js'
import {ids,channels,zero,defaults,clamp,sample,clips,say,automatic,compile} from './motion.js'
import {zipSync,strToU8} from 'fflate'
import {GIFEncoder,quantize,applyPalette} from 'gifenc'
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)],el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const presets={...catalog,art:{name:'Muse'},studio:{name:'Photo'},original:{name:'Pi • Ink'}}
const types=['art','studio','original','custom'],views=['face','body','room']
const signed=new Set(['brow','gaze','turn','tilt','nod','stride','sway','smile'])
let stage,opts,photo,source=null,key='mira',cells=defaults(),id='B2',draft,mode='Idle',take=compile(clips.Idle),time=0,playing=false,solo=false,strength=1,smooth=true,view='face',bg='dusk',timer,prev=0,busy=false,model='',generation=0
const fxDefault={stylize:true,eye:21,smooth:84,sheen:7,warmth:12}
let fx={...fxDefault}
function notice(s,ms=3700){
 clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=s
 if(ms)timer=setTimeout(()=>$('toast').hidden=true,ms)
}
function fail(e){notice(e.message||String(e),5600)}
const guard=fn=>async(...a)=>{try{await fn(...a)}catch(e){fail(e)}}
function range(root,title,value,min,max,fn,unit='%',step=1){
 const label=el('label',undefined,'range'),row=el('span',undefined,'row'),input=el('input'),out=el('span',undefined,'val')
 row.append(el('span',title),out)
 Object.assign(input,{type:'range',min,max,step,value});input.setAttribute('aria-label',title)
 function update(){out.textContent=input.value+unit;input.style.setProperty('--v',(input.value-min)*100/(max-min)+'%')}
 input.oninput=()=>{update();fn(+input.value)}
 update();label.append(row,input);$(root).append(label);return input
}
const current=()=>solo?{pose:cells[id].pose,phase:0,index:-1}:sample(time,take,cells,mode,strength,smooth)
function paint(){
 const {pose,phase,index}=current()
 stage.render(pose,phase)
 $('needle').style.left=time*100/take.duration+'%';$('seek').value=time
 $('clock').textContent=(time/1000).toFixed(2)
 const active=index===-1?id:take.frames[index].id
 for(const tile of $('atlas').children)tile.classList.toggle('selected',tile.dataset.cell===active)
}
function loop(ms){
 if(!busy&&playing&&ms-prev>=1000/60-1){
   time=(time+Math.min(145,ms-prev))%take.duration;prev=ms;paint()
 }
 requestAnimationFrame(loop)
}
function play(on){
 playing=on;prev=performance.now()
 if(on)solo=false
 $('play').classList.toggle('running',on)
 $('play').title=on?'Pause':'Play'
 paint()
}
function setTake(m,code,start=true){
 if(m!=='Custom'&&!Object.hasOwn(clips,m))throw Error('Unknown take')
 const t=compile(code??clips[m],cells)
 mode=m;take=t;time=0;solo=false;$('mode').value=m;$('code').value=t.code
 $('end').textContent=(t.duration/1000).toFixed(2);$('seek').max=t.duration-1
 $('segments').replaceChildren(...t.frames.map(f=>{
   const s=el('span',f.ms/t.duration>.045?f.id:'',f.id[0]);s.title=f.label+' · '+f.ms+' ms';s.style.flex=f.ms+' 1 0';return s
 }))
 play(start);return t
}
function select(cell){
 if(!ids.includes(cell))throw Error('Unknown pose')
 id=cell;solo=true;play(false)
 $('cell').textContent=id+'  ·  '+cells[id].label
}
function updateCell(cell,props,label){
 if(!ids.includes(cell))throw Error('Unknown pose')
 const p={...cells[cell].pose}
 for(const [name,v] of Object.entries(props)){
  if(!channels.includes(name)||!Number.isFinite(v)||v<(signed.has(name)?-1:0)||v>1)throw Error('Invalid pose channel '+name)
  p[name]=v
 }
 cells[cell]={label:String(label||cells[cell].label).slice(0,18),pose:p}
 take=compile(take.code,cells);sheet();select(cell)
 return cells[cell]
}
function sheet(){
 const sheet=stage.atlas(cells,118)
 $('atlas').style.setProperty('--sheet','url('+sheet.toDataURL()+')')
 $('atlas').replaceChildren(...ids.map((name,i)=>{
  const b=el('button'),tile=el('span',undefined,'thumbnail')
  tile.style.backgroundPosition=(i%4*100/3)+'% '+((i>>2)*100/3)+'%'
  b.dataset.cell=name;b.title=name+' · '+cells[name].label
  b.append(el('span',name,'cell-id'),tile,el('span',cells[name].label))
  b.onclick=()=>select(name);b.ondblclick=()=>openPose(name);b.disabled=busy
  return b
 }))
 paint()
}
function setView(v){
 if(!views.includes(v))throw Error('Unknown view')
 view=v;stage.full=v!=='face';stage.stage=v==='room'?'studio':bg
 for(const b of all('[data-view]'))b.classList.toggle('active',b.dataset.view===v)
 for(const b of all('[data-bg]'))if(b.tagName==='BUTTON')b.classList.toggle('active',b.dataset.bg===bg)
 $('stage').dataset.bg=bg;$('stage').classList.toggle('body',stage.full)
 $('lighting').style.visibility=v==='room'?'hidden':'visible'
 home()
}
function home(){stage.yaw=stage.pitch=0;stage.zoom=1;paint()}
let rebuildTimer
function rebuild(){
 stage.build(opts,photo);paint()
 clearTimeout(rebuildTimer);rebuildTimer=setTimeout(sheet,200)
}
function panel(){
 const portrait=opts.kind==='portrait',emoji=opts.kind==='emoji'
 $('model').hidden=portrait;$('filter').hidden=!portrait
 $('palette').replaceChildren();$('form').replaceChildren();$('fx').replaceChildren()
 $('current').textContent=opts.name;$('nickname').value=opts.name
 for(const b of $('characters').children)b.classList.toggle('active',b.dataset.character===key)
 $('kind').textContent=emoji?'EMOJI':'SCULPT'
 for(const [k,title] of Object.entries({skin:'Skin',iris:'Iris',cap:'Hat',coat:'Jacket',hair:'Hair'})){
  if((emoji&&k==='hair')||(!emoji&&k==='hair'&&opts.hat!=='curls')||k==='cap'&&opts.hat==='curls')continue
  const l=el('label'),i=el('input')
  i.type='color';i.value=opts[k];i.onchange=()=>{opts[k]=i.value;rebuild()}
  l.append(i,el('span',title));$('palette').append(l)
 }
 $('hat').value=opts.hat;$('extras').hidden=emoji
 for(const k of ['earrings','beard'])$(k).checked=opts[k]
 const sizes=portrait?['face','scale']:['eyes','face','scale']
 for(const k of sizes){
  range(portrait?'fx':'form',{eyes:'Eye size',face:'Face width',scale:'Head size'}[k],Math.round(100*opts[k]),k==='eyes'?80:88,k==='eyes'?116:110,v=>{
  opts[k]=v/100;rebuild()
  })
 }
 if(portrait){
  $('stylize').checked=fx.stylize
  const locked=['art','original'].includes(key)
  $('stylize').parentElement.hidden=locked;$('applyPhoto').hidden=locked
  if(!locked)for(const [k,title,max] of [['eye','Eye lift',35],['smooth','Smoothing',100],['sheen','Highlights',16],['warmth','Warmth',35]]){
    range('fx',title,fx[k],0,max,v=>fx[k]=v)
  }
 }
}
async function choose(k,url=null,style=fxDefault,custom=null){
 if(!Object.hasOwn(presets,k)&&k!=='custom')throw Error('Unknown character')
 const ticket=++generation
 const base=(k==='custom'?url:FACES[k])||null
 const portrait=types.includes(k)
 if(portrait&&!/^data:image\/(png|jpeg|webp);base64,/.test(base))throw Error('Choose a PNG, WebP or JPEG file.')
 const next=portrait?await photoFit(base,k,style):null
 if(ticket!==generation)return
 const config=custom||{...catalog[k==='original'?'pi':portrait?'mira':k],...(portrait?{kind:'portrait',hat:'none',name:presets[k]?.name||'Portrait'}:{})}
 stage.build(config,next);source=base;photo=next;opts=config;key=k;fx={...fxDefault,...style}
 clearTimeout(rebuildTimer);panel();home();sheet()
 $('history').replaceChildren();chatLog=[];return config
}
function thumbnails(){
 for(const [k,o] of Object.entries(presets)){
  const b=el('button'),im=el('img')
  if(catalog[k]){
    stage.build(o);im.src=stage.capture(cells[k==='sol'?'B3':'B1'].pose,0,142,{icon:true,full:false}).toDataURL()
  }else im.src=FACES[k]
  im.alt='';b.dataset.character=k;b.append(im,el('span',o.name))
  b.onclick=guard(()=>choose(k));$('characters').append(b)
 }
 stage.restore()
}
function show(panel,title){
 $('title').textContent=title;for(const s of all('dialog section'))s.hidden=s.id!==panel
 $('modal').showModal()
}
function draftPreview(){
 const p=$('preview'),ctx=p.getContext('2d');ctx.clearRect(0,0,p.width,p.height)
 ctx.drawImage(stage.capture(draft,0,188,{icon:true,full:false}),0,0);stage.restore();paint()
}
function openPose(k){
 select(k);show('editor','Edit pose   '+k)
 draft={...cells[k].pose};$('label').value=cells[k].label
 function refresh(){
  $('channels').replaceChildren()
  for(const name of channels)range('channels',name[0].toUpperCase()+name.slice(1),Math.round(draft[name]*100),signed.has(name)?-100:0,100,v=>{draft[name]=v/100;draftPreview()})
  draftPreview()
 }
 refresh()
 $('revert').onclick=()=>{const d=defaults()[k];draft=d.pose;$('label').value=d.label;refresh()}
 $('update').onclick=()=>{updateCell(k,draft,$('label').value.trim());$('modal').close()}
}
function metrics(){
 const img=stage.capture(cells[id].pose,0,512,{icon:true,full:false}),data=telemetry(img)
 stage.restore();paint()
 let tris=0,targets=new Set()
 stage.actor.head.traverse(o=>{if(o.geometry){tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;Object.keys(o.morphTargetDictionary||{}).forEach(k=>targets.add(k))}})
 return {character:opts.name,kind:opts.kind,cell:id,headTriangles:Math.round(tris),shapeKeys:[...targets],...data}
}
const snapshot=()=>({schema:'fraymus/1',key,source:key==='custom'?source:null,opts,fx,cells,mode,code:take.code,id,view,bg,strength,smooth,profile:$('profile').value,angle:[stage.yaw,stage.pitch,stage.zoom]})
async function restore(s){
 if(s.schema!=='fraymus/1'||!ids.includes(s.id)||!views.includes(s.view)||!['dusk','sun','plum','ink'].includes(s.bg))throw Error('Invalid Fraymus project')
 const t=compile(s.code)
 if(s.mode!=='Custom'&&!Object.hasOwn(clips,s.mode))throw Error('Missing take')
 const c=defaults()
 for(const k of ids){
   c[k].label=String(s.cells[k].label).slice(0,18)
   for(const name of channels){
    const v=s.cells[k].pose[name]
    if(!Number.isFinite(v))throw Error('Missing channel '+name)
    c[k].pose[name]=clamp(v,signed.has(name)?-1:0,1)
   }
 }
 const o=s.opts
 if(!o||!['sculpt','emoji','portrait'].includes(o.kind)||types.includes(s.key)!==(o.kind==='portrait')||!['none','knit','curls','fedora'].includes(o.hat))throw Error('Invalid character')
 for(const k of ['cap','skin','hair','iris','coat'])if(!/^#[a-f0-9]{6}$/i.test(o[k]))throw Error('Invalid color')
 for(const k of ['face','eyes','scale'])if(!(o[k]>=.8&&o[k]<=1.16))throw Error('Invalid size')
 o.name=String(o.name).slice(0,32)
 const f={stylize:!!s.fx.stylize}
 for(const k of ['eye','smooth','sheen','warmth'])f[k]=clamp(Number(s.fx[k])||0,0,100)
 await choose(s.key,s.source,f,o)
 cells=c;bg=s.bg;strength=clamp(+s.strength||0,0,1.3);smooth=$('ease').checked=!!s.smooth
 $('profile').value=String(s.profile).slice(0,400)
 intensity();setView(s.view)
 if(Array.isArray(s.angle)&&s.angle.length===3&&s.angle.every(Number.isFinite)){
  stage.yaw=s.angle[0];stage.pitch=clamp(s.angle[1],-.61,.61);stage.zoom=clamp(s.angle[2],.65,1.5)
 }
 sheet();setTake(s.mode,t.code,false);select(s.id)
}
function intensity(){
 $('intensity').replaceChildren()
 range('intensity','Motion strength',Math.round(strength*100),0,130,v=>{strength=v/100;solo=false;paint()})
}
function frame(ms,size=512,kind='frame'){
 const {pose,phase}=ms==null?current():sample(ms,take,cells,mode,strength,smooth)
 const sticker=kind==='sticker'
 const c=stage.capture(pose,phase,size,{icon:sticker,full:!sticker&&stage.full,front:sticker,room:!sticker&&view==='room'})
 if(!sticker&&view!=='room'){
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(size*.5,size*.42,2,size*.5,size*.5,size*.67)
  const colors={dusk:['#5a928a','#192a33'],plum:['#ab8db6','#302a3e'],sun:['#ffddad','#a6503e'],ink:['#576374','#171a1f']}[bg]
  g.addColorStop(0,colors[0]);g.addColorStop(1,colors[1]);ctx.globalCompositeOperation='destination-over'
  if(stage.full){
    ctx.save();ctx.translate(size/2,size*.928);ctx.scale(1,.13)
    const s=ctx.createRadialGradient(0,0,2,0,0,size*.211);s.addColorStop(0,'#0007');s.addColorStop(1,'#0000');ctx.fillStyle=s
    ctx.fillRect(-size/2,-size/2,size,size);ctx.restore()
  }
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size)
 }
 return c
}
const png=c=>new Promise((res,rej)=>c.toBlob(v=>v?res(v):rej(Error('PNG capture failed'))))
const json=x=>JSON.stringify(x,null,2)
async function pack(){
 const size=256,c=stage.atlas(cells,size),tile=document.createElement('canvas')
 tile.width=tile.height=size
 const bytes=async c=>new Uint8Array(await (await png(c)).arrayBuffer())
 const files={'atlas.png':await bytes(c),'take.json':strToU8(json({schema:'fraymus-atlas/1',name:opts.name,size,columns:4,rows:4,cells,mode,strength,smooth,...take}))}
 for(let i=0;i<16;i++){
  const ctx=tile.getContext('2d');ctx.clearRect(0,0,size,size)
  ctx.drawImage(c,-size*(i%4),-size*(i>>2))
  files['sprites/'+ids[i]+'.png']=await bytes(tile)
 }
 return new Blob([zipSync(files,{level:1})],{type:'application/zip'})
}
async function gif(){
 const g=GIFEncoder(),n=Math.max(2,Math.min(200,Math.ceil(take.duration*.015))),size=352
 for(let i=0;i<n;i++){
   const c=frame(take.duration*i/n,size)
   const data=c.getContext('2d').getImageData(0,0,size,size).data
   const palette=quantize(data,256),indices=applyPalette(data,palette)
   const delay=10*(Math.round((i+1)*take.duration/n/10)-Math.round(i*take.duration/n/10))
   g.writeFrame(indices,size,size,{palette,delay:Math.max(20,delay),repeat:0})
   if(i%4===0){notice('Rendering loop · '+(i+1)+' / '+n,0);await wait(1)}
 }
 g.finish();return new Blob([g.bytes()],{type:'image/gif'})
}
async function video(){
 const size=640,dimensions={width:size,height:size,bitrate:3400000}
 const avc=await canEncodeVideo('avc',dimensions)
 if(!avc&&!await canEncodeVideo('vp9',dimensions))throw Error('This browser has no compatible video encoder. Choose GIF or GLB instead.')
 const output=new Output({format:avc?new Mp4OutputFormat():new WebMOutputFormat(),target:new BufferTarget()})
 const target=el('canvas');target.width=target.height=size
 const ctx=target.getContext('2d'),track=new CanvasSource(target,{codec:avc?'avc':'vp9',bitrate:dimensions.bitrate})
 const n=Math.max(1,Math.round(take.duration*.024)),step=take.duration/n/1000
 output.addVideoTrack(track)
 await output.start()
 try{
  for(let i=0;i<n;i++){
   ctx.drawImage(frame(1000*step*i,size),0,0)
   await track.add(i*step,step)
   if(i%4===0){notice('Encoding film · '+(i+1)+' / '+n,0);await wait(1)}
  }
  await output.finalize()
  return new Blob([output.target.buffer],{type:avc?'video/mp4':'video/webm'})
 }catch(e){await output.cancel().catch(()=>{});throw e}
}
const extensions={video:'mp4',gif:'gif',frame:'png',sticker:'png',atlas:'zip',glb:'glb',metrics:'json',project:'json'}
async function output(type){
 if(!Object.hasOwn(extensions,type))throw Error('Unknown export')
 if(busy)throw Error('An export is already running')
 clearTimeout(rebuildTimer);busy=true
 document.querySelector('main').inert=true;document.querySelector('header').inert=true
 try{
  if(type==='gif')return await gif()
  if(type==='video')return await video()
  if(type==='glb')return new Blob([await stage.glb(take,cells,mode,strength,smooth,stage.full)],{type:'model/gltf-binary'})
  if(type==='atlas')return await pack()
  if(type==='metrics'||type==='project')return new Blob([json(type==='project'?snapshot():metrics())],{type:'application/json'})
  return await png(frame(null,1024,type))
 }finally{
  busy=false;prev=performance.now();$('toast').hidden=true
  document.querySelector('main').inert=false;document.querySelector('header').inert=false
  stage.restore();sheet()
 }
}
async function download(type){
 $('modal').close();notice('Preparing export…',0)
 const blob=await output(type),url=URL.createObjectURL(blob)
 const link=el('a');link.href=url;link.download=opts.name.replace(/[^\w-]/g,'_')+'-'+type+'.'+(blob.type==='video/webm'?'webm':extensions[type])
 link.click();setTimeout(()=>URL.revokeObjectURL(url),15000)
 notice('Exported '+link.download)
}
const dataURL=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})


function chatLine(text,me=false){
 $('history').append(el('div',text,me?'me':'them'));$('history').scrollTop=$('history').scrollHeight
}
function updateStatus(){
 const b=$('brain').value
 $('agentState').textContent=b==='script'?'Approximate lip timing for up to 160 characters.':b==='dialogue'?model?'Connected locally · '+model:'Start Ollama and run npm start to use local dialogue.':'Offline commands include smile, wink, wave, dance and walk.'
 $('send').disabled=b==='dialogue'&&!model
 $('message').placeholder=b==='command'?'Try “Wave hello”, “Dance” or “Wink”':b==='script'?'Enter a line to perform…':'Talk to '+opts.name+'…'
}
async function detectAgent(){
 if(location.protocol==='http:'&&location.hostname==='127.0.0.1'){
  try{model=(await (await fetch('/status')).json()).model||''}catch{model=''}
 }
 if(model){$('brain').value='dialogue';$('designer').hidden=false}
 updateStatus()
}
let chatLog=[]
async function perform(){
 const text=$('message').value.trim(),b=$('brain').value,token=generation
 if(!text)return notice('Write a direction or a line first.')
 $('send').disabled=true;$('message').value='';chatLine(text,true)
 try{
  let action=automatic(text),reply=''
  if(b==='command'){
   if(/^[A-D][1-4]:/i.test(text)){setTake('Custom',text);chatLine('Playing '+take.frames.length+' cues.');return}
   if(action==='Idle'&&!/idle/i.test(text)){chatLine('Try “Smile”, “Walk”, “Dance” or “Wave hello”. Use Read my script to animate dialogue.');return}
  }
  if(b==='dialogue'){
   $('agentState').textContent='Thinking on this device…'
   const res=await fetch('/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:opts.name,profile:$('profile').value,text,history:chatLog})})
   const answer=await res.json()
   if(token!==generation)return
   if(!res.ok)throw Error(answer.error||'Local dialogue unavailable.')
   reply=answer.reply;if(action==='Idle')action=answer.action
   chatLog=[...chatLog,{role:'user',content:text},{role:'assistant',content:reply}].slice(-6)
  }
  if(b==='script')reply=text.slice(0,160)
  if(['Walk','Welcome','Dance'].includes(action)&&!stage.full)setView('body')
  if(reply){
   const part=compile(say(reply),cells)
   const chosen=['Idle','Talk'].includes(action)?'Talk':action
   setTake(chosen,part.code)
   chatLine(reply+'  ·  '+chosen)
   if($('voice').checked&&window.speechSynthesis){
    speechSynthesis.cancel()
    const u=new SpeechSynthesisUtterance(reply),local=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))
    if(local){u.voice=local;speechSynthesis.speak(u)}else notice('No local English voice is installed. Mouth animation is playing.')
   }
  }else{setTake(action);chatLine(opts.name+'  ·  '+action)}
 }catch(e){chatLine(e.message)}finally{updateStatus()}
}
async function designCharacter(result){
 const {preset,properties,mode:m,profile}=result
 if(!Object.hasOwn(catalog,preset))throw Error('Invalid preset')
 await choose(preset,null,fxDefault,{...catalog[preset],...properties})
 $('profile').value=profile;setView('body');setTake(m,null,true)
 return {name:opts.name,profile,mode,opts}
}
function wire(){
 $('designer').onclick=()=>{show('designPanel','Design with local AI');$('designState').textContent='Runs on this device with '+model}
 $('generate').onclick=async()=>{
  const text=$('brief').value.trim()
  if(!text){$('designState').textContent='Write your character idea first.';return}
  $('generate').disabled=true;$('designState').textContent='Sketching a character with '+model+'…'
  const controller=new AbortController()
  $('modal').addEventListener('close',()=>controller.abort(),{once:true})
  try{
   const res=await fetch('/design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal:controller.signal})
   const result=await res.json()
   if(!res.ok)throw Error(result.error)
   await designCharacter(result)
   $('modal').close();notice('Created '+opts.name+' · '+mode)
  }catch(e){$('designState').textContent=e.message}
  finally{$('generate').disabled=false}
 }
 for(const b of all('[data-view]'))b.onclick=()=>setView(b.dataset.view)
 for(const b of all('button[data-bg]'))b.onclick=()=>{bg=b.dataset.bg;$('stage').dataset.bg=bg;for(const s of all('button[data-bg]'))s.classList.toggle('active',s===b)}
 for(const b of all('[data-tab]'))b.onclick=()=>{
  for(const t of all('[data-tab]')){$(t.dataset.tab).hidden=t!==b;t.classList.toggle('active',t===b)}
  updateStatus()
 }
 $('nickname').oninput=()=>{opts.name=$('current').textContent=$('nickname').value.trim()||'Actor'}
 $('brain').onchange=updateStatus;$('send').onclick=guard(perform)
 $('message').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('send').click()}}
 for(const k of ['hat','beard','earrings'])$(k).onchange=()=>{opts[k]=k==='hat'?$(k).value:$(k).checked;rebuild();panel()}
 $('reset').onclick=guard(()=>choose(key,source))
 $('upload').onclick=()=>$('photo').click()
 $('photo').onchange=guard(async()=>{
  const f=$('photo').files[0];$('photo').value=''
  if(!f)return
  if(f.size>16*1024*1024)throw Error('Choose an image smaller than 16 MB.')
  await choose('custom',await dataURL(f))
 })
 $('applyPhoto').onclick=guard(()=>choose(key,source,{...fx,stylize:$('stylize').checked},opts))
 $('load').onclick=()=>$('project').click()
 $('project').onchange=guard(async()=>{
  const f=$('project').files[0];$('project').value=''
  if(!f)return
  if(f.size>24*1024*1024)throw Error('That file is too large.')
  await restore(JSON.parse(await f.text()));notice('Project loaded')
 })
 $('save').onclick=guard(()=>download('project'))
 $('report').onclick=guard(()=>{$('numbers').textContent=json(metrics());show('metrics','Geometry & color')})
 $('export').onclick=()=>show('exportPanel','Export')
 for(const b of all('[data-export]'))b.onclick=guard(()=>download(b.dataset.export))
 $('atlasZip').onclick=guard(()=>download('atlas'))
 $('close').onclick=()=>$('modal').close()
 $('edit').onclick=()=>openPose(id)
 $('insert').onclick=guard(()=>{
  const s=$('code').value.trim()+' '+id+':'+$('duration').value
  const t=compile(s,cells)
  setTake('Custom',s,false);time=t.frames.at(-1).start+t.frames.at(-1).ms*.85;paint()
  $('code').scrollTop=$('code').scrollHeight
 })
 $('compile').onclick=guard(()=>setTake('Custom',$('code').value))
 for(const k of [...Object.keys(clips),'Custom'])$('mode').add(new Option(k,k))
 $('mode').onchange=guard(()=>{
  const m=$('mode').value
  if(['Dance','Walk','Welcome'].includes(m)&&!stage.full)setView('body')
  setTake(m,clips[m]||$('code').value)
 })
 $('ease').onchange=()=>{smooth=$('ease').checked;paint()}
 $('play').onclick=guard(()=>{
  if($('code').value.trim()!==take.code)setTake('Custom',$('code').value)
  else play(!playing)
 })
 $('seek').oninput=()=>{time=+$('seek').value;solo=false;play(false)}
 $('step').onclick=()=>{const next=take.frames[(current().index+1)%take.frames.length];time=next.start+next.ms*.8;solo=false;play(false)}
 document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target===document.body&&!$('modal').open&&!busy){e.preventDefault();$('play').click()}
 })
 const c=$('viewport')
 let drag=null
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,stage.yaw,stage.pitch]}
 c.onpointermove=e=>{
  if(!drag)return
  stage.yaw=drag[2]+(e.clientX-drag[0])*.009;stage.pitch=clamp(drag[3]+(e.clientY-drag[1])*.007,-.61,.61);paint()
 }
 c.onlostpointercapture=()=>drag=null
 function zoom(v){stage.zoom=clamp(stage.zoom+v,.65,1.5);paint()}
 c.onwheel=e=>{e.preventDefault();zoom(-Math.sign(e.deltaY)*.06)}
 $('home').onclick=home;$('plus').onclick=()=>zoom(.1);$('minus').onclick=()=>zoom(-.1)
 new ResizeObserver(()=>{if(!busy){stage.resize();paint()}}).observe(c)
}
async function init(){
 stage=new Stage($('viewport'));stage.resize()
 thumbnails();wire();intensity()
 await choose('mira');setView('face');select('B2');setTake('Idle',null,!matchMedia('(prefers-reduced-motion: reduce)').matches)
 $('loadscreen').hidden=true
 window.fraymus={
  choose,setTake,select,setView,updateCell,metrics,restore,snapshot,designCharacter,
  photo:(url,f={})=>choose('custom',url,f),
  pause:()=>play(false),
  frame:(ms,size=512,style='frame')=>{const uri=frame(ms,size,style).toDataURL();stage.restore();paint();return uri},
  download:async type=>dataURL(await output(type)),
  inspect:()=>({key,mode,view,playing,time,id,pose:current().pose,take}),
  sheet:size=>{const c=stage.atlas(cells,size);paint();return c.toDataURL()}
 }
 requestAnimationFrame(loop);detectAgent()
}
init().catch(e=>{$('loadscreen').textContent='Unable to start WebGL 2. '+e.message;console.error(e)})
