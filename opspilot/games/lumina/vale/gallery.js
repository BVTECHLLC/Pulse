// A small, independent turntable. The backdrop is static painted scenery,
// the carved plinth, class equipment, changing poses and sparks are 3D.
// There is no harbor load, mirror render, world shadow map or UI readback.
import {matLook,matPerspective,mul,model,ring,random} from './geometry.js'
const {cos,sin,PI,max,min}=Math
const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 pigment;
uniform mat4 vp,local;
uniform float t;
uniform int layer;
out vec3 p,n,base;
void main(){
 p=(local*vec4(position,1.)).xyz;
 n=normalize(mat3(local)*normal);
 base=pigment;
 if(layer==2){
   float a=normal.z;
   p.x+=.18*sin(a+t*.47);
   p.y+=.21*sin(1.8*a+t*.87);
   base*=.56+.46*sin(2.55*t+a);
 }
 gl_Position=vp*vec4(p,1.);
}`
const fragment=`#version 300 es
precision highp float;
precision highp int;
in vec3 p,n,base;
uniform vec3 eye;
uniform int layer;
out vec4 outColor;
void main(){
 if(layer==2){outColor=vec4(base,min(1.,max(base.g,base.r)));return;}
 vec3 N=normalize(n),V=normalize(eye-p);
 vec3 key=normalize(vec3(-.72,.77,.84));
 vec3 edge=normalize(vec3(.8,.81,-.79));
 float l=dot(N,key);
 float high=max(0.,dot(N,edge));
 float glaze=pow(max(0.,dot(N,normalize(key+V))),24.);
 float rim=pow(max(0.,1.-abs(dot(N,V))),3.);
 vec3 color;
 if(layer==1){
   // Cool hemispherical skylight, a warm broad key and a second rim
   // from the citadel. Preserve the mesh's interpolated face normals.
   vec3 fill=mix(vec3(.39,.34,.51),vec3(.73,.844,1.03),N.y*.5+.5);
   color=base*(fill+vec3(.69,.526,.318)*smoothstep(-.48,1.,l));
   color+=vec3(.023,.014,.032)+vec3(.97,.72,.385)*(.38*high*high+.06*glaze);
   color+=rim*(mix(vec3(.16,.46,.56),vec3(.9,.52,.14),smoothstep(-.24,.11,N.x))*.74+.024);
   color+=vec3(.23,.378,.559)*max(0.,-N.y)*max(0.,.55-p.y);
   float gilt=smoothstep(.13,.48,base.r-base.b)*smoothstep(.32,.73,base.g);
   color+=vec3(1.,.92,.68)*gilt*glaze*.32;
   if(any(greaterThan(base,vec3(1.))))color=base;
 }else{
   // Gloss on the dark enamel and warm highlights on the cast rim.
   vec2 u=p.xz;
   float radius=length(u);
   float streak=sin(19.*u.x+3.*sin(7.*u.y)+3.*cos(4.*u.x-8.*u.y));
   color=base*(vec3(.36,.45,.65)+vec3(.89,.74,.53)*(.28+.72*max(l,0.)));
   float band=pow(max(0.,cos(p.x*3.1+p.y*.41)),5.);
   color+=vec3(.29,.48,.63)*band*(.5+.5*rim)*min(1.,base.r+.27);
   if(N.y>.8){
     color+=vec3(.16,.447,.61)*(.087*streak+.26)*smoothstep(.41,1.24,radius);
     color+=vec3(.34,.54,.68)*smoothstep(.8,1.6,radius);
     float pool=dot(u*vec2(1.1,1.4),u*vec2(1.1,1.4));
     color*=.27+.73*smoothstep(.0,.76,pool);
   }
   if(any(greaterThan(base,vec3(1.))))color=base;
 }
 vec3 crest=max(color-.78,vec3(0.));
 outColor=vec4(min(color,vec3(.78))+crest/(1.+3.15*crest),1.);
}`
function dais(b){
 const gold='#eac17c',bronze='#825231',navy='#152344',enamel='#144967',ice=[.42,1.11,1.29],ivory='#ffefc5'
 // Turning profile from the foot to the bevel, then inset mother of pearl.
 const bands=[
  [-.335,1.15,navy],[-.295,1.31,bronze],[-.28,1.36,gold],[-.264,1.367,bronze],
  [-.238,1.35,navy],[-.128,1.35,bronze],[-.116,1.39,gold],[-.1,1.425,navy],
  [-.066,1.425,gold],[-.052,1.45,bronze],[-.033,1.45,gold],[-.014,1.417,ice],
  [-.007,1.375,enamel],[.0,1.35]
 ]
 for(let i=1;i<bands.length;i++){
   const [y,r,c]=bands[i-1],[end,s]=bands[i]
   b.cone(0,y,0,r,end-y,c,96,s)
 }
 b.disc(0,0,0,1.35,navy,96)
 for(const [r,w,c] of [[.45,.014,bronze],[.61,.012,gold],[.85,.014,ice],[.88,.1,enamel],[.99,.012,gold],[1.02,.138,enamel],[1.18,.019,gold],[1.29,.04,enamel],[1.33,.019,gold]])ring(b,0,.003,0,r,w,c,96)
 for(let i=0;i<64;i++){
   const a=i*PI/32,x=cos(a),z=sin(a),major=i%8===0,mid=i%4===0
   const q=(r,d=0,h=.006)=>[r*x-d*z,h,r*z+d*x]
   const sides=(start,end,w,c,d,h=.006)=>{
     for(const s of [-1,1])b.tri(q(start,0,h),q((start+end)/2,s*w,h),q(end,0,h),s<0?c:d,[0,1,0])
   }
   sides(1.2,1.28,mid?.038:.015,mid?ivory:bronze,gold)
   if(mid){
     sides(major?.32:.57,1.18,major?.093:.049,gold,bronze)
     sides(major?.46:.67,1.14,major?.046:.021,ivory,ice,.009)
   }
   const jewel=(d,y,r=1.356)=>q(r,d,y)
   b.quad(jewel(-.065,-.18),jewel(0,-.135),jewel(.065,-.18),jewel(0,-.228),mid?ice:bronze,[x,0,z])
 }
}
function dust(b){
 const rnd=random(412)
 for(let i=0;i<95;i++){
   const a=rnd()*2*PI,r=1.+rnd()*1.8,y=.15+2.65*rnd()
   const x=r*cos(a),z=min(.35,r*sin(a)),k=rnd()**2*.014+.002
   const c=i%3?[1.8,1.45,.57]:[.6,1.7,1.7],normal=[0,1,i+1]
   b.quad([x-k,y,z],[x,y+1.8*k,z],[x+k,y,z],[x,y-1.8*k,z],c,normal)
 }
}
export function createGallery(gl,canvas,program,mesh,draw,figure,mobile){
 const shader=program(vertex,fragment,'vp local t layer eye')
 const pedestal=mesh(dais),motes=mesh(dust)
 const still=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 let zoom=0
 return (look,time,dt,quality)=>{
   const t=still?0:time
   const w=max(1,canvas.clientWidth),h=max(1,canvas.clientHeight),aspect=w/h
   const compact=w<=760&&!(h<=510&&w>=560&&aspect>1)
   const landscape=h<=510&&!compact
   // Supersample only this sparse scene. Avoid resizing on every slow frame.
   const budget=quality==='eco'?720000:quality==='ultra'?4800000:mobile?1080000:1920000
   const scale=min(2,Math.sqrt(budget/(w*h)))
   const W=max(2,Math.round(w*scale)),H=max(2,Math.round(h*scale))
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   gl.viewport(0,0,W,H)
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   gl.enable(gl.DEPTH_TEST)
   gl.useProgram(shader.p)
   const portrait=+!!look.close
   zoom=still?portrait:zoom+(portrait-zoom)*(1-Math.exp(-dt*9))
   const cx=compact?.5:landscape?.238:w<=1000?.257:.293
   const top=compact?min(.146*h,67):landscape?49:min(121,.158*h)
   const bottom=compact?.477*h-52:landscape?h-62:h-max(115,min(.17*h,144))
   const span=max(98,bottom-top),mid=(top+bottom)*.5
   const space=compact?w*.88:w*(landscape?.39:cx*1.58)
   const tall=look.race===2||look.race===3||look.adorn===5
   const frame=max((tall?2.88:2.58)*h/span,2.48*h/space)
   const close=max((tall?1.96:1.66)*h/span,1.61*h/space)
   const fov=.53,r=(frame+(close-frame)*zoom)/(.53*1.025)
   const aim=[0,(tall?1.33:1.19)+zoom*.47,0],eye=[0,aim[1]+r*(.103-.088*zoom),r]
   const proj=matPerspective(fov,aspect,.09,75)
   proj[8]=1-cx*2;proj[9]=mid*2/h-1
   gl.uniformMatrix4fv(shader.vp,false,mul(proj,matLook(eye,aim)))
   gl.uniform3fv(shader.eye,eye);gl.uniform1f(shader.t,t)
   const place=(m,pose,i)=>{
     gl.uniformMatrix4fv(shader.local,false,pose);gl.uniform1i(shader.layer,i);draw(m)
   }
   place(pedestal,model(0,0,0,.028*t),0)
   const style=look.kit?look:{...look,kit:[3,1,4,5][look.job]||3}
   const actor=figure(look.palette||0,look.pose||'idle',(look.pose?time*1.14:t*.31)%1,style,false,true)
   place(actor,model(0,.013,0,(look.yaw||0)+.066+.087*sin(.57*t)),1)
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
   place(motes,model(0,0,0,.046*t),2)
   gl.disable(gl.BLEND)
 }
}
