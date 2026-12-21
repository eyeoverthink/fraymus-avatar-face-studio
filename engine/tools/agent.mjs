import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import fs from 'node:fs/promises'
import path from 'node:path'
import {start,root,bytes} from './driver.mjs'
import {ids,channels,clips,defaults,say,automatic} from '../src/motion.js'
import {reply,design} from './ollama.mjs'
const server=new McpServer({name:'fraymus-character-studio',version:'1.0.0'})
let driver,queue=Promise.resolve()
const input=path.join(root,'inputs'),dir=path.join(root,'outputs')
await fs.mkdir(input,{recursive:true});await fs.mkdir(dir,{recursive:true})
async function call(method,...args){
 driver??=await start()
 return driver.call(method,...args)
}
function tool(name,description,fields,fn){
 server.tool(name,description,fields,params=>{
  const job=queue.then(()=>fn(params))
  queue=job.catch(()=>{})
  return job.then(value=>({content:[{type:'text',text:JSON.stringify(value)}]})).catch(error=>({isError:true,content:[{type:'text',text:error.message.slice(0,300)}]}))
 })
}
const file=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_ .-]{0,90}\.(jpe?g|png|webp)$/i)
const cell=z.enum(ids),take=z.enum(Object.keys(clips)),view=z.enum(['face','body','room'])
const filters={stylize:z.boolean().optional(),smooth:z.number().min(0).max(100).optional(),eye:z.number().min(0).max(35).optional(),sheen:z.number().min(0).max(16).optional(),warmth:z.number().min(0).max(35).optional()}
async function image(file){
 const f=path.join(input,file),s=await fs.lstat(f)
 if(!s.isFile()||s.isSymbolicLink()||s.size>16777216)throw Error('Choose a regular file in inputs under 16 MB.')
 const mime=path.extname(f).toLowerCase().slice(1).replace(/^jpg$/,'jpeg')
 return 'data:image/'+mime+';base64,'+(await fs.readFile(f)).toString('base64')
}
async function report(){return call('metrics')}
async function exportFile(type){
 const ext={frame:'png',sticker:'png',atlas:'zip',glb:'glb',gif:'gif',project:'json',metrics:'json'}[type]
 const data=await call('download',type),buf=bytes(data)
 const dest=path.join(dir,type+'-'+Date.now()+'.'+(type==='video'?data.startsWith('data:video/webm')?'webm':'mp4':ext))
 await fs.writeFile(dest,buf,{flag:'wx'})
 return {path:dest,bytes:buf.length,format:path.extname(dest).slice(1)}
}
tool('get_filter_schema','Describe the pose controls, timing grammar, local input directory and filters.',{},async()=>({
 input,output:dir,characters:['mira','pi','sol','nova','art','studio','original'],views:['face','body','room'],clips,cells:defaults(),
 grammar:'A1:500 A2:60 A3:90 A2:60 B2:400. Durations in ms, 20–10000 per cue, 60 s total.',
 filters:{eye:[0,35],smooth:[0,100],sheen:[0,16],warmth:[0,35],stylize:'boolean'},
 signed:['brow','gaze','turn','tilt','nod','stride','sway','smile'],channels
}))
tool('select_character','Load a built-in sculpt, emoji or portrait into this session.',{preset:z.enum(['mira','pi','sol','nova','art','studio','original']),view:view.optional()},async a=>{
 const config=await call('choose',a.preset);await call('setView',a.view||'face');return config
})
tool('deserialize_image','Measure the active rendered head, or load a portrait from inputs and measure its fitted head. Returns numeric data only.',{file:file.optional(),cell:cell.optional()},async a=>{
 if(a.file)await call('photo',await image(a.file),{stylize:false})
 if(a.cell)await call('select',a.cell)
 return report()
})
tool('apply_pure_code_pipeline','Fit a local JPEG, PNG or WebP in inputs, with optional clay, eye, smoothing, warmth and highlight parameters.',{file,...filters},async({file,...options})=>{
 await call('photo',await image(file),options)
 return {measurements:await report(),asset:await exportFile('sticker')}
})
tool('run_single_stage','Refit an opaque portrait with only one stylization control enabled. Also supports the cutout alone.',{file,stage:z.enum(['cutout','eye','smooth','sheen','warmth']),value:z.number().min(0).max(100).optional()},async({file,stage,value})=>{
 const settings={eye:0,smooth:0,sheen:0,warmth:0,stylize:stage!=='cutout'}
 if(settings.stylize)settings[stage]=Math.min(value??10,{eye:35,smooth:100,sheen:16,warmth:35}[stage])
 await call('photo',await image(file),settings)
 return {settings,report:await report(),asset:await exportFile('sticker')}
})
tool('evaluate_against_target','Compare current head height, coverage and cheek sRGB against numeric targets measured on an equivalent render.',{heightRatio:z.number().min(0).max(1),coverage:z.number().min(0).max(1),cheek:z.string().regex(/^#[a-f0-9]{6}$/i)},async t=>{
 const a=await report(),rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
 return {actual:a,deltaHeight:a.heightRatio-t.heightRatio,deltaCoverage:a.coverage-t.coverage,cheekRGBDistance:Math.hypot(...rgb(a.cheek.hex).map((v,i)=>v-rgb(t.cheek)[i]))}
})
tool('build_blind_spec_prompt','Return a brief derived from the measured render. Omits image bytes.',{},async()=>{
 const m=await report()
 return {brief:'Front-facing '+m.kind+' floating head, '+m.cell+'. Keep '+Math.round(m.heightRatio*100)+'% frame height on a transparent square. Upper head '+m.foreheadOrHat.hex+', cheek '+m.cheek.hex+', nose '+m.nose.hex+'.',metrics:m}
})
tool('hotswap_sprite_cell','Replace named pose channels in one atlas cell for future renders and animation.',{cell,pose:z.record(z.enum(channels),z.number().min(-1).max(1)),label:z.string().max(18).optional()},a=>call('updateCell',a.cell,a.pose,a.label))
tool('compile_cypher_sequence','Validate and load a timed pose sequence. Returns each start, duration and atlas rectangle.',{code:z.string().max(6000)},a=>call('setTake','Custom',a.code,false))
tool('perform_take','Load a named take or approximate speech cues. Use body or room to see gestures.',{take,view,script:z.string().max(160).optional()},async a=>{
 await call('setView',a.view);return call('setTake',a.take,a.script?say(a.script):null,false)
})
tool('design_character','Use local Ollama to choose an editable character, palette, personality and movement from a written brief.',{text:z.string().min(1).max(480)},async a=>{
 const result=await call('designCharacter',await design(a))
 await call('pause')
 return result
})
tool('agent_dialogue','Ask the local Ollama model for a spoken line and load its accompanying motion. Sends text to loopback only.',{name:z.string().max(32),profile:z.string().max(400),text:z.string().max(500)},async a=>{
 const result=await reply(a),hint=automatic(a.text)
 const action=hint!=='Idle'?hint:result.action==='Idle'?'Talk':result.action
 await call('setView','body')
 const t=await call('setTake',action,say(result.reply),false)
 return {...result,action,code:t.code}
})
tool('generate_sprite_atlas','Write a ZIP with 16 transparent head sprites, 4×4 atlas and JSON cue timings into outputs.',{},()=>exportFile('atlas'))
tool('export_character','Write one asset using the current session to a new file in outputs.',{type:z.enum(['frame','sticker','project','metrics','video','gif','glb','atlas'])},a=>exportFile(a.type))
async function finish(){await driver?.close();process.exit(0)}
process.stdin.on('end',finish)
process.on('SIGTERM',finish)
await server.connect(new StdioServerTransport())

