import {groundPaint} from './pigment.js'
import {capital} from '../districts.js'
import * as T from 'three'
import {reflection,reflectedSky} from './tidewater.js'
import {assetURL} from '../asset-url.js'
import {builder} from './honeybell/geometry.js'
import {frame,lantern} from './honeybell/village.js'
import {star} from './honeybell/winter.js'
import {wharves,wharfSize} from '../map.js'
import {scenery} from '../landmarks.js'
const {PI,sin,cos}=Math, tau=PI*2
const wood='#7e4843',gold='#efb756',brass='#bb702c',cream='#fff1c5',rail='#553743',teal='#0c5e65'
const terrain={
  rime:['#82c4d0','#bdedef','#d2f9ff','#a2d9ee','#c4f2e9'],
  cinder:['#533342','#754450','#754148','#55314a','#452e46'],
  falls:['#488957','#6bb567','#56ad80','#7cb86a','#70c580'],
  solar:['#c18f63','#d9a676','#edc28b','#f4cc94','#e6b37f'],
  orbit:['#585993','#6c619d','#7166ac','#71639b','#646497'],
  orchid:['#418063','#84be70','#429576','#679054','#a2bc79'],
  gale:['#766b66','#778292','#838a91','#887d71','#917f6c'],
  lagoon:['#467d97','#367798','#439093','#4f7f9d','#436888'],
  harbor:['#67aa66','#a1c563','#82be79','#9dc867','#81c681'],
  caldera:['#302d46','#463346','#4e495b','#655469','#352849'],
  ember:['#685464','#765968','#94726a','#795d5d','#a97866'],
  frost:['#acd2ed','#cfe3f4','#f5fbff','#bed8ea','#d3f1ff']
}
const palette={
  rime:[0x75e2db,0x255493],cinder:[0xc74b46,0x491f55],
  falls:[0x1eccab,0x115768],solar:[0x25cbde,0x26418d],orbit:[0x8074df,0x32205e],
  harbor:[0x19bdbb,0x096092],caldera:[0xe5673b,0x691d43],
  ember:[0x678f8b,0x324c72],frost:[0x65d6e7,0x215499]
}
function ground({scene,id,zone,rng,quality,anim,atlas}){
  const extended=zone==='harbor'
  const width=extended?capital.east*2+1:77,depth=extended?capital.south-capital.north+1:44
  const low=quality<.64
  const geom=new T.PlaneGeometry(width,depth,extended?(low?86:120):70,extended?(low?36:52):40)
  geom.rotateX(-PI/2)
  geom.translate(0,-.03,extended?20.3-depth/2:-1.7)
  const pos=geom.attributes.position
  const colors=[],tints=(terrain[zone]||terrain[id]).map(x=>new T.Color(x))
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),z=pos.getZ(i)
    if(Math.abs(x)<24)x+=.55*(rng()-.5)
    if(z<20&&z>-23)z+=.55*(rng()-.5)
    pos.setXYZ(i,x,-.018-.03*rng(),z)
    const phase=(sin(x*.48)+sin(z*.37)+sin(x*.31+z*.42))*1.3
    const col=tints[Math.floor(phase+20+rng()*.8)%5].clone()
    if(!atlas&&terrain[zone]&&zone!==id){
      // Bake broad contact shadows into the floor. Flat terrain stays legible
      // when mobile quality disables the dynamic shadow map.
      let shade=1
      for(const [,cx,cz,w,d] of scenery[zone]){
        const u=(x-cx-.34)/(w*.58+.84),v=(z-cz+.28)/(d*.58+.84)
        shade=Math.min(shade,.45+.39*(u*u+v*v))
      }
      const edge=Math.max(Math.abs(x)-19,-z-17)
      col.multiplyScalar(shade*Math.max(.52,1-Math.max(0,edge)*.088))
    }
    colors.push(col.r,col.g,col.b)
  }
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const tex=new T.TextureLoader().load(assetURL('terrain/'+id+'.jpg'))
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(width/7,depth/7)
  tex.colorSpace=T.SRGBColorSpace
  const detail=suffix=>{
    const t=new T.TextureLoader().load(assetURL('terrain/'+id+suffix+'.jpg'))
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.repeat.copy(tex.repeat)
    return t
  }
  const m=quality>=.72?new T.MeshStandardMaterial({map:tex,vertexColors:true,roughness:1,
    roughnessMap:detail('-Rough'),normalMap:detail('-nor_gl'),normalScale:new T.Vector2(.38,.38)
  }):new T.MeshLambertMaterial({map:tex,vertexColors:true})
  const deep=zone==='lagoon',clock={value:0}
  if(deep)anim.push(t=>clock.value=t)
  m.customProgramCacheKey=()=>deep?'sunken-floor':'coast-floor'
  m.onBeforeCompile=shader=>{
    if(atlas)groundPaint(shader,atlas)
    if(deep){
      // A shallow, drifting caustic field. Sample the swell at mesh vertices
      // so a phone pays the same cost no matter how close the camera moves.
      shader.uniforms.tideTime=clock
      shader.vertexShader='uniform float tideTime; varying float caustic;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 r=position.xz;
        float f=sin(r.x*1.7+sin(r.y*1.3+tideTime*.8)+tideTime*.42);
        float g=cos(r.y*1.3+r.x*.67+sin(r.x*.91-tideTime*.63));
        caustic=f*.52+g*.48;`)
      shader.fragmentShader='varying float caustic;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb+=vec3(.017,.135,.152)*(1.0-smoothstep(.01,.18,abs(caustic)));`)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec3 groundTex=texture2D(map,vMapUv).rgb;
    float contrast=dot(groundTex,vec3(.29,.55,.16));
    diffuseColor.rgb*=clamp(.79+contrast*.98,.82,1.31);`)
  }
  const lawn=new T.Mesh(geom,m)
  lawn.receiveShadow=true
  lawn.name=id+' · soil'
  scene.add(lawn)
}
function ocean({scene,id,zone,anim,quality}){
  const [hi,lo]=palette[zone]||palette[id]
  const material=new T.MeshBasicMaterial({color:hi})
  const tick={value:0},hull={value:new T.Vector2(3.85,23.86)}
  const lighting=reflectedSky(material,{tile:{value:null},detail:{value:quality}})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,lighting)
    shader.uniforms.hull=hull
    shader.uniforms.t=tick
    shader.uniforms.deep={value:new T.Color(lo)}
    shader.vertexShader='uniform float t; varying vec3 wave;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.y+=.06*sin(position.x*.88+t*1.42+position.z*.6)+.039*sin(position.z*2.56+.68*t);
      wave=transformed;`)
    shader.fragmentShader=reflection+'uniform vec2 hull;uniform float t;uniform vec3 deep;varying vec3 wave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=wave.xz;
      vec3 eye=cameraPosition-wave;
      float range=length(eye);
      eye/=max(.01,range);
      float fine=1.-smoothstep(16.,48.,range);
      vec3 curl=wavelets(p,t,fine);
      vec2 grad=.038*cos(p*vec2(.85,1.31)+t*vec2(1.42,-1.21))+curl.xy*(.28+.72*fine);
      vec3 normalWS=normalize(vec3(grad.x,1.,grad.y));
      float tide=sin(p.x*.51+t*1.3)*.19+sin(p.y*.83-p.x*.33)*.11;
      float edge=p.y-20.45+tide+curl.z*.5;

      // Moving shoals and sunlit lines refracted onto the sand.
      float sand=texture2D(tile,vec2(p.x*.036,p.y*.054)+.092*grad).r;
      float shelf=smoothstep(-1.,17.,edge+sand*4.+.65*sin(p.x));
      vec3 c=mix(diffuseColor.rgb,deep,shelf);
      c*=.58+.46*sand+.39*curl.z+grad.y*.7;
      float seam=sin(p.y*2.7+sin(p.x*2.9-t*.8)+t)+sin(p.x*3.6+cos(p.y*3.8+t)+t*.63)+curl.z;
      float lace=1.-smoothstep(.013,.153,abs(seam));
      c+=mix(vec3(.06,.21,.17),c,.36)*lace*fine*(1.-shelf)*(.58+curl.z);

      // Soft shadows below the pier and the rounded hull stay visible on
      // every profile, independent of the dynamic shadow map.
      vec2 wharf=abs(p+curl.xy*1.92-vec2(0.,22.65))-vec2(1.84,2.88);
      float pier=1.-smoothstep(.06,1.03,max(wharf.x,wharf.y));
      float boat=1.-smoothstep(.69,1.38,length((p-hull+curl.xy*1.82)/vec2(1.63,3.76)));
      float shade=max(max(pier,boat),1.-smoothstep(.1,1.7,edge));
      c=mirrorSea(c,eye,normalWS)*mix(vec3(1.),vec3(.18,.40,.51),shade);

      float strand=1.-smoothstep(.055,.24,abs(edge-.59));
      float surf=smoothstep(.89,.99,cos(edge*4.8+t*1.64+curl.z*1.36));
      float froth=(strand+surf*(1.-smoothstep(.76,2.5,edge)))*(.64+curl.z);
      float glint=smoothstep(.27,.44,curl.z)*smoothstep(.014,.064,grad.y);
      vec3 foam=mix(vec3(.037,.47,.53),vec3(.75,.99,.95),day);
      diffuseColor.rgb=mix(c,foam,clamp(froth+glint*fine,0.,1.)); `)
  }
  const sea=new T.Mesh(new T.PlaneGeometry(zone==='harbor'?390:225,215,quality>.64?68:36,quality>.64?58:32).rotateX(-PI/2).translate(0,-.53,37),material)
  sea.name='Tidal shallows';scene.add(sea)
  anim.push(t=>{
    tick.value=t
    const ferry=scene.userData.ferry
    if(ferry)hull.value.set(ferry.position.x,ferry.position.z)
  })
}
function planks(f,width,len,bridge=true){
  const n=Math.ceil(len/.43),R=width/2
  f.box(0,-.33,0,width,.236,len,rail)
  for(let j=0;j<n;j++){
    const z=len*((j+.5)/n-.5)
    f.box(0,-.108,z,width,.149,len/n-.018,['#b67e4e','#aa684b','#c58757','#c78b62'][j%4])
    for(const s of [-1,1])f.box((R-.35)*s,.041,z,.055,.01,.055,rail)
  }
  for(const s of [-1,1]){
    for(let j=0;j<=3;j++){
      const z=len*(j/3-.5),x=s*R
      f.spire(x,-1,z,.122,1.84,wood,.11,7)
      f.spire(x,.62,z,.154,.208,brass,.154,7)
      f.spire(x,.828,z,.17,.133,cream,.01,7)
      if(!bridge)continue
      if(j<3)for(let k=0;k<5;k++){
        const p=u=>[x,.74-.24*sin(PI*u),z+u*len/3]
        f.rod(p(k/5),p((k+1)/5),.042,cream)
      }
    }
  }
}
// Both decks and their entry ramps are baked with the coast in one draw.
// Keep all tall details on the rim so the inlaid circles remain playable.
function wharf(f,q){
  const {width,length,bridge,shore}=wharfSize
  const half=length/2,run=q.z-half-shore,shipyard=q.action==='shipyard'
  const dye=shipyard?'#0b727e':'#a72949',silk=shipyard?'#45e9d5':'#ff6d43'
  planks(f.at(0,-half-run/2),bridge,run)
  planks(f,width,length)
  for(const side of [-1,1]){
    f.box(side*(width/2-.52),.042,0,.17,.006,length,dye)
    f.box(0,.042,side*(half-.34),width-.87,.006,.15,gold)
    f.box(side*(bridge/2-.56),.042,-half-run/2,.18,.006,run,dye)
    lamp(f.at(side*bridge/2,-half,side>0?PI:0),3.56)
    // Twin beacons, spiral pennant tails and illuminated catenaries.
    const x=side*width/2
    for(const end of [-half,half]){
      f.spire(x,-1.3,end,.4,5.6,wood,.16,8)
      for(const y of [1,3.86,4.15])f.spire(x,y,end,.33,.12,gold,.33,8)
      lantern(f,x,4.86,end,3)
      f.spire(x,5.24,end,.62,.85,dye,.06,8)
      f.jewel(x,6.1,end,.15,.47,gold)
      f.rod([x,3.89,end],[x+side*1.64,3.89,end],.055,rail)
      const edge=(i,v)=>[x+side*(.25+v*1.3),3.86-.29*i,end+.24*sin(.88*i+.8*v)]
      for(let i=0;i<8;i++)f.quad(edge(i,0),edge(i,1),edge(i+1,1),edge(i+1,0),i===1||i===6?gold:dye)
      f.tri(edge(8,0),edge(8,1),edge(10,.5),silk)
      star(f,x+side*.86,2.76,end-.31,.41)
    }
    const wire=i=>[x,3.84-1.17*sin(PI*i/12),i-half]
    for(let i=0;i<12;i++){
      f.rod(wire(i),wire(i+1),.028,rail)
      if(i%2)lantern(f,x,wire(i)[1]-.29,i-half,1.32)
      else f.tri(wire(i),wire(i+1),[x-.22*side,wire(i+.5)[1]-.75,i+.55],i%4?cream:silk)
    }
  }
  // Inlaid compass rose in the west, a many-rayed sun in the east.
  const ray=(i,r,y=.054)=>[sin(tau*i/48)*r,y,cos(tau*i/48)*r]
  for(let i=0;i<48;i++){
    for(const [r,R,col] of [[.03,3.65,dye],[3.65,3.78,gold],[3.78,4.22,rail],[4.22,4.32,gold]]){
      f.quad(ray(i,r),ray(i,R),ray(i+1,R),ray(i+1,r),col)
    }
    f.quad(ray(i,3.83,.06),ray(i,4.15,.06),ray(i+.26,4.15,.06),ray(i+.26,3.83,.06),i%4?cream:gold)
  }
  const step=shipyard?6:3
  for(let i=0;i<48;i+=step){
    const tip=ray(i,i%(step*2)?2.62:3.52,.061)
    for(const s of [-1,1])f.tri(ray(0,0,.061),ray(i+s*step/2,shipyard?.88:1.6,.061),tip,s>0?cream:silk,[0,1,0])
  }
  for(let i=0;i<24;i++)f.tri(ray(0,0,.065),ray(i*2,shipyard?.41:1.23,.065),ray(i*2+2,shipyard?.41:1.23,.065),gold)
}
export function lamp(f,h=2.76){
  f.spire(0,.01,0,.24,.43,rail,.18,6)
  f.spire(0,.43,0,.133,h-.52,teal,.092,8)
  for(const y of [.42,.64,h-.39,h-.09])f.spire(0,y,0,.165,.09,gold,.154,6)
  f.jewel(0,h+.12,0,.179,.41,gold)
  f.rod([0,h,0],[.77,h,0],.083,rail)
  f.rod([.1,h-.47,0],[.49,h,0],.051,wood)
  f.rod([.65,h,0],[.65,h-.19,0],.026,gold)
  lantern(f,.65,h-.48,0,1.58)
}
export function ferry(ctx){
  // A broad-beamed carvel hull, aft cabin and two billowing lateen sails.
  // Origin at the waterline with the prow at local +Z.
  const vessel=new T.Group(),b=builder(),f=frame(b,0,0)
  vessel.name='The Lark · Harbor ferry'
  const course=(u,s,k,r=1)=>[s*(1.52-.21*u*u-1.28*Math.pow(Math.max(0,u),4))*r,.56+.39*u*u+k,u*3.55]
  const azure='#12466a',seaGlass='#26acb4',indigo='#113356'
  const bands=[[0,1,gold],[-.091,1,azure],[-.32,.991,seaGlass],[-.39,.993,indigo],
    [-.518,.97,cream],[-.572,.962,brass],[-.637,.95,wood],[-1.35,.55,rail]]
  for(const s of [-1,1])for(let j=0;j<16;j++){
    const a=j/8-1,d=a+.125
    for(let k=1;k<bands.length;k++){
      const [h,r,col]=bands[k-1],[h2,r2]=bands[k]
      f.quad(course(a,s,h,r),course(d,s,h,r),course(d,s,h2,r2),course(a,s,h2,r2),col)
    }
    f.quad(course(a,s,0),course(d,s,0),course(d,0,0),course(a,0,0),j%2?'#b4754c':'#c88751',[0,1,0])
    if(j%3===0){
      f.rod(course(a,s,-.02),course(a,s,.56),.054,rail)
      f.rod(course(a,s,.196),course(a,s,.276),.065,gold)
      f.jewel(...course(a,s,.57),.074,.16,gold)
    }
    f.rod(course(a,s,.504),course(d,s,.504),.042,gold)
    f.rod(course(a,s,.231),course(d,s,.231),.019,teal)
    if(j%2===1){
      const p=course(a,s,-.209,1.015)
      f.jewel(...p,.086,.175,brass)
      f.jewel(p[0]+s*.05,p[1],p[2],.059,.103,[.21,1.16,1.23])
    }
  }
  f.box(0,-.27,-3.53,2.54,1.2,.11,teal)
  f.box(0,.566,-1.74,2.27,1.44,2.12,indigo)
  for(let j=-5;j<=5;j++){
    const x=j*.201
    f.facing(x,.67,-.678,.18,.57,.076,j%2?wood:'#9c513b')
  }
  for(const y of [1.24,1.36,1.94])f.box(0,y,-1.74,2.45,.058,2.3,gold)
  for(const x of [-.77,0,.77]){
    f.ring(x,1.648,-.625,.213,.047,wood)
    f.ring(x,1.648,-.614,.181,.028,brass)
    f.jewel(x,1.649,-.6,.156,.288,indigo,4)
    f.jewel(x,1.649,-.554,.086,.213,[.44,1.21,1.5],4)
  }
  f.box(0,1.37,-1.74,2.31,.57,2.19,[1.52,.87,.28])
  for(const x of [-1.14,-.4,.4,1.14])for(const z of [-2.855,-.641])f.box(x,1.32,z,.106,.7,.083,rail)
  for(const x of [-1.16,1.16])for(const z of [-1.27,-2.13])f.box(x,1.32,z,.105,.74,.097,rail)
  f.box(0,2,-1.74,2.64,.12,2.61,gold)
  f.box(0,2.12,-1.74,2.67,.137,2.66,teal)
  for(let i=0;i<5;i++)f.spire(0,2.25+i*.119,-1.74,1.72-i*.29,.121,i%2?azure:indigo,1.43-i*.29,8)
  f.jewel(0,2.99,-1.74,.17,.48,gold)
  f.spire(0,.547,.83,.115,5.43,rail,.062,9)
  f.rod([-1.958,2.26,.83],[1.958,2.26,.83],.077,wood)
  // Sew the compass and the trim onto the actual belly of the sail. Its
  // leading edges roll away from the viewer and stay pinned to the boom.
  const sheet=(x,v,offset=0)=>{
    const t=x/(1.94*(1-v)+.0001)
    return [x,2.26+v*3.29,.817+offset+.695*sin(PI*v)*(1-.82*t*t)]
  }
  const point=(x,v,d)=>sheet(x*(1-v)*1.94,v,d)
  for(const s of [-1,1]){
    f.rod([0,5.8,.83],[s*1.33,.892,-3.12],.022,cream)
    f.rod([0,5.8,.83],[0,1.29,3.6],.022,cream)
    for(let j=0;j<12;j++){
      const left=s*j/12,right=s*(j+1)/12
      for(let k=0;k<12;k++){
        const t=k/12,u=(k+1)/12
        const tint=j===11||k===0?gold:j===10?seaGlass:j===9?azure:j%3?'#fff1c3':'#fae4b8'
        const n=[s*j*.067,-.594*cos(PI*t),.91]
        const a=point(left,t),d=point(right,t),c=point(right,u),e=point(left,u)
        if(k===11)f.tri(a,d,c,tint,n)
        else f.quad(a,d,c,e,tint,n)
      }
    }
    // Progressively shortening pennants down the backstays.
    for(let i=0;i<7;i++){
      const tether=t=>[s*t*1.33,5.8-t*4.908,.83-3.95*t]
      const a=tether(.12+i*.081),b=tether(.19+i*.081)
      f.tri(a,b,[a[0]+s*.32,a[1]-.296,a[2]-.23],i%2?gold:azure)
    }
    lantern(f,s*1.38,1.46,-3,1.56)
  }
  for(let i=0;i<40;i++){
    const p=(j,r,d)=>sheet(sin(j*PI/20)*r,.332+cos(j*PI/20)*r/3.29,d)
    f.tri(p(i,.786,.039),p(i+1,.786,.039),p(i+.5,.481,.039),azure,[0,.16,1])
    f.quad(p(i,.725,.046),p(i+1,.725,.046),p(i+1,.697,.046),p(i,.697,.046),gold,[0,.16,1])
    f.quad(p(i,.529,.055),p(i+1,.529,.055),p(i+1,.488,.055),p(i,.488,.055),brass,[0,.16,1])
    if(i%5)continue
    for(const s of [-1,1]){
      const tip=p(i,i%10?.53:.892,.093)
      f.tri(tip,p(i+2.5*s,.146,.105),p(i,0,.12),s===1?teal:indigo,[0,.16,1])
    }
  }
  f.jewel(0,3.34,1.57,.127,.3,[.24,1.26,1.42])
  for(const side of [-1,1])for(let j=0;j<4;j++){
    const x=side*.12*j,y=1.03+.134*j,z=3.63-j*.09
    f.rod([x,y,z],[x+side*.27,y+.27,z-.24],.092,j%2?azure:gold,.019,5)
  }
  f.rod([0,.92,3.65],[0,1.77,3.92],.104,gold,.041)
  f.ring(0,1.74,3.95,.224,.053,gold,16)
  f.jewel(0,1.74,3.956,.13,.32,[.21,1.27,1.41])
  for(let j=0;j<14;j++){
    const flag=(u,k)=>[u*1.79,5.92-.36*u+.14*sin(u*5)+k*(.59-.18*u),.82+.27*sin(7*u)]
    const a=j/14,d=(j+1)/14
    for(const [lo,hi,c] of [[-.5,-.4,gold],[-.4,.4,azure],[.4,.5,gold]]){
      f.quad(flag(a,lo),flag(a,hi),flag(d,hi),flag(d,lo),c,[0,.03,1])
    }
  }
  f.jewel(0,6.17,.824,.14,.396,gold)
  const hull=ctx.flush(b,'Carvel hull')
  vessel.add(hull)
  return vessel
}
export function coast(ctx){
  const {id,scene,rng,b,f,put,anim}=ctx
  ground(ctx)
  ocean(ctx)
  const frost=id==='frost'&&ctx.zone!=='lagoon',peace=id==='harbor'
  const stone=peace?'#b9917b':frost?'#8fb1cd':id==='caldera'?'#473445':'#836660'
  for(let j=ctx.zone==='harbor'?0:-14;j<(ctx.zone==='harbor'?48:62);j++){
    const x=j-23.5
    f.box(x,-1.9,20.06,.99,1.847,.45,stone)
    f.box(x,-.164,20.08,.977,.164,.56,frost?'#e4f9ff':'#c0a899')
    if(j%4===0&&!(ctx.zone==='harbor'&&wharves.some(q=>Math.abs(q.x-x)<wharfSize.bridge/2))){
      f.spire(x,-.81,20.2,.198,1.23,wood,.19)
      f.spire(x,.42,20.2,.23,.12,gold,.01)
    }
    b.sphere(x,-.77,20.6+rng()*.49,.44+rng()*.27,stone,3,6)
  }
  planks(f.at(0,22.65),3.65,5.69,false)
  for(const sign of [-1,1]){
    lamp(f.at(sign*1.92,20.1,sign>0?PI:0),3.51)
    for(const z of [21,24.2])f.box(sign*1.82,.038,z,.16,.2,1.442,rail)
    for(const [u,w,c] of [[1.64,.115,teal],[1.53,.048,gold]]){
      f.box(sign*u,.042,22.58,w,.008,5.71,c)
    }
    for(const z of [20,21.72,23.48,25.31]){
      f.spire(sign*1.63,.049,z,.121,.02,gold,.014,8)
    }
  }
  const ship=ferry(ctx)
  scene.userData.ferry=ship
  scene.add(ship)
  ship.position.set(3.85,-.5,23.86)
  anim.push(t=>{ship.rotation.z=.042*sin(t*1.457);ship.rotation.x=.019*cos(t*1.18)})
  if(ctx.zone==='harbor'){
    for(const q of wharves)wharf(f.at(q.x,q.z),q)
    planks(f.at(-6,21.4),2.59,4.42)
    put('Barrel',-7.49,19.63,.941)
    put('Crate_Wooden',-8.42,19.32,.732)
    put('pulley-crate',-3.42,19,2.73)
    put('canoe',-8.76,22.62,.91,-.57,-.68)
    put('Cart',7,18.47,1.83,0,-.39)
  }
  for(let j=0;j<44;j++){
    const x=(rng()-.5)*120,z=27+rng()*34
    if(Math.abs(x)<18)continue
    const R=1.6+rng()*7.53
    const cliff=frame(b,x,z,rng()*6)
    if(ctx.zone==='harbor'&&wharves.some(q=>Math.abs(q.x-x)<wharfSize.width/2+R+2&&Math.abs(q.z-z)<wharfSize.length/2+R+2))continue
    cliff.spire(0,-2.06,0,R,R*.44+1.53,stone,R*.598,7)
    cliff.spire(0,R*.44-.53,0,R*.598,.45,frost?'#eafaef':peace?'#71955d':stone,.012,7)
  }
}
