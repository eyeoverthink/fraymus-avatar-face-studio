import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {makeActor,V} from './actor.js'
import {Room} from '../../src/room.js'
import {zero,sample,ids} from './motion.js'
import {canvas,analyze,cutout} from '../../src/matte.js'
import {Filter} from '../../src/filter.js'
export async function decode(url){
 const im=new Image()
 im.src=url;await im.decode()
 if(im.width*im.height>40000000||Math.min(im.width,im.height)<48)throw Error('Choose a photo between 48 px and 40 megapixels.')
 return im
}
let filter
export async function photoFit(url,type='auto',options={}){
 const im=await decode(url)
 const fit=analyze(im,type==='art')
 if(type==='art'){
   const {data,guides:g}=fit
   // Remove only the black connected backdrop of the supplied finished portrait.
   const n=data.length/4,queue=[0],seen=new Uint8Array(n)
   for(let j=0;j<queue.length;j++){
    const i=queue[j]
    if(i<0||i>=n||seen[i])continue
    seen[i]=1
    if(Math.max(...data.subarray(i*4,i*4+3))>14)continue
    data[i*4+3]=0;queue.push(i+1,i-1,i-768,i+768)
   }
   g.eyes=[[290,378],[477,378]];g.chin=693;g.cx=384;g.half=202
 }
 if(options.guides)Object.assign(fit.guides,options.guides)
 const result=cutout(fit)
 if(type==='art'){result.mouth=[.5,.746];result.eyes=[[.38,.5],[.62,.5]]}
 if(type!=='art'&&options.stylize!==false&&!fit.guides.alpha){
  filter??=new Filter();filter.load(result)
  const image=filter.render({eye:options.eye??21,smooth:options.smooth??84,sheen:options.sheen??7,warmth:options.warmth??12,light:-.24,amount:1,shut:0})
  result.frame.getContext('2d').clearRect(0,0,768,768);result.frame.getContext('2d').drawImage(image,0,0)
 }
 result.mouth??=[(result.eyes[0][0]+result.eyes[1][0])/2,result.eyes[0][1]*.44+result.chin*.56]
 return result
}
export class Stage{
 constructor(el){
  this.room=new Room(el,true);this.room.screen.visible=false
  const r=this.renderer=this.room.ren
  r.setClearColor(0,0);r.setPixelRatio(1)
  this.el=el;this.scene=new T.Scene()
  this.cam=new T.PerspectiveCamera(27,1,.04,80)
  this.sun=new T.DirectionalLight(0xffebd6,2.2)
  this.sun.position.set(-3,4,4)
  const fill=new T.DirectionalLight(0xdfebff,.94);fill.position.set(3,1,3)
  const rim=new T.DirectionalLight(0xa6fff9,2.44);rim.position.set(2,2,-3)
  this.scene.add(new T.HemisphereLight(0xfff6ee,0xf6c1aa,1.23),this.sun,fill,rim)
  this.light=[this.sun,fill,rim]
  this.stage='dusk';this.yaw=0;this.pitch=0;this.zoom=1;this.full=false
 }
 build(opts,photo){
  const next=makeActor(opts,photo)
  if(this.actor){this.actor.root.removeFromParent();this.actor.release()}
  this.actor=next;this.opts=opts
 }
 resize(){
  const {width,height}=this.el.getBoundingClientRect(),d=Math.min(1.65,devicePixelRatio)
  this.w=Math.max(4,Math.round(width*d));this.h=Math.max(4,Math.round(height*d))
  this.renderer.setSize(this.w,this.h,false)
 }
 render(p=zero,t=0,{icon=false,full=this.full,room=!icon&&this.stage==='studio',front=icon}={}){
  const a=this.actor,cam=this.cam,scene=room?this.room.scene:this.scene
  if(!a)return
  a.frame(full);a.pose(p,t)
  if(a.root.parent!==scene)scene.add(a.root)
  const r=this.renderer
  cam.aspect=r.domElement.width/r.domElement.height
  const zoom=front?1:this.zoom
  if(room){
   const f=full?.876:.86
   a.root.scale.setScalar(f);a.root.position.set(0,full?.668:1.67-1.48*f,-1.45)
   cam.position.set(0,1.65,3.68);cam.lookAt(0,1.53,-1.45)
   cam.fov=Math.max(42,40/cam.aspect)/zoom
  }else{
   a.root.scale.setScalar(1);a.root.position.set(0,full?0:-1.48,0)
   const cy=full?.81:this.opts.kind==='emoji'?0:.082
   const d=full?6.37:this.opts.kind==='emoji'?4.18:5.57
   cam.position.set(0,cy+.016,d);cam.lookAt(0,cy,0)
   const fr=(icon?(full?29:this.opts.hat==='fedora'?28.6:25.9):29.2)*Math.max(1,.86/cam.aspect)
   cam.fov=fr/zoom
  }
  a.root.rotation.set(0,0,0)
  const center=full?.73:1.48,ax=front?0:this.pitch
  a.root.rotation.set(ax,front?0:this.yaw,0,'YXZ')
  const dv=V(0,center,0).sub(V(0,center,0).applyQuaternion(a.root.quaternion)).multiplyScalar(a.root.scale.x)
  a.root.position.add(dv)
  cam.updateProjectionMatrix();r.render(scene,cam)
 }
 capture(p,t,size=512,params={icon:true}){
  this.renderer.setSize(size,size,false);this.render(p,t,params)
  const c=canvas(size);c.getContext('2d').drawImage(this.el,0,0)
  return c
 }
 restore(){this.renderer.setSize(this.w,this.h,false)}
 atlas(cells,size=256){
  const c=canvas(size*4),ctx=c.getContext('2d')
  this.renderer.setSize(size,size,false)
  ids.forEach((id,i)=>{
   this.render(cells[id].pose,0,{icon:true,full:false})
   ctx.drawImage(this.el,i%4*size,(i>>2)*size)
  })
  this.restore();return c
 }
 async glb(take,cells,mode,strength,smooth,full=true){
  const a=this.actor
  a.frame(full);a.pose(zero)
  a.root.rotation.set(0,0,0);a.root.position.set(0,full?.426:-1.48,0);a.root.scale.setScalar(1)
  const tracks=[],timing=[],bones=full?a.links:[a.head,a.pivot]
  const n=Math.max(2,Math.ceil(take.duration*30/1000))
  const bindings=[...bones.map(o=>[o,'quaternion',[]]),[a.pivot,'position',[]],...a.morphs.map(o=>[o,'morphTargetInfluences',[]])]
  for(let i=0;i<=n;i++){
    const ms=take.duration*i/n,{pose,phase}=sample(ms,take,cells,mode,strength,smooth)
    a.pose(pose,phase);timing.push(ms/1000)
    for(const [o,prop,arr] of bindings)arr.push(...(prop==='morphTargetInfluences'?o[prop]:o[prop].toArray()))
  }
  for(const [o,prop,arr] of bindings){
    const Track=prop==='quaternion'?T.QuaternionKeyframeTrack:prop==='position'?T.VectorKeyframeTrack:T.NumberKeyframeTrack
    const track=new Track(o.uuid+'.'+prop,timing,arr)
    if(!smooth)track.setInterpolation(T.InterpolateDiscrete)
    tracks.push(track)
  }
  const clip=new T.AnimationClip(mode,take.duration/1000,tracks)
  a.pose(zero);a.root.updateMatrixWorld(true)
  return await new GLTFExporter().parseAsync(a.root,{binary:true,trs:true,animations:[clip],onlyVisible:true,maxTextureSize:1024})
 }
}
export function telemetry(c){
 const w=c.width,h=c.height,a=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 let minX=w,minY=h,maxX=0,maxY=0,solid=0,edge=0
 for(let i=0;i<w*h;i++){
   if(a[i*4+3]<32)continue
   const x=i%w,y=i/w|0;minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY)
   if(a[i*4+3]<240)edge++;else solid++
 }
 if(!solid)throw Error('No opaque face pixels detected.')
 function zone(u,v){
  const x=Math.floor(minX+(maxX-minX)*u),y=Math.floor(minY+(maxY-minY)*v),r=Math.max(1,w*.024|0)
  let sum=[0,0,0],s=0,n=0
  const lum=i=>(a[i]*.299+a[i+1]*.587+a[i+2]*.114)/255
  for(let j=y-r;j<y+r;j++)for(let k=x-r;k<x+r;k++){
   const i=(j*w+k)*4;if(a[i+3]<220||j<1||k<1||k>=w-1||j>=h-1)continue
   for(let q=0;q<3;q++)sum[q]+=a[i+q]
   s+=(lum(i-4)+lum(i+4)+lum(i-4*w)+lum(i+4*w)-4*lum(i))**2;n++
  }
  return {hex:'#'+sum.map(v=>Math.round(v/(n||1)).toString(16).padStart(2,'0')).join(''),detailRMS:+Math.sqrt(s/(n||1)).toFixed(5)}
 }
 return {size:[w,h],bbox:[minX,minY,maxX+1,maxY+1],coverage:+(solid/(w*h)).toFixed(4),heightRatio:+((maxY-minY+1)/h).toFixed(4),edgePixels:edge,foreheadOrHat:zone(.49,.145),cheek:zone(.29,.648),nose:zone(.5,.6)}
}

