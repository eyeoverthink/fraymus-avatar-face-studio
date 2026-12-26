import http from 'node:http'
import {serveStudio} from './service.mjs'
import {shelf} from './bridge-shelf.mjs'
const port=Number(process.env.FRAYMUS_PORT||4816),host='127.0.0.1:'+port,base='http://'+host
const file=new URL('../Fraymus Character Studio.html',import.meta.url)
// Finished work also goes on a shelf the Fraymus Bridge can carry from, and what comes over it is one press away
const works=shelf('face',{right:330,takes:{image:{to:'#photo',says:'Look at the portrait.'},audio:{to:'#recording',says:'Press Play to hear the character speak it. A minute at most.'}}})
const s=http.createServer(async(req,res)=>await works.answer(req,res)||serveStudio(req,res,file,port,'',works.dress))
s.on('error',async err=>{
 if(err.code==='EADDRINUSE'){
  try{const a=await (await fetch(base+'/status')).json();if(a.app==='Fraymus Character Studio'){console.log('Studio is ready at '+base);return}}catch{}
 }
 console.error(err.message);process.exitCode=1
})
s.listen(port,'127.0.0.1',()=>{console.log('Fraymus Character Studio is running at '+base+'. Press Ctrl+C to stop.\nFinished pictures and films also go on the bridge shelf: '+works.dir)})

