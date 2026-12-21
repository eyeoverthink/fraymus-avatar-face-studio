import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {getModel,reply,design,portraitGrade,visionModel} from './ollama.mjs'
const port=Number(process.env.FRAYMUS_PORT||4816),host='127.0.0.1:'+port,base='http://'+host
const file=new URL('../Fraymus Character Studio.html',import.meta.url)
const s=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 const send=(status,payload,type='application/json')=>{
  res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(payload):payload)
 }
 try{
  if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!==base))return send(403,{error:'Local access only'})
  if(req.method==='GET'&&req.url==='/')return send(200,await readFile(file),'text/html; charset=utf-8')
  if(req.method==='GET'&&req.url==='/status')return send(200,{app:'Fraymus Character Studio',model:await getModel(),vision:await visionModel()})
  if(req.method==='GET'&&req.url==='/favicon.ico')return send(204,'','image/x-icon')
  if(req.method==='POST'&&['/agent','/design','/grade'].includes(req.url)){
    if(req.headers.origin!==base||req.headers['content-type']!=='application/json')return send(403,{error:'Use the studio on localhost.'})
    let content=''
    req.setEncoding('utf8')
    for await(const chunk of req){content+=chunk;if(content.length>(req.url==='/grade'?165000:10000))return send(413,{error:'Message too long.'})}
    return send(200,await (req.url==='/grade'?portraitGrade:req.url==='/design'?design:reply)(JSON.parse(content)))
  }
  send(404,{error:'Unknown request'})
 }catch(e){send(502,{error:e.message.slice(0,185)})}
})
s.on('error',async err=>{
 if(err.code==='EADDRINUSE'){
  try{const a=await (await fetch(base+'/status')).json();if(a.app==='Fraymus Character Studio'){console.log('Studio is ready at '+base);return}}catch{}
 }
 console.error(err.message);process.exitCode=1
})
s.listen(port,'127.0.0.1',()=>{console.log('Fraymus Character Studio is running at '+base+'. Press Ctrl+C to stop.')})

