import {tideMoon} from '../../vale/light.js'
import * as T from 'three'
import {random} from './models/honeybell/geometry.js'
import {horizon} from './models/horizon.js'

const zenith={
  hourcourt:0x170e47,registry:0x042839,tideworks:0x370f32,lanterncrown:0x211563,
  glassfin:0x175890,wicklight:0x4f3c8c,bellspire:0x243e86,gearhall:0x0d1a39,belfry:0x171441,
  rime:0x3053ad,cinder:0x5d2048,falls:0x226c88,solar:0x2a5783,orbit:0x100e45,
  sea:0x0a489e,harbor:0x0f54b3,settlement:0x11589c,orchid:0x319f94,
  frost:0x435da9,gale:0x20758f,arena:0x9b5a87,ember:0x642f5f,caldera:0x33175f,lagoon:0x08395e
}
const night=new T.Color(0x070f38),dusk=new T.Color(0x381f79),rose=new T.Color(0xff9868)
const cold=new T.Color(0x253f84),stormSky=new T.Color(0x38456b),haze=new T.Color(0x899ab0)
const moonlight=new T.Color(0x8ec7ff),sunset=new T.Color(0xffac64)
const up=new T.Vector3(0,1,0),view=new T.Vector3()
const {sin,cos,PI}=Math

// A single seamless cloud tile. Red holds density, green the high-frequency
// flecks at cloud edges, blue the deterministic stars. No network fetch or
// render target. Bilinear filtering and mipmaps keep the horizon quiet.
function turbulence(){
  const n=256,data=new Uint8Array(n*n*4),rng=random(4623)
  const layers=[4,8,16,32,64,128].map(k=>{
    const sample=Float32Array.from({length:k*k},rng)
    return (u,v)=>{
      const x=u*k,y=v*k,a=Math.floor(x),b=Math.floor(y)
      const t=x-a,s=y-b,W=t*t*(3-2*t),H=s*s*(3-2*s)
      const row=j=>sample[(j%k)*k+a]*(1-W)+sample[(j%k)*k+(a+1)%k]*W
      return row(b)*(1-H)+row(b+1)*H
    }
  })
  for(let i=0;i<n*n;i++){
    const u=(i%n)/n,v=Math.floor(i/n)/n
    let f=0
    for(let j=0;j<layers.length;j++)f+=layers[j](u,v)*[.40,.26,.165,.092,.052,.031][j]
    data[4*i]=Math.max(0,Math.min(255,(f-.17)*389))
    data[4*i+1]=rng()*255
    data[4*i+2]=rng()>.987?255:0
    data[4*i+3]=255
  }
  const tex=new T.DataTexture(data,n,n)
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

// Render at far depth after opaque geometry, before transparent particles.
// Intersect rays with two independently drifting cloud planes, in one draw.
function canopy(uniforms){
  const mat=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 dir;
      uniform sampler2D tile;
      uniform vec3 horizonTint,topTint,sunDir,highSun;
      uniform float clockTime,day,storm,aurora,submerged,bloom,rays,detail;
      ${tideMoon}
      float cloud(vec3 d,float h,vec2 wind,out float rim){
        // Project onto a shallow, curved shell. A second octave breaks the
        // billows into smaller scallops with a warm, sun-facing rim.
        vec2 uv=d.xz*(h/sqrt(.022+d.y*d.y))+wind;
        vec3 n=texture2D(tile,uv).rgb;
        float wisp=texture2D(tile,uv*3.73-wind*2.1).r;
        float f=n.r+.24*wisp+.056*n.g;
        float v=smoothstep(.653-.17*storm,.721-.19*storm,f);
        float rimLight=texture2D(tile,uv+sunDir.xz*.018).r;
        rim=clamp(.77+(n.r-rimLight)*4.9-.44*v+.42*wisp,.0,1.);
        return v*smoothstep(.008,.093,d.y);
      }
      void main(){
        vec3 d=normalize(dir);
        float y=max(d.y,.0),t=clockTime;
        float w=1.-exp(-y*6.3);
        vec3 c=mix(horizonTint,topTint,w);
        c=mix(c,horizonTint*.27,smoothstep(.0,.63,-d.y));
        float dist=length(d-sunDir);
        float disc=(1.-smoothstep(.031,.035,dist))*smoothstep(.0,.057,sunDir.y);
        float halo=.62*exp(-dist*16.)+.34*exp(-dist*3.8);
        // A cool, carved crescent and an amber hourglass of sunset.
        float lunar=1.-smoothstep(.027,.031,length(d-sunDir+vec3(.012,.006,0.)));
        disc*=1.-.92*lunar*(1.-day);
        c+=vec3(.62,.18,.045)*bloom*exp(-y*9.)*(1.-.74*storm);
        float azimuth=atan(d.x,-d.z);
        // Equal-area star chart without a seam or a pinched north pole.
        vec2 uv=d.xz*1.18/sqrt(1.+y);
        vec3 dots=texture2D(tile,uv).rgb;
        float stars=smoothstep(.31,.97,dots.b)*(.74+.23*sin(t*2.+dots.g*23.));
        stars+=smoothstep(.56,.97,texture2D(tile,uv*1.74).b)*.48;
        c+=vec3(.72,.86,1.)*stars*smoothstep(.015,.20,y)*(1.-day);
        c=paintedMoon(c,d,sunDir,day,t,(1.-storm)*(1.-submerged));
        if(aurora>.01){
          float folds=sin(azimuth*4.+t*.067)+.28*sin(azimuth*11.-t*.19);
          float stripe=y-.21-folds*.052;
          float ribbon=exp(-abs(stripe)*16.)*smoothstep(-.062,.0,stripe);
          c+=mix(vec3(.021,.69,.49),vec3(.51,.12,.86),smoothstep(.0,.19,stripe))
             *ribbon*(.72+.25*sin(azimuth*125.+t+folds*19.))*aurora;
        }
        c+=highSun*(disc*(1.15-day*.2)+halo*(.88+.66*bloom))*(1.-storm*.77);
        float rim;
        float high=cloud(d,.165,vec2(t*.00073,.38),rim);
        vec3 shade=mix(vec3(.046,.067,.15),horizonTint,.58);
        vec3 cap=mix(highSun,vec3(1.),.16*day)*(1.-.51*storm)*(.24+.82*day);
        c=mix(c,mix(shade,cap,rim),high*.48);
        // Backlit vapor catches color along the thin occluding edge.
        c+=highSun*high*(1.-high)*halo*(.98+.83*bloom);
        if(detail>.25){
          float low=cloud(d,.092,vec2(t*-.0019,t*.00046),rim);
          c=mix(c,mix(shade,cap+halo*.39,rim),low*.88);
          c+=vec3(.64,.28,.17)*rim*low*bloom*(1.-storm);
          c+=highSun*rim*low*(1.-low)*halo*1.76;
        }
        vec2 q=vec2((d.x-sunDir.x)*.67+.16*(d.y-sunDir.y),d.y-sunDir.y);
        float beam=texture2D(tile,vec2(atan(q.x,-q.y)*.41,t*.012)).r;
        float fan=smoothstep(.34,.83,beam)*exp(-dist*2.4)*(1.-smoothstep(-.1,.29,q.y));
        c+=highSun*fan*rays*.17*smoothstep(-.11,.03,d.y);
        if(submerged>.0){
          vec2 a=d.xz*.102/(.14+y);
          float ripple=texture2D(tile,a+t*.005).r-texture2D(tile,a.yx-t*.01).r;
          float wave=1.-smoothstep(.01,.073,abs(ripple));
          c=c*vec3(.26,.82,.92)+vec3(.12,.43,.48)*wave*smoothstep(.054,.44,y);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(new T.SphereGeometry(1,32,18),mat)
  mesh.frustumCulled=false;mesh.renderOrder=900
  mesh.name='Celestial vault'
  return mesh
}

// Beneath every cutaway room is an indigo pool of starlight. Project the
// floor in world space so its soft footprint stays rooted when following
// the player. The backdrop is drawn only where the room left depth empty.
function salon(uniforms){
  const mat=new T.ShaderMaterial({
    uniforms,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        vec3 viewRay=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
        ray=viewRay*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D tile;
      uniform float clockTime;
      varying vec3 ray;
      void main(){
        float d=(cameraPosition.y+1.06)/max(.001,-ray.y);
        vec2 p=cameraPosition.xz+d*ray.xz;
        vec2 q=max(abs(p)-vec2(5.95,4.72),0.);
        float gap=length(q);
        float haze=texture2D(tile,p*.043).r;
        float fade=1.-smoothstep(5.,22.,length(p));
        vec3 night=mix(vec3(.003,.006,.021),vec3(.014,.035,.088),fade);
        night+=vec3(.021,.068,.09)*haze*haze*fade;
        night+=vec3(.023,.015,.026)*exp(-gap*.41);
        night*=.26+.74*smoothstep(.01,1.1,gap);
        vec3 fleck=texture2D(tile,p*.026+vec2(.00028,-.0013)*clockTime).rgb;
        float dust=smoothstep(.37,.89,fleck.b)*(.68+.25*sin(7.*fleck.r+clockTime));
        // The cutaway extends upward when viewed from inside the room.
        // Keep a veil of starlight above the play floor at eye height.
        vec3 bearing=normalize(ray);
        vec2 stars=bearing.xz*.69/sqrt(1.+max(.0,bearing.y));
        vec3 flecks=texture2D(tile,stars).rgb;
        float high=smoothstep(-.22,.06,bearing.y);
        vec3 veil=vec3(.038,.036,.117)*flecks.r;
        veil+=vec3(.017,.044,.069)*smoothstep(.06,.54,bearing.y);
        veil+=vec3(.48,.37,.23)*smoothstep(.27,.93,flecks.b)*(.71+.22*sin(flecks.g*17.+clockTime));
        gl_FragColor=vec4(night+veil*high+dust*vec3(.64,.41,.20)*fade,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  mesh.name='Starlit inlay'
  mesh.frustumCulled=false;mesh.renderOrder=900
  return mesh
}

// A small flock banks around the headland. All birds share one draw and
// alternate gliding with a few strokes from the shoulder and wrist.
function seabirds(uniforms){
  const pos=[],tint=[],index=[]
  const ivory=[.96,.92,.80],silver=[.37,.48,.65],ink=[.071,.099,.19]
  const offsets=[[0,0,0],[1.8,-.62,-1.32],[-1.99,.41,-1.95],[3.88,.13,-2.79],[-3.84,.15,-3.2]]
  for(let i=0;i<offsets.length;i++){
    const tri=(a,b,c,col)=>{
      pos.push(...a,...b,...c)
      for(let j=0;j<3;j++){tint.push(...col);index.push(...offsets[i],i)}
    }
    for(const s of [-1,1]){
      const tip=[.82*s,.05,-.21],root=[.032*s,0,.14],back=[.028*s,-.01,-.14]
      const elbow=[.32*s,.13,.18],wrist=[.46*s,.115,-.065]
      tri(root,elbow,wrist,ivory);tri(root,wrist,back,silver)
      tri(elbow,tip,wrist,ink)
      tri([0,-.084,.38],[.071*s,.04,.09],[0,-.14,-.26],ivory)
      tri([0,0,-.12],[.145*s,.012,-.39],[0,.029,-.34],silver)
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geom.setAttribute('paint',new T.Float32BufferAttribute(tint,3))
  geom.setAttribute('bird',new T.Float32BufferAttribute(index,4))
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
    vertexShader:`
      attribute vec3 paint;
      attribute vec4 bird;
      uniform float clockTime,day;
      uniform vec3 horizonTint;
      varying vec3 lit;
      void main(){
        float t=clockTime;
        float angle=t*.138+bird.w*.018-3.47;
        vec3 p=position;
        float span=abs(p.x);
        float glide=smoothstep(.12,.78,sin(t*.92+bird.w*1.04));
        float bend=.16+.69*sin(t*8.9+bird.w*2.7-span*.75)*glide;
        p.y+=span*bend;
        p.x*=1.-.32*bend*bend;
        p.y+=p.x*(.31+.23*sin(angle*3.));
        p+=bird.xyz;
        vec3 right=vec3(cos(angle),0.,sin(angle));
        vec3 forward=vec3(-sin(angle),0.,cos(angle));
        float rise=7.9+1.31*sin(2.27*angle)+.24*sin(t*1.1+bird.w);
        vec3 world=right*(32.+p.x)+forward*p.z+vec3(cameraPosition.x*.89,rise+p.y,cameraPosition.z*.89);
        lit=mix(paint*(.44+.55*day),horizonTint,.24);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 lit;
      void main(){
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }`
  })
  const flock=new T.Mesh(geom,mat)
  flock.name='Banking terns';flock.frustumCulled=false
  return flock
}

export class Firmament{
  constructor(scene){
    this.scene=scene
    this.u={
      sunDir:{value:new T.Vector3()},topTint:{value:new T.Color()},
      horizonTint:{value:new T.Color()},highSun:{value:new T.Color()},
      tile:{value:turbulence()},
      day:{value:1},storm:{value:0},aurora:{value:0},submerged:{value:0},
      bloom:{value:0},rays:{value:1},detail:{value:1},clockTime:{value:0}
    }
    this.sky=canopy(this.u)
    this.flock=seabirds(this.u)
    this.sky.add(this.flock)
    this.flock.visible=false
    scene.add(this.sky)
    // Reflect the same horizon and moving celestial body on every sea.
    scene.userData.skyLight=this.u
  }
  clear(){
    if(!this.land)return
    this.scene.remove(this.land)
    this.land.geometry.dispose()
    this.land.material.dispose()
    this.land=null
  }
  set(zone,deep){
    this.clear()
    this.zone=zone;this.deep=deep
    this.sky.visible=!!zone
    if(this.room)this.scene.remove(this.room)
    if(!zone){
      this.room??=salon(this.u)
      this.scene.add(this.room)
      return
    }
    this.u.submerged.value=Number(zone==='lagoon')
    this.land=horizon(zone,this.u,deep)
    this.scene.add(this.land)
  }
  update(s,t,q,cam,day,baseFog,baseSun,ash){
    const u=this.u,zone=this.zone
    const rain=s.weather==='Rain'||s.weather==='Squall'
    const storm=Math.min(1,(rain?.71:s.weather==='Mist'?.36:0)+.73*ash)
    const hour=s.hour,deep=this.deep
    const dawn=Math.max(0,1-Math.abs((hour%12)-6)/2.6)
    const cycle=(hour-12)*PI/12
    const duskLight=zone==='lagoon'?0:dawn
    const light=day*(deep?.65:zone==='orbit'?.61:1)
    const a=sin(cycle)*(2*day-1)*.67,height=.025+.14*Math.pow(Math.abs(cos(cycle)),.45)
    u.sunDir.value.set(a,height,-1).normalize()
    u.highSun.value.setHex(baseSun).lerp(moonlight,1-light).lerp(sunset,.90*duskLight)
    u.horizonTint.value.setHex(baseFog).lerp(cold,1-light).lerp(rose,.82*duskLight)
    u.horizonTint.value.lerp(haze,storm*.68*day)
    u.topTint.value.setHex(zenith[zone]||zenith.harbor).lerp(night,1-light).lerp(dusk,duskLight)
    u.topTint.value.lerp(stormSky,.76*storm)
    this.flock.visible=!deep&&light>.31&&storm<.67&&q>.25&&
      (zone==='harbor'||zone==='settlement'||zone==='sea'||zone==='falls'||zone==='solar')
    u.day.value=light;u.storm.value=storm;u.bloom.value=duskLight
    u.clockTime.value=t;u.detail.value=q
    u.aurora.value=(zone==='rime'||zone==='orbit'||zone==='bellspire'||zone==='belfry'||zone==='lanterncrown'||zone==='hourcourt'||zone==='glassfin'||zone==='frost'||zone==='caldera'?1-.48*light:zone==='sea'?.58*(1-light):0)*(1-storm)
    const pitch=cam?Math.abs(cam.getWorldDirection(view).dot(up)):0
    u.rays.value=(1-T.MathUtils.smoothstep(pitch,.21,.71))*(zone==='lagoon'?1.7:.42+.58*day)
    const at=cam?.position||s.self
    // Keep the ring out of reach on the expanded chart. Giving it a fraction
    // of the camera's velocity creates parallax without marked horizon drift.
    this.land.position.set(at.x*.91,deep?-2:0,at.z*.91)
    this.scene.fog.color.copy(u.horizonTint.value)
  }
  dispose(){
    this.clear()
    if(this.room){this.scene.remove(this.room);this.room.geometry.dispose();this.room.material.dispose()}
    this.flock.geometry.dispose();this.flock.material.dispose()
    this.scene.remove(this.sky)
    this.sky.geometry.dispose();this.sky.material.dispose();this.u.tile.value.dispose()
    if(this.scene.userData.skyLight===this.u)delete this.scene.userData.skyLight
  }
}
