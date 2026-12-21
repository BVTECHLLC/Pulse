// Render a single headshot from the actual face, whiskers and accessories.
// The HUD can rebuild for every stamina tick, so cache pixels per renderer.
// No second WebGL context, network image or repeated canvas encoding.
import * as T from 'three'
import {travelerKey} from '../appearance.js'

const portraits=new WeakMap()
const size=128
export const catPortrait='<canvas class="portrait" width="128" height="128" aria-hidden="true"></canvas>'

function capture(renderer,body,build){
 const scene=new T.Scene(),head=new T.Mesh(body.geometry,body.material)
 const key=new T.DirectionalLight(0xfff0cf,2.25),rim=new T.DirectionalLight(0x89defc,2.5)
 key.position.set(3,5,6);rim.position.set(-3,4,-3)
 scene.add(head,key,rim,new T.HemisphereLight(0xfff3fc,0x9ebcff,1.55))
 scene.background=new T.Color(0x275377)
 const camera=new T.OrthographicCamera(-.743,.743,.743,-.743,.01,10)
 camera.position.set(0,1.695,4)
 camera.lookAt(0,1.695,0)
 // Normalize the head height for compact, tall and broad silhouettes.
 head.scale.setScalar(1/([1,1.036,1.046,.889][build]||1))
 head.rotation.y=-.115
 const target=new T.WebGLRenderTarget(size,size,{colorSpace:T.SRGBColorSpace})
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
  target.dispose()
 }
}

export function paintCatPortrait(view,p,canvas){
 if(!canvas)return
 const renderer=view.renderer,key=travelerKey(p.look)
 if(canvas.dataset.roster===key)return
 let entry=portraits.get(renderer)
 if(entry?.key!==key){
  const body=view.actors.get(p.id)?.getObjectByName('Moon cat')?.children[0]
  if(!body||!renderer||renderer.getContext().isContextLost())return
  entry={key,image:capture(renderer,body,p.look.build)}
  portraits.set(renderer,entry)
 }
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 ctx.putImageData(entry.image,0,0)
 canvas.dataset.roster=key
}
