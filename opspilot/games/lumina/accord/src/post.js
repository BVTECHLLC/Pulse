import * as T from 'three'

// One multisample scene, a small light pyramid and a final composite. At
// lower graphics levels render directly, retaining the sky and water shaders.
const vertexShader=`
 varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const extract=`
 varying vec2 v;
 uniform sampler2D page;
 uniform vec2 resolution;
 vec3 highlights(vec2 p){
   vec3 c=texture2D(page,p).rgb;
   float peak=max(c.r,max(c.g,c.b));
   return c*c*smoothstep(.62,.98,peak);
 }
 void main(){
   vec2 d=vec2(1.11,-1.11)/resolution;
   vec3 c=highlights(v+d.xx)+highlights(v+d.xy)+highlights(v+d.yx)+highlights(v+d.yy);
   gl_FragColor=vec4(c*.25,1.);
 }
`
const composite=`
 varying vec2 v;
 uniform sampler2D page,glow,zBuffer;
 uniform vec2 resolution,cut,scale;
 uniform vec3 up,sunGlow;
 uniform vec2 sunSpot;
 uniform float dusk,night,waterline,tide;
 uniform bool detailed;
 float distanceAt(vec2 uv){
   float sampleZ=texture2D(zBuffer,uv).r;
   return cut.x/(1.-sampleZ*cut.y);
 }

 // Pair opposite samples so smooth slopes, including a road seen edge-on,
 // don't contribute a dark halo. Fall off before unrelated objects.
 float contact(vec2 delta,float z){
   float a=z-distanceAt(v+delta);
   float b=z-distanceAt(v-delta);
   float crease=smoothstep(.013,.24,a+b);
   return crease*(1.-smoothstep(.29,1.,max(abs(a),abs(b))));
 }
 float occlusion(float z){
   float r=clamp(resolution.y*.084/max(z,1.),1.75,12.);
   vec2 d=r/resolution;
   float ao=contact(vec2(d.x,0.),z)+contact(vec2(0.,d.y),z);
   ao+=contact(.43*d,z)+contact(vec2(-.43,.43)*d,z);
   return ao*(1.-smoothstep(25.,46.,z));
 }

 // Trace the reflected view ray only for visible water pixels. Keep the
 // sea's sky and caustics when a ray leaves the frame or misses a hull.
 vec3 reflectedColor(vec3 c,float z,vec3 ray){
   vec3 ref=reflect(ray,up);
   float phase=sin(v.y*142.+v.x*35.+.91*tide)+sin(v.y*372.-tide*1.26);
   vec2 distortion=vec2(sin(v.y*217.+tide)*.0018,phase*.0045);
   vec3 origin=ray*z;
   float travel=.27;
   for(int i=0;i<7;i++){
     vec3 point=origin+travel*ref;
     vec2 uv=.5-point.xy*(.5*scale)/point.z+distortion;
     float edge=max(abs(uv.x-.5),abs(uv.y-.5));
     if(edge>=.5)break;
     float gap=-point.z-distanceAt(uv);
     if(gap>0.&&gap<.2+travel*.54){
       // Refine the hit using the measured surface depth so posts taper
       // smoothly instead of reflecting in a staircase of fixed steps.
       float measured=clamp(travel-gap/max(.1,-ref.z),.0,travel);
       vec3 contactPoint=origin+measured*ref;
       vec2 hit=.5-contactPoint.xy*(.5*scale)/contactPoint.z+distortion;
       float fade=(1.-smoothstep(.43,.5,edge))*(1.-smoothstep(2.,10.,travel));
       float strength=fade*(.47+.086*phase);
       vec2 blur=vec2(.36,1.02)*min(2.,.65+measured*.25)/resolution;
       vec3 image=(texture2D(page,hit+blur).rgb+texture2D(page,hit-blur).rgb)*.5;
       return mix(c,image*vec3(.68,.83,.84)+.09*c,strength);
     }
     travel=travel*1.6+.15;
   }
   return c;
 }

 void main(){
   vec3 c=texture2D(page,v).rgb;
   float z=distanceAt(v);
   if(detailed&&z<46.){
     vec3 ray=vec3((v*2.-1.)/scale,-1.);
     float y=z*dot(ray,up);
     if(abs(y-waterline)<.18){
       c=reflectedColor(c,z,ray);
     }else{
       c*=1.-vec3(.083,.069,.04)*occlusion(z);
     }
   }

   // The four levels span small brass glints through wide lantern halos.
   vec3 light=textureLod(glow,v,0.).rgb*.26
             +textureLod(glow,v,1.24).rgb*.28
             +textureLod(glow,v,2.56).rgb*.27
             +textureLod(glow,v,3.85).rgb*.19;
   c+=light*(.34+.52*night);
   vec2 r=(sunSpot-v)*vec2(resolution.x/resolution.y,1.);
   c+=sunGlow*exp(-9.6*length(r))*(.15+.26*dusk)*smoothstep(5.,48.,z);

   // Gentle toe and shoulder with a cool shadow floor and warm midtones.
   float y=dot(c,vec3(.2126,.7152,.0722));
   c=mix(vec3(y),c,1.055);
   c*=vec3(1.025,1.011,1.018);
   c=max(c,vec3(0.));
   c=c*(.91+1.34*c)/(.991+1.17*c);
   c+=vec3(.002,.0038,.0083)*(1.-smoothstep(.0,.16,y));
   vec2 border=v*(1.-v);
   c*=.875+.125*smoothstep(.0,.052,border.x*border.y);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }
`
function pass(uniforms,fragmentShader){
 return new T.ShaderMaterial({
  vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false
 })
}
export class Post {
 constructor(renderer,scene,camera){
  this.renderer=renderer;this.scene=scene;this.camera=camera
  this.size=new T.Vector2()
  this.screen=new T.Scene();this.flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  this.sun=new T.Vector3()
 }
 resize(){
  this.renderer.getDrawingBufferSize(this.size)
  if(!this.target)return
  this.target.setSize(this.size.x,this.size.y)
  this.glow.setSize(Math.max(1,this.size.x>>2),Math.max(1,this.size.y>>2))
 }
 init(){
  const {x,y}=this.size
  this.target=new T.WebGLRenderTarget(x,y,{
   samples:2,colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(x,y)
  })
  this.glow=new T.WebGLRenderTarget(Math.max(1,x>>2),Math.max(1,y>>2),{
   depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  this.u={
   page:{value:this.target.texture},glow:{value:this.glow.texture},
   zBuffer:{value:this.target.depthTexture},resolution:{value:this.size},
   up:{value:new T.Vector3()},scale:{value:new T.Vector2()},cut:{value:new T.Vector2()},
   sunGlow:{value:new T.Color()},sunSpot:{value:new T.Vector2()},
   dusk:{value:0},night:{value:0},waterline:{value:0},tide:{value:0},detailed:{value:false}
  }
  this.extract=pass(this.u,extract)
  this.compose=pass(this.u,composite)
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.compose)
  this.screen.add(this.quad)
 }
 dispose(){
  if(!this.target)return
  this.target.dispose();this.glow.dispose();this.extract.dispose();this.compose.dispose()
  this.quad.geometry.dispose();this.screen.clear()
  this.target=this.glow=this.quad=this.extract=this.compose=this.u=null
 }
 draw(high,sky,profile){
  const r=this.renderer,cam=this.camera
  if(!high){this.dispose();r.render(this.scene,cam);return}
  if(!this.target)this.init()
  const u=this.u,light=sky.vault.u
  const air=sky.inside||sky.deep?0:1-light.storm.value
  u.detailed.value=!profile.touch&&profile.q>.82
  u.cut.value.set(cam.near,1-cam.near/cam.far)
  u.scale.value.set(cam.projectionMatrix.elements[0],cam.projectionMatrix.elements[5])
  u.up.value.set(0,1,0).transformDirection(cam.matrixWorldInverse)
  u.waterline.value=sky.inside||sky.deep?-1e3:(sky.zone==='sea'?-.21:-.53)-cam.position.y
  u.tide.value=light.clockTime.value
  u.night.value=sky.inside||sky.deep?.42:1-light.day.value
  u.dusk.value=light.bloom.value
  this.sun.copy(light.sunDir.value).transformDirection(cam.matrixWorldInverse)
  if(this.sun.z<-.18&&air>0){
   u.sunGlow.value.copy(light.highSun.value).multiplyScalar(air)
   this.sun.applyMatrix4(cam.projectionMatrix)
   u.sunSpot.value.set(.5+.5*this.sun.x,.5+.5*this.sun.y)
  }else u.sunGlow.value.setScalar(0)
  r.setRenderTarget(this.target);r.render(this.scene,cam)
  this.quad.material=this.extract
  r.setRenderTarget(this.glow);r.render(this.screen,this.flat)
  this.quad.material=this.compose
  r.setRenderTarget(null);r.render(this.screen,this.flat)
 }
}
