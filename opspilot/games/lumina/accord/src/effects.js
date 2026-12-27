import {broadside,scatter} from './corsairs.js'
import {navalShots} from './models/fleet.js'
// All transient geometry lives in three fixed batches. No event owns a mesh,
// material, texture, timer or render loop. Times and positions are simulation units.
import * as T from 'three';
import {Rewards,rewardColors} from './models/rewards.js';

const TAU = Math.PI*2, {sin, cos, max, min, random, sqrt, floor} = Math;
const clamp = n => min(1, max(0, n));
const hue = {
  petal:0xff7cbc, bloom:0xf947a8, tide:0x3eeeff, vortex:0x938cff, cannon:0xffb345,
  sun:0xffd462, frost:0x7fe9ff, storm:0x83bfff, void:0xc388ff,
  leaf:0x89ffaf, fire:0xff8536, hostile:0xff482c, safe:0x56ffe1,
  ice:0xb3f8ff, pylon:0xd49cff, gold:0xffcd68, white:0xfffbe1,
};
const empty = [];
const vertex = `
  attribute vec4 params;
  varying vec4 vFX;
  varying vec3 vRGB;
  varying vec2 p;
  void main() {
    p = position.xy;
    vFX = params;
    vRGB = instanceColor;
    #ifdef BILLBOARD
      vec4 center = modelViewMatrix * instanceMatrix[3];
      center.xy += p * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position = projectionMatrix * center;
    #else
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
    #endif
  }`;
const header = `
  varying vec4 vFX;
  varying vec3 vRGB;
  varying vec2 p;
  float band(float d, float w, float aa) {
    return 1.-smoothstep(w-aa, w+aa, abs(d));
  }
  void main() {
    float k=vFX.x, u=vFX.y, a=vFX.z, phase=vFX.w;
    float d=length(p); vec3 c=vRGB;
    float aa=clamp(fwidth(d)*.7,.003,.038);
    float alpha=0.;
  `;
const footer = `
    if (alpha*a < .003) discard;
    gl_FragColor = vec4(c, clamp(alpha*a,0.,1.));
    #include <colorspace_fragment>
  }`;
const floorShader = header + `
    float theta=atan(p.x,p.y+.00001);
    float angle=theta/6.2831853;
    if (k<.5) {
      // Persistent soot with a ragged rim and radial fractures.
      float ragged=.77+.087*sin(theta*9.+phase)+.052*sin(theta*21.+d*12.);
      float cracks=smoothstep(.81,1.,cos(theta*17.+sin(d*16.)));
      alpha=(1.-smoothstep(.06,ragged,d))*(.94-.38*cracks);
    } else if (k<1.5) {
      // Telegraph edge is the true damage radius. Both the inner fill and
      // the exterior countdown track move toward impact.
      float sweep=step(fract(angle+.5),u);
      float rim=band(d-.966,.019,aa);
      float outline=band(d-.95,.049,aa);
      float marks=abs(fract(angle*12.+.5)-.5);
      float teeth=band(d-.785-marks*.31,.019,aa)*step(marks,.26);
      float front=band(d-u*.928,.014,aa);
      float track=band(d-.889,.022,aa)*sweep;
      float bright=max(front,max(track,teeth));
      float fill=(.14+.18*step(d,u)+.1*u)*step(d,.99);
      float pulse=.5+.5*sin(phase*9.+u*9.);
      c=mix(c,vec3(.024,.006,.025),outline*(1.-rim)*.9);
      c=mix(c,vec3(1.),.25*rim+.62*bright+.13*pulse);
      alpha=max(fill,max(outline*.94,bright*.92));
    } else if (k<2.5) {
      // A fast pressure wave with a trailing, broken secondary ring.
      float wave=band(d-.92,.015+.051*(1.-u),aa);
      float echo=band(d-.75,.014,aa)*smoothstep(-.45,.2,sin(theta*7.+u*4.));
      c=mix(c,vec3(1.),wave*.55);
      alpha=wave+.57*echo+.29*band(d-.91,.16,aa);
    } else if (k<3.5) {
      // Tapered travelling blade. Its tip follows the combo direction.
      float arc=theta*phase;
      float f=smoothstep(-1.74,-.6,arc)*smoothstep(-1.79,-1.33,-arc);
      f*=1.-smoothstep(-1.66+u*5.3,-.97+u*5.3,arc);
      float blade=band(d-.89,.055*f,aa);
      float wake=band(d-.76,.16*f,aa);
      c=mix(c,vec3(1.),blade*.83);
      alpha=f*(blade+.52*wake+.53*band(d-.60,.015,aa));
    } else if (k<4.5) {
      // Target reticle. Four fixed arrowheads point inwards independently
      // of the rotating dashed ring, so the target reads against snow.
      float tri=abs(fract(angle*4.+.5)-.5);
      float arrows=step(tri,.128)*band(d-.65-tri*1.55,.071,aa);
      float ring=band(d-.874,.026,aa)*smoothstep(-.08,.04,cos(theta*8.+phase));
      float border=band(d-.874,.055,aa);
      c=mix(vec3(.045,.013,.009),c,max(arrows,ring));
      alpha=max(max(arrows,ring),.8*border);
    } else if (k<5.5) {
      // Faceted shield set just in front of the defender.
      float edge=max(abs(p.x),.50*abs(p.x)+.866*abs(p.y));
      float rim=band(edge-.825,.028,aa);
      float seam=band(edge-.74,.009,aa);
      float glint=band(p.y-.28*p.x-sin(phase*3.)*.98,.13,aa);
      c=mix(c,vec3(1.),rim*.71);
      alpha=(.16+.20*glint+.32*edge)*step(edge,.84)+rim+seam*.7;
    } else if(k<6.5) {
      // Spell circle with counter-rotating triangular sigils.
      float q=abs(fract(angle*6.+phase*.12)-.5);
      float runes=band(abs(d-.7)+q*.86-.14,.015,aa);
      float star=band(d-.47-.135*cos(theta*6.-phase),.016,aa);
      float arc=step(.15,fract(angle*12.-phase*.07));
      alpha=band(d-.955,.022,aa)+arc*band(d-.886,.013,aa)+runes+star;
    } else if (k<9.5) {
      // Secondary motifs stay within the red damage warning. Distinct petal,
      // whirlpool and sight shapes also differentiate attacks without color.
      float petals=band(d-.49-.25*cos(theta*6.+phase),.039,aa);
      float spiral=band(sin(theta*2.+phase*4.+d*10.)*.21,.055,aa);
      float sight=band(min(abs(p.x),abs(p.y)),.033,aa)+band(d-.46,.031,aa);
      float icon=k<7.5?petals:(k<8.5?spiral:sight);
      alpha=icon*smoothstep(.03,.22,d)*(1.-smoothstep(.65,.83,d));
      c=mix(c,vec3(1.),.17+.56*u);
    } else {
      // Local +Y maps to the server's forward (+Z) axis. The center and
      // extents come from the same shape data as the collision test.
      bool cone=k<10.5;
      float bound=cone?min(1.-d,(phase-abs(theta))*d):1.-max(abs(p.x),abs(p.y));
      float travel=cone?d:.5+.5*p.y;
      float w=clamp(fwidth(bound),.003,.052);
      float edge=band(bound-.035,.023,w);
      float line=band(travel-u,.018,aa);
      float ticks=step(.76,fract(travel*8.))*step(bound,.11);
      float lit=max(edge,max(line,ticks*.68));
      c=mix(c,vec3(1.,.95,.68),lit*.91);
      alpha=max(lit,.19+.24*step(travel,u)+.13*u)*smoothstep(-w,w,bound);
    }
  ` + footer;
const spriteShader = header + `
    if (k<.5) {
      float core=1.-smoothstep(.01,.28,d);
      c=mix(c,vec3(1.),core*.91);
      alpha=pow(max(0.,1.-d),2.)+.42*core;
    } else if (k<1.5) {
      // A soft soot cloud, drawn after opaque shards.
      float cloud=d+.069*sin(13.*p.x+phase)*sin(9.*p.y+u*3.);
      alpha=1.-smoothstep(.18,.94,cloud);
    } else if (k<2.5) {
      alpha=band(min(abs(p.x),abs(p.y)),.19,aa)*step(d,.86);
    } else if(k<3.5){
      float f=abs(p.x)+abs(p.y)+5.*abs(p.x*p.y);
      c=mix(c,vec3(1.),1.-smoothstep(0.,.48,d));
      alpha=(1.-smoothstep(.64,.89,f))+.35*(1.-smoothstep(.06,.85,d));
    } else if(k<4.5){
      float height=p.y*.5+.5;
      float beam=abs(p.x)*(.91+.24*height);
      float streak=.5+.5*cos(p.x*44.+sin(phase*3.+p.x*7.));
      float center=exp(-beam*14.);
      c=mix(c,vec3(1.),.81*center);
      alpha=(center+(.45+.33*streak)*exp(-beam*4.))*(1.-smoothstep(.23,1.,height))*smoothstep(0.,.038,height);
    } else {
      float a0=atan(p.y,p.x+.00001);
      float t=phase*1.47;
      float whirl=sin(3.*a0+10.*d+1.7*sin(8.*d-t)-t*1.7);
      float tide=cos(7.*a0+27.*d+1.3*whirl-t*2.4);
      float filaments=.64*smoothstep(.68,.96,whirl)+.36*smoothstep(.77,.99,tide);
      float stepMarks=step(.24,fract(12.*a0/6.283185-t*.57));
      float runes=abs(fract(8.*a0/6.283185+.17*t)-.5);
      float arc=band(d-.765,.021,aa)+stepMarks*band(d-.825,.011,aa);
      arc+=band(abs(d-.881)+runes*.28-.047,.009,aa);
      float flare=exp(-abs(d-.765)*17.);
      float heat=arc+.35*flare+.31*filaments;
      vec3 current=mix(vec3(.016,.016,.144),c,clamp(.22+.23*whirl+heat+.11*tide,0.,1.));
      c=mix(current,vec3(.88,1.,.99),clamp(heat,0.,1.));
      alpha=clamp(.83*(1.-smoothstep(.709,.77,d))+arc+.41*flare,0.,1.);
    }
  ` + footer;

class Batch {
  constructor(group, name, capacity, fragment, billboard=false) {
    let geometry, material;
    if (fragment) {
      geometry = new T.PlaneGeometry(2,2);
      this.params = new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('params',this.params);
      material = new T.ShaderMaterial({
        vertexShader:vertex, fragmentShader:fragment, defines:billboard ? {BILLBOARD:1} : {},
        transparent:true, depthWrite:false, depthTest:true, toneMapped:false,
        side:T.DoubleSide, forceSinglePass:true,
      });
    } else {
      geometry = new T.OctahedronGeometry(1,0);
      // Bake a small contrast shift per face. Flying shards stay legible even
      // when the world lights are turned down for night or battery saving.
      const normals = geometry.getAttribute('normal'), colors = [];
      for(let i=0;i<normals.count;i++){
        const v=.74+.25*normals.getY(i)+.11*normals.getX(i);
        colors.push(v,v,v);
      }
      geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    }
    const m=this.mesh=new T.InstancedMesh(geometry,material,capacity);
    m.name=name;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false;
    m.visible=false;
    m.renderOrder=billboard ? 4 : 3;
    m.count=0;
    group.add(m);
    this.capacity=capacity;
    this.transform=new T.Object3D();
    this.rgb=new T.Color();
  }
  put(x,y,z,w,h,depth,color,rx=0,ry=0,rz=0,kind=0,progress=0,alpha=1,phase=0) {
    const m=this.mesh;
    if(m.count>=this.capacity || alpha<=0 || w<=0 || h<=0) return;
    const i=m.count++, o=this.transform;
    o.position.set(x,y,z);
    o.rotation.set(rx,ry,rz,'YXZ');
    o.scale.set(w,h,depth);
    o.updateMatrix();
    m.setMatrixAt(i,o.matrix);
    m.setColorAt(i,this.rgb.setHex(color));
    this.params?.setXYZW(i,kind,progress,alpha,phase);
  }
  flush() {
    const m=this.mesh;
    m.visible=m.count>0;
    if(!m.visible)return;
    for (const attr of [m.instanceMatrix,m.instanceColor,this.params]) {
      if(!attr)continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,m.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

class Pool {
  constructor(n) {
    this.data=Array.from({length:n},()=>({life:0}));
    this.cursor=0;
  }
  take(life) {
    const o=this.data[this.cursor];
    this.cursor=(this.cursor+1)%this.data.length;
    o.life=life; o.age=0;
    return o;
  }
  reset() { for(const v of this.data) v.life=0; }
}

const FLOOR=.105;
export class Effects {
  constructor(scene) {
    this.root=new T.Group();
    this.root.name='Lumina • action effects';
    scene.add(this.root);
    this.rewards=new Rewards(this.root);
    this.glyphs=new Batch(this.root,'Impact marks and warnings',240,floorShader);
    this.lightSprites=new Batch(this.root,'Fire, smoke and magic',640,spriteShader,true);
    this.shards=new Batch(this.root,'Debris and projectiles',640);
    this.batches=[this.glyphs,this.lightSprites,this.shards];
    this.particles=new Pool(440);
    this.flashes=new Pool(64);
    this.scorches=new Pool(32);
    this.tracers=new Pool(40);
    this.flights=new Map();
    // Keep the light count constant. Adding/removing lights mid-combo would
    // make Three recompile unrelated world materials on the critical frame.
    this.flashLight=new T.PointLight(0xffffff,0,8,2);
    this.root.add(this.flashLight);
    this.clock=0;
    this.quality=.7;
  }
  clear() {
    this.rewards.clear();
    for(const p of [this.particles,this.flashes,this.scorches,this.tracers]) p.reset();
    for(const b of this.batches){b.mesh.count=0;b.mesh.visible=false;}
    this.flashLight.intensity=0;
    this.flights.clear();
  }
  dispose() {
    this.clear();
    this.rewards.dispose();
    for(const b of this.batches)b.dispose();
    this.flashLight.dispose();
    this.root.removeFromParent();
  }
  // Ring, blade, ward, rune, or pressure burst.
  mark(x,y,z,kind,r,c,life,yaw=0,tilt=Math.PI/2,phase=1,light=0) {
    const m=(kind===0?this.scorches:this.flashes).take(life);
    m.x=x; m.y=y; m.z=z; m.r=r; m.c=c; m.kind=kind;
    m.yaw=yaw; m.tilt=tilt; m.phase=phase; m.light=light;
  }
  spray(x,y,z,kind,n,color,speed,up,size,life,gravity=12) {
    const count=max(1, floor(n*(.24+.76*this.quality)));
    const start=random()*TAU;
    for(let i=0;i<count;i++){
      const p=this.particles.take(life*(.6+random()*.52));
      const a=start+TAU*(i+random()*.77)/count, v=speed*(.16+random()*.84);
      p.kind=kind; p.x=x; p.y=y; p.z=z; p.a=a;
      p.vx=v*sin(a); p.vz=v*cos(a); p.vy=up*(.28+random()*.84);
      p.size=size*(.6+.76*random()); p.g=gravity;
      p.spin=(random()-.5)*15; p.c=color;
    }
  }
  event(e) {
    if(!e || !Number.isFinite(e.x) || !Number.isFinite(e.z))return;
    const {x,z,type}=e, y=e.y||0, r=e.r||2, yaw=e.yaw||0;
    const frontX=x+sin(yaw)*.66, frontZ=z+cos(yaw)*.66;
    switch(type) {
      case 'attack': {
        if(e.bolt && Number.isFinite(e.tx+e.ty+e.tz)){
          const star=e.bolt==='star', bolt=this.tracers.take(star?.25:.19);
          bolt.hook=!!e.skyhook;
          bolt.c=bolt.hook?hue.gold:star?hue.storm:hue.leaf;
          if(bolt.hook){
            // Let a melee strike read clearly even when its target is high
            // above the floor and the contact point is against a parapet.
            this.mark(e.tx,e.ty,e.tz,6,.96,hue.frost,.48,yaw,0,1,18);
            this.spray(e.tx,e.ty,e.tz,'spark',11,hue.gold,2.54,2.1,.113,.51,8);
          }
          bolt.x=frontX; bolt.y=y+(star?1.38:1.16); bolt.z=frontZ;
          bolt.dx=e.tx-bolt.x; bolt.dy=e.ty-bolt.y; bolt.dz=e.tz-bolt.z;
          const planar=sqrt(bolt.dx*bolt.dx+bolt.dz*bolt.dz);
          bolt.length=sqrt(planar*planar+bolt.dy*bolt.dy);
          bolt.pitch=Math.atan2(planar,bolt.dy); bolt.yaw=Math.atan2(bolt.dx,bolt.dz);
          bolt.width=star?.103:.061;
          this.spray(bolt.x,bolt.y,bolt.z,'spark',4,bolt.c,1.11,.83,.074,.26,1);
          break;
        }
        const third=e.combo===3, sign=e.combo===2?-1:1;
        if(e.heavy){
          this.mark(x,y+1.06,z,3,2.82,hue.fire,.35,yaw,Math.PI/2-.46,-1,16);
          this.spray(frontX,y+.71,frontZ,'ribbon',12,hue.gold,2.7,3.6,.109,.48,8);
        }
        this.mark(x,y+.96,z,3,third?2.55:2.05,third?hue.gold:0xc1fbff,.27,yaw,Math.PI/2+.19*sign,sign);
        this.spray(frontX,y+.78,frontZ,'spark',6,hue.white,1.7,1.9,.055,.29,4);
        break;
      }
      case 'roll':
        this.mark(x,FLOOR,z,2,.88,0xb2e8ef,.28);
        this.spray(x,.31,z,'smoke',6,0xbdc5b9,1.65,1,.32,.43,0);
        break;
      case 'hit': {
        const tagColor={Critical:hue.gold,Discharge:hue.tide,Burn:hue.fire,Bleed:0xff5287,Resist:hue.ice}[e.tag];
        this.spray(x,y+.87,z,'spark',e.heavy?13:7,tagColor||(e.ally?0xff875d:0xffe277),4,3.7,.089,.4);
        this.spray(x,y+.93,z,'glow',1,e.ally?0xff7139:hue.white,0,0,.69,.2,0);
        if(tagColor)this.mark(x,y+.83,z,2,e.heavy?1.22:.72,tagColor,.27,yaw,.36,1,5);
        break;
      }
      case 'parry': case 'block': {
        const parry=type==='parry', c=parry?hue.gold:hue.frost;
        this.mark(frontX,1,frontZ,5,parry?1.65:1.02,c,.4,yaw,0,1,parry?12:3);
        this.spray(frontX,1,frontZ,'spark',parry?20:8,c,5,4,.1,.53);
        if(parry)this.mark(x,FLOOR,z,2,2.55,c,.34);
        break;
      }
      case 'explosion': case 'shatter': {
        const frozen=type==='shatter', color=hue[e.kind]||(frozen?hue.ice:0xff9737);
        const floral=e.kind==='petal'||e.kind==='bloom', tidal=e.kind==='tide'||e.kind==='vortex';
        const wall=e.kind==='wall';
        this.mark(x,FLOOR,z,2,r,color,.58,0,Math.PI/2,1,75);
        this.mark(x,.08,z,0,r*.78,frozen?color:0x211224,frozen?2.6:12,random()*TAU);
        this.spray(x,.62,z,'glow',5,color,r*.46,3.3,min(r*.59,2.1),.5,1.4);
        this.spray(x,.41,z,'shard',wall?27:17,frozen?color:0x5f4550,r*1.25,7.5,wall?.29:.18,1.3,17);
        this.spray(x,.49,z,'spark',22,frozen?hue.white:hue.gold,r*1.58,6,.14,.81,14);
        if(floral||tidal){
          this.spray(x,.22,z,'ribbon',21,color,r*.88,4.5,.154,1.25,4.7);
          this.spray(x,.32,z,'ribbon',13,floral?hue.leaf:hue.ice,r*.48,3.6,.116,.94,3.9);
        }else{
          this.spray(x,.61,z,'smoke',7,frozen?0xb3f4ff:0x513848,r*.57,2.5,.85,1.49,.5);
          if(!frozen){
            this.spray(x,.23,z,'fireball',9,hue.fire,r*.79,4.5,.73,.72,3.6);
            this.spray(x,.46,z,'spark',9,0xff5c24,r*.64,7.2,.119,1.4,9);
          }
        }
        break;
      }
      case 'skill': case 'phase': {
        const c=type==='phase'?0xff417a:hue[e.element]||hue.storm;
        this.mark(x,y+FLOOR,z,6,r,c,.89,0,Math.PI/2,1,33);
        this.mark(x,y+FLOOR,z,2,r,c,.44);
        this.spray(x,y+.68,z,'glow',3,c,.72,2.9,1.22,.55,0);
        this.spray(x,y+.2,z,'spark',27,c,r*1.8,4,.16,.82,5);
        if(e.duet){
          this.mark(x,y+FLOOR,z,6,r*1.46,hue.gold,1.21,0,Math.PI/2,1,57);
          this.spray(x,y+.2,z,'helix',28,hue.gold,r,0,.12,1.26,0);
          this.spray(x,y+.2,z,'helix',28,hue.frost,r,0,.12,1.26,0);
        }else if(e.element==='storm'||type==='phase') this.spray(x,y+.15,z,'pillar',10,c,1,0,.36,.68,0);
        break;
      }
      case 'heal':
        this.spray(x,.97,z,'cross',8,hue.leaf,1.16,1.75,.145,1.1,.4);
        this.mark(x,FLOOR,z,6,1.32,hue.leaf,.6);
        break;
      case 'victory':
        this.mark(x,FLOOR,z,2,7.6,hue.gold,.92,0,Math.PI/2,1,62);
        this.mark(x,FLOOR+.012,z,2,5.8,hue.white,1.33);
        this.mark(x,FLOOR,z,12,8.5,hue.gold,1.92);
        this.spray(x,.17,z,'helix',32,hue.gold,1.9,0,.14,1.86,0);
        this.spray(x,.17,z,'helix',32,hue.ice,1.9,0,.13,1.92,0);
        break;
      case 'chest': {
        const c=rewardColors[e.rarity]||hue.gold;
        this.mark(x,FLOOR,z,2,3.4,c,.91,0,Math.PI/2,1,24);
        this.spray(x,.75,z,'spark',31,c,3.1,5.9,.15,1.21,9);
        this.spray(x,.75,z,'ribbon',19,hue.gold,2.3,4.6,.12,.98,9);
        break;
      }
      case 'startle':
        this.mark(x,.11,z,2,3.55,hue.ice,.78);
        this.spray(x,.17,z,'ribbon',28,hue.tide,3.21,5.4,.18,.91,11);
        this.spray(x,.14,z,'spark',24,hue.white,4,6,.12,1.01,13);
        break;
      case 'death': case 'quest': case 'loot': case 'craft':
        this.spray(x,y+.64,z,'spark',e.boss?35:13,hue.gold,e.boss?4:1.72,3.7,.127,.89,5.5);
        if(e.boss||type==='quest') this.mark(x,FLOOR,z,6,e.boss?4:1.5,hue.gold,.8,0,Math.PI/2,1,16);
        break;
      case 'draw': case 'sheathe':
        this.spray(x,.84,z,'spark',7,type==='draw'?hue.gold:hue.leaf,1.8,2,.077,.44,4);
        break;
      case 'plant': case 'harvest':
        this.spray(x,.37,z,'spark',10,type==='plant'?hue.leaf:hue.gold,1.16,2.16,.095,.79,3);
        break;
      case 'water': case 'fish': case 'travel':
        this.mark(x,FLOOR,z,2,1.3,hue.frost,.63);
        this.spray(x,.38,z,'shard',10,hue.ice,1.84,2.98,.062,.7,9);
        break;
    }
  }
  update(s,dt,q=1) {
    dt=Number.isFinite(dt)?min(.05,max(0,dt)):0;
    this.clock+=dt;
    this.quality=clamp(q);
    const player=s?.self, zone=player?.zone;
    for(const b of this.batches)b.mesh.count=0;
    const time=this.clock;
    this.flashLight.intensity=0;
    this.flights.clear();
    // Reserve capacity for gameplay information before purely decorative dust.
    for (const h of s?.hazards||empty) {
      if (h.cancelled || (h.zone && h.zone!==zone))continue;
      const u=clamp(1-h.t/max(.001,h.delay));
      const c=h.kind==='bomb'||h.kind==='storm'?hue.safe:hue.hostile;
      if(h.shape==='cone')
        this.glyphs.put(h.x,FLOOR+.01,h.z,h.r,h.r,1,c,Math.PI/2,h.yaw,0,10,u,1,h.halfAngle);
      else if(h.shape==='lane')
        this.glyphs.put(h.x,FLOOR+.01,h.z,h.halfWidth,h.halfLength,1,c,Math.PI/2,h.yaw,0,11,u,1,time);
      else this.glyphs.put(h.x,FLOOR+.01,h.z,h.r,h.r,1,c,Math.PI/2,0,0,1,u,1,time);
      this.flights.set(h.id,h);
    }
    if(q>.4)for(const h of this.flights.values()){
      const motif=h.kind==='bloom'||h.kind==='petal'?7:h.kind==='tide'||h.kind==='vortex'?8:h.kind==='cannon'?9:0;
      if(!motif||h.shape==='cone'||h.shape==='lane')continue;
      this.glyphs.put(h.x,FLOOR+.014,h.z,h.r,h.r,1,hue[h.kind],Math.PI/2,0,0,motif,clamp(1-h.t/max(.001,h.delay)),.81,time);
    }
    if(player?.duel?.ambush){
      const foe=s.players.find(a=>a.id===player.duel.rival),alert=foe?.duel?.warning
      if(foe?.duel?.guard>0){
        this.glyphs.put(foe.x,.28,foe.z,2.98,2.98,1,hue.ice,Math.PI/2,0,0,6,foe.duel.guard,.9,time)
      }
      if(alert){
        // The amber lanes and server shells share the same locked bearing.
        const u=clamp(1-alert.left/alert.delay)
        const reach=Math.hypot(alert.x-foe.x,alert.z-foe.z)*.5+2
        for(const spread of alert.burst?scatter:broadside){
          const heading=foe.duel.aim+spread
          const x=foe.x+sin(heading)*reach,z=foe.z+cos(heading)*reach
          this.glyphs.put(x,.28,z,.55,reach,1,hue.cannon,Math.PI/2,heading,0,11,u,.9,time)
        }
        this.glyphs.put(alert.x,.31,alert.z,2.4,2.4,1,hue.hostile,Math.PI/2,0,0,1,u,1,time)
      }
    }
    if(player?.duel?.naval&&player.duel.guard>0){
      this.glyphs.put(player.x,.28,player.z,2.98,2.98,1,hue.safe,Math.PI/2,0,0,6,player.duel.guard,.9,time)
    }
    if(s?.duelShots?.length)navalShots(this,s)
    for(const shot of s?.shots||empty) {
      if(shot.zone && shot.zone!==zone)continue;
      const h=this.flights.get(shot.id), u=h?clamp(1-h.t/max(.001,h.delay)):0;
      const c=hue[shot.kind]|| (shot.kind==='hail'||shot.kind==='volley'?hue.ice:
        shot.kind==='storm'||shot.kind==='bomb'?hue.safe:hue.fire);
      const arrow=shot.kind==='arrow', size=arrow?.058:shot.kind==='cannon'?.26:.167;
      let yaw=0, pitch=0;
      if(h && Number.isFinite(shot.x0)){
        const dx=h.x-shot.x0, dz=h.z-shot.z0, dy=-shot.y0+(h.arc>7?0:4*h.arc*(1-2*u));
        yaw=Math.atan2(dx,dz);
        pitch=Math.atan2(sqrt(dx*dx+dz*dz),dy);
        // Reconstruct the ballistic path at earlier times. Trails stay smooth
        // across packet gaps and don't teleport from a recycled projectile.
        const length=2+floor(q*5);
        for(let j=1;j<=length;j++) {
          const t=u-.125*j/length;
          if(t<0)break;
          const a=1-j/(length+1);
          const y=(1-t)*shot.y0+(h.arc>7?0:h.arc*4*t*(1-t));
          const w=size*2.1*a;
          this.lightSprites.put(shot.x0+t*dx,y,shot.z0+t*dz,w,w,1,c,0,0,0,0,0,.77*a);
        }
      }
      this.shards.put(shot.x,shot.y,shot.z,size,arrow?.43:.23,size,hue.white,pitch,yaw);
      this.lightSprites.put(shot.x,shot.y,shot.z,size*3.5,size*3.5,1,c);
    }
    // Tracers are ground-to-target hitscan streaks. The line always ends at
    // the contact point, even when the struck creature has already moved.
    for(const bolt of this.tracers.data){
      if(!bolt.life)continue;
      const u=bolt.age/bolt.life;
      bolt.age+=dt;
      if(u>=1){bolt.life=0;continue}
      const left=(1-u)**2, t=1-left*.5, w=bolt.width*(1-u*.68);
      this.shards.put(bolt.x+t*bolt.dx,bolt.y+t*bolt.dy,bolt.z+t*bolt.dz,
        w,left*bolt.length*.5,w,bolt.c,bolt.pitch,bolt.yaw);
      if(bolt.hook){
        const length=6+floor(13*this.quality);
        for(let j=0;j<length;j++){
          const f=j/length, a=f*TAU*2.5+u*1.8, r=.28*sin(f*Math.PI);
          const x=bolt.x+f*bolt.dx+r*cos(bolt.yaw)*cos(a);
          const z=bolt.z+f*bolt.dz-r*sin(bolt.yaw)*cos(a);
          this.lightSprites.put(x,bolt.y+f*bolt.dy+r*sin(a),z,.16,.16,1,hue.frost,0,0,0,3,u,1-u);
        }
      }
      const dots=2+floor(6*this.quality);
      for(let i=0;i<dots;i++){
        const f=1-left*i/dots, r=w*(3-i/dots);
        this.lightSprites.put(bolt.x+f*bolt.dx,bolt.y+f*bolt.dy,bolt.z+f*bolt.dz,r,r,1,bolt.c,0,0,0,0,u,left);
      }
    }
    if(player){
      if(player.target){
        for(const m of (player.arena?s.players:s.enemies)||empty){
          if(m.id!==player.target||m.hp<=0||(m.zone&&m.zone!==zone))continue;
          const radius=max(m.boss?1.66:.94,(m.radius||0)+.37);
          this.glyphs.put(m.x,(m.y||0)+FLOOR,m.z,radius,radius,1,hue.gold,Math.PI/2,0,0,4,0,1,time*2.3);
          break;
        }
      }
      this.guard(player);
      for (const p of s.players||empty) if(!p.zone||p.zone===zone)this.guard(p);
    }
    this.rewards.update(s,this);
    for(const m of this.scorches.data) {
      if(!m.life)continue;
      m.age+=dt;
      if(m.age>=m.life){m.life=0;continue;}
      this.glyphs.put(m.x,m.y,m.z,m.r,m.r,1,m.c,m.tilt,m.yaw,0,0,0,.85*clamp((m.life-m.age)*.6),m.yaw);
    }
    let best=0;
    for(const m of this.flashes.data) {
      if(!m.life)continue;
      const u=m.age/m.life;
      m.age+=dt;
      if(u>=1){m.life=0;continue;}
      const k=m.kind;
      if(k===12){
        const height=m.r*min(1,u*5);
        this.lightSprites.put(m.x,m.y+height*.5,m.z,2.25,height*.5,1,m.c,0,0,0,4,u,clamp(1.71-1.75*u),time);
        continue;
      }
      const radius=m.r*(k===2?.08+.92*(1-(1-u)**3):k===3?.83+.17*u:k===6?.71+.29*clamp(u*4):.57+.43*u);
      const alpha=k===3?clamp((1-u)*2.5):k===6?clamp(1.45-u*1.45)*.82:1-u;
      this.glyphs.put(m.x,m.y,m.z,radius,radius,1,m.c,m.tilt,m.yaw,0,k,u,alpha,k===3?m.phase:time);
      if(m.light && u<.63){
        const intensity=m.light*(1-u/.63)**2;
        const dx=m.x-(player?.x||0), dz=m.z-(player?.z||0);
        const priority=intensity/(1+dx*dx+dz*dz);
        if(priority>best){
          this.flashLight.position.set(m.x,m.y+1.32,m.z);
          this.flashLight.color.setHex(m.c);
          this.flashLight.intensity=intensity*(.6+q*.4);
          best=priority;
        }
      }
    }
    const limit=95+floor(345*this.quality);
    let seen=0;
    // Newest particles take priority. Time integration is analytic, so skipping
    // an old particle never prolongs its life or adds frame-rate-dependent drift.
    const pool=this.particles, n=pool.data.length;
    for(let i=1;i<=n;i++){
      const p=pool.data[(pool.cursor+n-i)%n];
      if(!p.life)continue;
      p.age+=dt;
      if(p.age>=p.life){p.life=0;continue;}
      if(++seen>limit)continue;
      const t=p.age, u=t/p.life;
      const x=p.x+p.vx*t, y=p.y+p.vy*t-.5*p.g*t*t, z=p.z+p.vz*t;
      if(y<0){p.life=0;continue;}
      const r=p.size*(1-u*.78);
      if(p.kind==='ribbon'){
        const a=p.a+u*2.86;
        const radius=sqrt(p.vx*p.vx+p.vz*p.vz)*t;
        this.shards.put(p.x+radius*cos(a),y,p.z+radius*sin(a),r*.68,r*1.76,r*.24,p.c,t*p.spin,a,1.21);
      }else if(p.kind==='helix'){
        const k=(u+.19*p.a)%1,a=k*TAU*1.16+(p.c===hue.gold?0:Math.PI);
        const radius=1.87-.93*k;
        this.lightSprites.put(p.x+radius*cos(a),p.y+4.16*k,p.z+radius*sin(a),r*2.4,r*2.4,1,p.c,0,0,0,3,u,1-u);
      }else if(p.kind==='fireball'){
        const w=p.size*Math.sin(Math.PI*u);
        this.lightSprites.put(x,y,z,w,w,1,u<.38?hue.gold:u<.69?hue.fire:0xc64e2d,0,0,0,1,u,.93-u*.69,p.a);
      }else if(p.kind==='shard'){
        this.shards.put(x,y,z,r*.79,r*1.82,r*.83,p.c,t*p.spin,p.a,t*p.spin*.72);
      }else if(p.kind==='pillar'){
        const w=r*.53, h=3.7*sin(u*Math.PI);
        this.shards.put(x,y+h,z,w,h,w,p.c,.05,p.a,.16);
      }else{
        const smoke=p.kind==='smoke', glow=p.kind==='glow';
        const kind=smoke?1:glow?0:p.kind==='cross'?2:3;
        const w=smoke?p.size*(.55+1.23*u):glow?p.size*(1+.62*u):r;
        const a=smoke?.48*sin(Math.PI*u):1-u*u;
        this.lightSprites.put(x,y,z,w,w,1,p.c,0,0,0,kind,u,a,p.a);
      }
    }
    for(const b of this.batches)b.flush();
  }
  guard(p) {
    if(p.block){
      const yaw=p.yaw||0;
      this.glyphs.put(p.x+sin(yaw)*.63,1,p.z+cos(yaw)*.63,1,1.12,1,hue.frost,0,yaw,0,5,0,.72,this.clock);
    }
    if(p.shield>0) {
      this.glyphs.put(p.x,FLOOR,p.z,1.06,1.06,1,hue.gold,Math.PI/2,0,0,6,0,.72,this.clock);
    }
  }
}
