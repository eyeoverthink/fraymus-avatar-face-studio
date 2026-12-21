import {clips,automatic} from '../src/motion.js'
const ollama='http://127.0.0.1:11434/api/'
export async function getModel(){
 try{
  const res=await fetch(ollama+'tags',{signal:AbortSignal.timeout(3000)})
  const installed=(await res.json()).models.map(m=>m.name).filter(n=>!n.toLowerCase().includes('cloud'))
  return [process.env.FRAYMUS_MODEL,'llama3.2:latest','fraymus-genesis:latest','qwen3:8b','gemma3:latest','llama3:latest'].find(n=>n&&installed.includes(n))||''
 }catch{return ''}
}
export async function reply({name='Mira',profile='',text='',history=[]}){
 const model=await getModel()
 if(!model)throw Error('No compatible Ollama model. Run npm start with a local model installed.')
 if(typeof text!=='string'||!text.trim())throw Error('Enter a line first.')
 const actions=Object.keys(clips)
 const messages=[
  {role:'system',content:'You are a performer called '+String(name).slice(0,32)+'. '+String(profile).slice(0,400)+' Answer the latest user message in character. Keep your spoken reply under 26 words. Return JSON with reply and action. Choose one action from '+actions.join(', ')+'.'},
  ...(Array.isArray(history)?history:[]).slice(-6).filter(m=>['assistant','user'].includes(m?.role)).map(m=>({role:m.role,content:String(m.content).slice(0,500)})),
  {role:'user',content:text.slice(0,500)}
 ]
 const response=await fetch(ollama+'chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   model,messages,stream:false,think:false,format:{type:'object',properties:{reply:{type:'string'},action:{type:'string',enum:actions}},required:['reply','action']},options:{temperature:.53,num_ctx:2048,num_predict:150}
 }),signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error('Ollama could not start '+model+'. Check available memory or choose another installed model.')
 const out=JSON.parse((await response.json()).message.content)
 if(typeof out.reply!=='string'||!out.reply.trim())throw Error('No spoken response. Try again.')
 return {model,reply:out.reply.trim().slice(0,160),action:actions.includes(out.action)?out.action:automatic(text)}
}


const option=values=>({type:'string',enum:values})
const palette=['#157b75','#cd4843','#864ec1','#705cb8','#4f7cc6','#efa730','#e8ded3','#313441','#d4719b','#63ac70','#633b2a','#141418']
const spec={name:{type:'string'},personality:{type:'string'},preset:option(['mira','pi','sol','nova']),
 headwear:option(['knit','fedora','none','curls']),jacket:option(palette),hatColor:option(palette),
 eyes:option(['#864b27','#327c52','#4778a4','#342325','#735195']),earrings:{type:'boolean'},goatee:{type:'boolean'},motion:option(Object.keys(clips))}
export async function design({text}){
 const model=await getModel()
 if(!model)throw Error('Start Ollama with a local model first.')
 if(typeof text!=='string'||!text.trim())throw Error('Describe the character to create.')
 const messages=[
  {role:'system',content:'Design a character for a family-friendly stylized vinyl figure studio. Choose only from the supported controls. Presets mira, pi and nova are human. sol is an emoji. Use the colors closest to the request. Give the personality as one short roleplaying instruction. Name must be short. Include a signature motion.'},
  {role:'user',content:text.slice(0,480)}
 ]
 const response=await fetch(ollama+'chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
  model,messages,stream:false,think:false,format:{type:'object',properties:spec,required:Object.keys(spec)},options:{temperature:.35,num_ctx:2048,num_predict:260}
 }),signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error('Could not generate a character on this device.')
 const o=JSON.parse((await response.json()).message.content)
 for(const [k,d] of Object.entries(spec))if(typeof o[k]!==d.type||(d.enum&&!d.enum.includes(o[k])))throw Error('Invalid design from model, please try again.')
 // Honor direct wardrobe color phrases even when the small model swaps swatches.
 const colors={teal:'#157b75',red:'#cd4843',purple:'#864ec1',violet:'#705cb8',blue:'#4f7cc6',yellow:'#efa730',gold:'#efa730',white:'#e8ded3',gray:'#313441',grey:'#313441',pink:'#d4719b',green:'#63ac70',brown:'#633b2a',black:'#141418',orange:'#e27e35'}
 for(const [,c,item] of text.toLowerCase().matchAll(/\b([a-z]+)\s+(?:knit\s+)?(fedora|cap|hat|beanie|jacket|hoodie|coat|eyes)\b/g)){
  if(!Object.hasOwn(colors,c))continue
  if(item==='eyes')o.eyes=colors[c]
  else if(['jacket','hoodie','coat'].includes(item))o.jacket=colors[c]
  else o.hatColor=colors[c]
 }
 const words=text.toLowerCase()
 if(/\bfedora\b/.test(words))o.headwear='fedora'
 if(/\bbeanie\b|\bknit cap\b/.test(words))o.headwear='knit'
 if(/\bno (hat|cap|headwear)\b/.test(words))o.headwear='none'
 if(/\bemoji\b/.test(words))o.preset='sol'
 const motion=automatic(text)
 if(motion!=='Idle')o.motion=motion
 return {model,preset:o.preset,profile:o.personality.slice(0,400),mode:o.motion,
   properties:{name:o.name.trim().slice(0,24)||'Star',coat:o.jacket,iris:o.eyes,cap:o.hatColor,hat:o.headwear,beard:o.goatee,earrings:o.earrings}}
}
