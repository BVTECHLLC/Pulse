// Render a single headshot from the actual face, whiskers and accessories.
// The HUD can rebuild for every stamina tick, so cache pixels per renderer.
// No second WebGL context, network image or repeated canvas encoding.
import * as T from 'three'
import {travelerKey} from '../appearance.js'

const portraits=new WeakMap()
const size=128
export const rosterPortrait='<canvas class="portrait" width="128" height="128" aria-hidden="true"></canvas>'

// Soft teal light behind the dark fur. A small, filtered texture works in
// a readback target without changing the renderer's clear color or alpha.
function backdrop(){
 const n=32,rgba=new Uint8Array(n*n*4)
 for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++){
  const d=Math.hypot(x/n-.39,y/n-.44),a=Math.exp(-7*d*d)
  rgba[i++]=8+57*a
  rgba[i++]=28+145*a
  rgba[i++]=59+131*a
  rgba[i++]=255
 }
 const map=new T.DataTexture(rgba,n,n)
 map.colorSpace=T.SRGBColorSpace
 map.minFilter=map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}

function capture(renderer,body,{build,race,cat,cut,adorn}){
 race??=cat?1:0
 const scene=new T.Scene(),head=new T.Mesh(body.geometry,body.material)
 const key=new T.DirectionalLight(0xfff0cf,2.25),rim=new T.DirectionalLight(0x89defc,2.5)
 key.position.set(3,5,6);rim.position.set(-3,4,-3)
 scene.add(head,key,rim,new T.HemisphereLight(0xfff3fc,0x9ebcff,1.55))
 scene.background=backdrop()
 // Leave room for upright hare ears and antlers in the circular crop.
 const tall=(race===2&&cut!==1)||race===3||adorn===4||(!race&&!adorn)
 const extent=tall ? (race===2 ? .85 : .765) : race ? .681 : .585
 const center=tall ? 1.827 : race ? 1.756 : 1.683
 const camera=new T.OrthographicCamera(-extent,extent,extent,-extent,.01,10)
 camera.position.set(0,center,4)
 camera.lookAt(0,center,0)
 // Normalize the head height for compact, tall and broad silhouettes.
 head.scale.setScalar(1/([1,1.036,1.046,.889][build]||1))
 head.rotation.y=-.115
 const target=new T.WebGLRenderTarget(size,size,{colorSpace:T.SRGBColorSpace,samples:4})
 const previous=renderer.getRenderTarget()
 try{
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  const pixels=new Uint8Array(size*size*4),image=new ImageData(size,size)
  renderer.readRenderTargetPixels(target,0,0,size,size,pixels)
  const row=size*4
  for(let y=0;y<size;y++)image.data.set(pixels.subarray(row*y,row*(y+1)),row*(size-y-1))
  return image
 }finally{
  renderer.setRenderTarget(previous)
  scene.background.dispose()
  target.dispose()
 }
}

export function paintRosterPortrait(view,p,canvas){
 if(!canvas)return
 const renderer=view.renderer,key=travelerKey(p.look)
 if(canvas.dataset.roster===key)return
 let entry=portraits.get(renderer)
 if(entry?.key!==key){
  let body
  view.actors.get(p.id)?.traverse(o=>{
   if(o.userData.traveler===true)body=o.children[0]
  })
  if(!body||!renderer||renderer.getContext().isContextLost())return
  entry={key,image:capture(renderer,body,p.look)}
  portraits.set(renderer,entry)
 }
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 ctx.putImageData(entry.image,0,0)
 canvas.dataset.roster=key
}
