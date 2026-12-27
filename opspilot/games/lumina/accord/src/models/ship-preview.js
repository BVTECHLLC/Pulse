import * as T from 'three'
import {rider} from './riding.js'

// Render the same fitted ship as in the world. The transparent card is a
// single still per refit, with no second WebGL context or animation loop.
const previews=new WeakMap(),queued=new WeakMap()
const width=376,height=312
export function shipPreview(renderer,fleet){
 if(!renderer||typeof requestAnimationFrame!=='function')return
 queued.set(renderer,fleet)
 requestAnimationFrame(()=>{
  if(queued.get(renderer)!==fleet)return
  queued.delete(renderer)
  const canvas=document.querySelector('.yard canvas[data-model]')
  if(!canvas||canvas.dataset.model||renderer.getContext().isContextLost())return
  const key=JSON.stringify(fleet)
  let cached=previews.get(renderer)
  if(cached?.key!==key){
   const scene=new T.Scene(),camera=new T.OrthographicCamera(-3.38,3.38,2.805,-2.805,.01,25)
   const sun=new T.DirectionalLight(0xffefcf,2.44),rim=new T.DirectionalLight(0x85dbff,2.81)
   sun.position.set(4,7,3);rim.position.set(-5,3,-5)
   const actor=new T.Group()
   actor.userData.update=()=>{}
   const boat=rider(actor,{zone:'sea',fleet,duel:{naval:true,aim:1.32,hp:100,maxHp:100}})
   for(let i=0;i<8;i++)boat.userData.update(.05,.42)
   scene.add(boat,sun,rim,new T.HemisphereLight(0xfffbff,0xaacedf,1.95))
   camera.position.set(6.75,5.32,5.86)
   camera.lookAt(0,1.47,.22)
   const target=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:4})
   const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
   try{
    renderer.setRenderTarget(target)
    renderer.setClearAlpha(0)
    renderer.render(scene,camera)
    const data=new Uint8Array(width*height*4),image=new ImageData(width,height)
    renderer.readRenderTargetPixels(target,0,0,width,height,data)
    for(let row=0;row<height;row++)image.data.set(data.subarray(row*width*4,(row+1)*width*4),(height-row-1)*width*4)
    cached={key,image}
    previews.set(renderer,cached)
   }finally{
    renderer.setClearAlpha(alpha)
    renderer.setRenderTarget(previous)
    target.dispose()
    boat.userData.dispose()
   }
  }
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.putImageData(cached.image,0,0)
  canvas.dataset.model='ready'
 })
}
