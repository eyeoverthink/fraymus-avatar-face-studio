import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage()
 await p.setContent('<canvas style="width:360px;height:360px"></canvas>')
 const result=await p.evaluate(async code=>{
  const src=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  const {Performer}=await import(src)
  const actor=new Performer(document.querySelector('canvas'),'pi')
  actor.stage.full=true
  actor.cue('Welcome')
  const hand=actor.render(2000).pose.wave
  actor.character('sol').cue('Custom','A1:500 A3:90 A1:300')
  const blink=actor.render(580).pose.blink
  const sheet=actor.sheet(128).width
  actor.dispose()
  return {hand,blink,sheet}
 },readFileSync('Fraymus.mjs','utf8'))
 console.log(result)
 assert(result.hand>.9&&result.blink===1&&result.sheet===512)
}finally{await browser.close()}

