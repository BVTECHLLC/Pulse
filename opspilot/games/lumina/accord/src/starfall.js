// The windrose is engraved once, then shared by the marble and metal layers.
// The color variation is deterministic so the material survives context restores.
import * as T from 'three'
const {sin,cos,PI}=Math, circle=2*PI
function engraving(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1024
 const c=canvas.getContext('2d')
 c.translate(512,512)
 const g=c.createRadialGradient(0,0,0,0,0,512)
 g.addColorStop(0,'#55858a');g.addColorStop(.68,'#234760')
 g.addColorStop(.88,'#18344b');g.addColorStop(1,'#091929')
 c.fillStyle=g;c.fillRect(-512,-512,1024,1024)
 c.lineCap='round'
 for(let i=0;i<180;i++){
  c.strokeStyle=i%2?'#6cdbed11':'#060b1619'
  const y=480*sin(154*i)
  c.beginPath();c.moveTo(-530,y)
  for(let j=-460;j<620;j+=94)c.lineTo(j,y+15*sin(j*.086+i*5.1)+40*cos(.007*j+i))
  c.lineWidth=2+1.6*sin(i);c.stroke()
 }
 function ring(r,width,color){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(0,0,r,0,circle);c.stroke()
 }
 const brass='#ebc788',edge='#8a5d3a'
 for(const r of [124,173,176,238,329,341,389,400,455,460,494,507]){
  ring(r,6,edge);ring(r,.7+(r%3),brass)
 }
 for(let i=0;i<16;i++){
  c.save();c.rotate(i*PI/8)
  for(const side of [-1,1]){
   c.fillStyle=side===1?'#dfaf6c':'#956546'
   c.beginPath();c.moveTo(0,-104);c.lineTo(side*25,-142);c.lineTo(0,i%2?-243:-325);c.fill()
   c.strokeStyle='#f5dfa0';c.lineWidth=1.8;c.stroke()
   c.beginPath();c.moveTo(0,-351);c.quadraticCurveTo(33*side,-390,63*side,-352);c.stroke()
   c.beginPath();c.moveTo(0,-398);c.lineTo(78*side,-407);c.lineTo(0,-453);c.stroke()
  }
  c.restore()
 }
 for(let i=0;i<128;i++){
  c.rotate(PI/64);c.fillStyle=i%8?'#d8ad76':'#fbf9d2'
  c.fillRect(-1.5,-487,3,i%8?9:20)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}

export function dais(scene){
 const root=new T.Group();scene.add(root)
 const brass=new T.MeshPhongMaterial({color:0xc68c4c,specular:0xffe4ad,shininess:25})
 const blue=new T.MeshPhongMaterial({color:0x11283e,specular:0x8eb3db,shininess:18})
 const gilt=new T.MeshBasicMaterial({color:0xffedbb})
 const light=new T.MeshBasicMaterial({color:0x8bfff3})
 function add(geo,mat,x,y,z){
  const m=new T.Mesh(geo,mat)
  m.position.set(x,y,z);root.add(m);return m
 }
 for(const [r,y,h,mat] of [[1.26,-.28,.29,blue],[1.28,-.17,.04,brass],[1.26,-.144,.015,light],[1.21,-.107,.077,blue],[1.27,-.059,.036,brass],[1.275,-.043,.008,gilt],[1.24,-.022,.041,blue]]){
  add(new T.CylinderGeometry(r,r+.017,h,80),mat,0,y,0)
 }
 const map=engraving()
 add(new T.CircleGeometry(1.235,96),new T.MeshPhongMaterial({map,shininess:10,specular:0x4d4263}),0,.001,0).rotation.x=-PI/2
 const shade=add(new T.PlaneGeometry(1.92,1.42),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:'varying vec2 coord;void main(){coord=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 coord;void main(){float d=dot(coord,coord);gl_FragColor=vec4(.012,.027,.064,.83*exp(-d*24.)+.15*exp(-d*80.));}'
 }),0,.009,.03)
 shade.rotation.x=-PI/2
 const lights=[]
 for(const side of [-1,1]){
  const x=1.06*side,z=-.53
  for(const [r,y,h,mat] of [[.135,.04,.09,brass],[.099,.131,.14,blue],[.11,.216,.025,gilt],[.09,.298,.15,gilt],[.108,.382,.02,brass]]){
   add(new T.CylinderGeometry(r,r*1.04,h,8),mat,x,y,z)
  }
  for(let i=0;i<6;i++)add(new T.CylinderGeometry(.009,.01,.153,5),brass,x+.088*cos(i*PI/3),.3,z+.088*sin(i*PI/3))
  add(new T.ConeGeometry(.143,.11,8),blue,x,.438,z)
  add(new T.OctahedronGeometry(.044),gilt,x,.497,z).scale.y=1.54
  const glow=halo('#ffcf68',.69);glow.position.set(x,.297,z+.125);root.add(glow);lights.push(glow)
 }
 return {root,lights,map}
}

function halo(color,size){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=64
 const ctx=canvas.getContext('2d'),r=ctx.createRadialGradient(32,32,0,32,32,32)
 for(const [t,v] of [[0,1],[.13,.58],[.38,.20],[.76,.04],[1,0]])r.addColorStop(t,'rgba(255,255,255,'+v+')')
 ctx.fillStyle=r;ctx.fillRect(0,0,64,64)
 const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),color,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 sprite.scale.set(size,size,1)
 return sprite
}

// Each golden moth has two hinged pairs of wings, with separate pearl veins.
// A single point draw handles the far-off sparks as well as the drifting pollen.
export function constellation(scene,touch){
 const cloud=new T.Group();scene.add(cloud)
 const wing=new T.Shape()
 wing.moveTo(0,0);wing.bezierCurveTo(.1,.46,.48,.98,.98,1.1)
 wing.bezierCurveTo(1.04,.6,.92,.22,.38,.09)
 wing.bezierCurveTo(1.02,.025,.63,-.74,.42,-.58)
 wing.bezierCurveTo(.24,-.51,.07,-.15,0,0)
 const shape=new T.ShapeGeometry(wing,8)
 const vein=new T.BufferGeometry().setFromPoints([[0,0],[.92,1],[0,0],[.83,.51],[0,0],[.53,-.4]].map(([x,y])=>new T.Vector3(x,y,.02)))
 const mat=new T.MeshBasicMaterial({color:0xffd475,side:T.DoubleSide})
 const line=new T.LineBasicMaterial({color:0xffffda})
 const insects=[]
 for(let i=0;i<(touch?2:3);i++){
  const root=new T.Group(),wings=[]
  const aura=halo('#ffd16c',6.1);root.add(aura)
  for(const side of [-1,1]){
   const surface=new T.Mesh(shape,mat)
   surface.scale.x=side
   surface.add(new T.LineSegments(vein,line))
   wings.push(surface);root.add(surface)
  }
  root.add(new T.Mesh(new T.SphereGeometry(.13,8,6),new T.MeshBasicMaterial({color:0xfff9cc})))
  insects.push({root,wings});cloud.add(root)
 }
 const coords=[]
 const count=touch?80:178
 for(let i=0;i<count;i++)coords.push(.5+.5*sin(i*5.197),.5+.5*cos(i*78.71),i*.73)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 const uniforms={clock:{value:0},scale:{value:1}}
 const motes=new T.Points(geo,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`uniform float clock,scale; varying float alpha; varying vec3 pigment;
   void main(){
    float d=position.z,t=clock;
    float light=.5+.5*sin(7.21*d);
    vec2 p=vec2(position.x+.035*sin(t*.48+d),position.y+t*(.018+.009*light));
    gl_Position=vec4(fract(p)*2.-1.,.2,1.);
    float pulse=.5+.5*cos(t*1.57+d*3.);
    gl_PointSize=scale*(3.+(2.+pulse)*light*light*4.);
    alpha=.29+.67*pulse; pigment=mix(vec3(1.,.82,.4),vec3(.68,.95,1.),step(.79,fract(d)));
   }`,
  fragmentShader:`varying float alpha; varying vec3 pigment;
   void main(){
    vec2 v=gl_PointCoord-.5;float d=dot(v,v);
    gl_FragColor=vec4(pigment,alpha*(exp(-d*102.)+.25*exp(-d*19.)));
   }`
 }))
 motes.frustumCulled=false;motes.renderOrder=20;scene.add(motes)
 return (clock,aspect,height,gallery,portrait,pointer)=>{
  uniforms.clock.value=clock;uniforms.scale.value=Math.min(1.7,height*.0011)
  const y=portrait?.47:.25
  for(const [i,{root,wings}] of insects.entries()){
   const t=clock*.8+i*7.7
   const bx=gallery?[.60,.89,.39]:[.47,.886,.13]
   const by=gallery?[.55,.375,.75]:[.65,.855,.18]
   const u=(portrait?[.18,.88,.4][i]:bx[i])+.039*sin(t*.77)+pointer.x*.03
   const v=(portrait?y-.33*i:by[i])+.054*cos(t*.95)+.021*sin(t*2.4)+pointer.y*.025
   root.position.set((u-.5)*aspect*2,(.5-v)*2,-3)
   root.scale.setScalar((.027-i*.005)*Math.min(1,aspect*1.5))
   root.rotation.set(.13+.24*cos(t),.42*sin(t*.5),.49*sin(t*1.24)-.24)
   wings[0].rotation.y=.34+.915*sin(t*14.)
   wings[1].rotation.y=-wings[0].rotation.y
  }
 }
}
