// Realm of Lumina • deterministic environment geometry for lazy zone loading.
// Active positions, trigger areas and the markers above gates belong to the realm.
import {C, random} from './geometry.js'
import {frame,pavilion} from './village.js'
import {minePosts,mirrorHouses,coastTrees,coastHeight,coastRoad} from './atlas.js'
import {ZONES,GUARDIANS,PRIME,arenaSafe} from './luminaConfig.js'
const {PI,abs,cos,sin,max,min,hypot,floor}=Math,T=PI*2,up=[0,1,0]
const cyan=[.34,1.46,1.72],gold=[1.63,1.165,.56],hot=[1.895,.278,.105],violet=[1.127,.483,1.72]
const cream='#fff5cf',brass='#d99a55',bronze='#a6664e',navy='#292451',stone='#646691'
const tint=(c,k)=>C(c).map(q=>min(1,q*k))
const pick=(r,options)=>options[floor(r()*options.length)]
const radial=(x,y,z,a,r)=>[x+sin(a)*r,y,z+cos(a)*r]
function strip(b,x,y,z,r,w,c,n=48){
  for(let j=0;j<n;j++){
    const p=(k,R)=>radial(x,y,z,T*k/n,R)
    b.quad(p(j,r),p(j,r+w),p(j+1,r+w),p(j+1,r),c,up)
  }
}
// Color bands and diamond-shaped cymas line a sunken tiled roundel. The
// fine outlines use separate offsets from the two thicker slabs.
function seal(b,x,z,y,R,accent,fill=navy,rays=12){
  const n=rays*3
  b.disc(x,y,z,R,fill,n)
  const p=(k,r,offset)=>radial(x,y+offset,z,T*k/n,R*r)
  for(let i=0;i<n;i++){
    b.quad(p(i+.04,.735,.008),p(i+.04,.948,.008),p(i+.96,.948,.008),p(i+.96,.735,.008),tint(fill,i%3?1.19:1.32),up)
    b.tri(p(i+.11,.83,.017),p(i+.89,.83,.017),p(i+.5,.917,.017),i%3?brass:accent,up)
    if(i%3!==0)continue
    b.tri(p(i+.5,.721,.011),p(i+1.21,.461,.011),p(i+.5,.182,.011),brass,up)
    b.tri(p(i+.5,.721,.011),p(i-.21,.461,.011),p(i+.5,.182,.011),accent,up)
    b.tri(p(i+.32,.544,.018),p(i+.68,.544,.018),p(i+.5,.622,.018),fill,up)
  }
  for(const k of [.188,.689,.97])strip(b,x,y+.019,z,k*R,.072,k>.9?accent:brass,n)
}
function splinter(b,x,y,z,H,W,r,c){
  const n=5,phase=T*r(),top=[x+W*(r()-.5),y+H,z+W*(r()-.5)]
  const p=i=>radial(x,y,z,phase+T*i/n,W)
  const q=i=>radial(x,y+H*(.51+.16*sin(phase+i*T/n)),z,phase+T*(i+.24)/n,W*.79)
  for(let i=0;i<n;i++){
    b.quad(p(i),q(i),q(i+1),p(i+1),tint(c,.8+.3*r()))
    b.tri(q(i),top,q(i+1),tint(c,.98+.33*r()))
  }
}
function pennant(f,X,Y,Z,w,h,color,trim,seed){
  const p=(k,t)=>[X+w*(k+.126*sin(T*t+seed)),Y-h*t-.42*h*(1-abs(k))*t**5,Z+.18*sin(t*5.1+seed)+.05*cos(k)]
  for(let i=0;i<6;i++){
    const a=i/6,d=(i+1)/6
    f.quad(p(-1,a),p(0,a),p(0,d),p(-1,d),color,[0,0,1])
    f.quad(p(0,a),p(1,a),p(1,d),p(0,d),color,[0,0,1])
    for(const s of [-1,1]){
      const border=(k,t)=>{const v=p(k*s,t);v[2]+=.035;return v}
      f.quad(border(.93,a),border(.85,a),border(.85,d),border(.93,d),trim,[0,0,1])
    }
  }
  f.rod([X-w*1.14,Y,Z],[X+w*1.14,Y,Z],.058,brass)
  f.ring(X,Y-h*.357,Z+.27,w*.626,.074,trim,4)
  f.jewel(X,Y-h*.357,Z+.27,w*.27,w*.817,trim,4)
}

function gallery(b,zone,accent,base){
  const r=random(514),[l,t,h,d]=ZONES[zone].bounds
  for(let i=l-2;i<h+2;i+=2)for(let j=t-2;j<d+2;j+=2){
    const coeff=abs(i+1)>9?.61:abs(i+1)>3?.814:1.054
    const c=tint(base,coeff*(.88+r()*.205))
    const p=(u,v)=>[i+u,0,j+v]
    b.quad(p(0,0),p(0,2),p(2,2),p(2,0),c,up)
    // Raised beveled edges on the processional way, quiet tiles on the sides.
    if(abs(i+1)<=3){
      b.quad([i+.026,.009,j+.026],[i+.026,.009,j+1.974],[i+1.974,.009,j+1.974],[i+1.974,.009,j+.026],tint(c,1.138),up)
      if(i===0&&!(j%4))for(let k of [-1,1]){
        b.tri([0,.023,j+.56],[k*.87,.023,j+1.22],[0,.023,j+.867],k===1?brass:accent,up)
      }
    }
  }
  for(const k of [-1,1]){
    for(const [o,w,c] of [[3.78,.093,brass],[3.98,.048,accent],[10.47,.09,accent],[10.83,.21,brass]]){
      const X=k*o
      b.quad([X,.022,t],[X,.022,d],[X+w,.022,d],[X+w,.022,t],c,up)
    }
    for(let i=-41;i<=11;i+=2){
      const X=k*4.56
      b.quad([X,.018,i-.53],[X+.31,.018,i],[X,.018,i+.53],[X-.31,.018,i],i%4===-1?accent:brass,up)
    }
  }
  const center=zone==='heart'?PRIME:GUARDIANS.find(p=>p.zone===zone)
  seal(b,center.x,center.y,.033,6.52,accent,zone==='caldera'?'#521e38':'#484581')
  seal(b,0,8,.038,2.25,accent,navy,8)
}
function pillars(b,x,z,zone,accent) {
  const f=frame(b,x,z,x>0?-PI/2:PI/2)
  const pale=zone==='heart',iron=zone==='caldera'
  const body=pale?'#e5dac2':iron?'#482b46':'#59587d',rim=iron?bronze:brass
  f.spire(0,-.03,0,.895,.486,body,.833,8)
  f.spire(0,.456,0,.839,.32,rim,.565,8)
  f.spire(0,.776,0,.564,6.308,body,.401,8)
  for(const y of [.798,1.027,3.312,5.437,6.91]){
    const w=.601-.022*y
    f.spire(0,y,0,w,.139,rim,w,8)
    f.spire(0,y+.043,0,w+.008,.049,accent,w+.008,8)
  }
  for(let j=0;j<4;j++){
    const o=f.rotate(j*PI*.5)
    o.rod([0,1,.575],[0,6.936,.415],.044,rim)
    o.jewel(0,2.355,.532,.109,.714,accent)
    o.jewel(0,4.397,.49,.086,.532,accent)
  }
  f.spire(0,7,0,.48,.836,body,1.058,8)
  f.spire(0,7.836,0,1.06,.22,rim,1.06,8)
  f.spire(0,8.056,0,1.065,iron?1.9:4.97,body,.02,8)
  for(let k of [-1,1]){
    f.rod([0,6.3,0],[-4.286,9.924,k*1.789],.224,body,.319,5)
    f.rod([0,6.21,0],[-4.286,9.773,k*1.789],.115,rim,.084,4)
  }
  pennant(f,0,6.404,.8,.539,1.62,iron?'#9d203a':pale?'#197780':'#7156c8',accent,x+z)
  if(x>0){
    // A raised pair of lancet arches over the main aisle.
    for(const side of [-1,1]){
      const p=i=>[8*side*(1-i*i/36),6.8+5.327*i/6,z]
      for(let i=0;i<6;i++){
        const A=p(i),D=p(i+1)
        b.quad(A,D,[D[0],D[1]+.393,z],[A[0],A[1]+.393,z],body,[0,0,1])
        b.quad(A,D,[D[0],D[1],z+.315],[A[0],A[1],z+.315],rim,up)
        b.quad(A,D,[D[0],D[1]-.054,z],[A[0],A[1]-.054,z],accent,[0,0,1])
      }
    }
    const center=frame(b,0,z)
    center.spire(0,8.429,0,.038,3.76,rim,.048,5)
    center.jewel(0,8.512,0,.437,1.592,accent)
    center.ring(0,8.496,.056,1.094,.095,brass,12)
  }
}
// The caldera's fractured basalt frames stepped streams of molten glass.
function caldera(b){
  const r=random(991),f=frame(b,0,0)
  for(const k of [-1,1]){
    b.box(k*21,-4,-15,17,3.73,78,[1.49,.182,.06])
    for(let j=0;j<33;j++){
      const z=-48+2*j,s=1.73+r()*1.275,h=12+r()*8
      splinter(b,26.44*k,-.6,z,h,s*1.75,r,'#403049')
      splinter(b,(21.73+r())*k,-1,z,1.3+r()*3,s*.67,r,'#752540')
      if(j%3===0){
        const p=(u,v,d=0)=>[k*(20.12+.19*cos(v*5.64+z)-d),v,z+u]
        for(let t=0;t<10;t++){
          const a=t*1.73,d=a+1.73
          b.quad(p(0,a),p(.57,a),p(.57,d),p(0,d),hot)
          b.quad(p(.178,a,.024),p(.249,a,.024),p(.249,d,.024),p(.178,d,.024),gold)
        }
      }
    }
    for(let j=-15;j<=15;j+=2)splinter(b,j,-1,k*42-20,11+r()*10,3+r()*2,r,'#4c334d')
  }
  for(let i=0;i<360;i++){
    const X=(r()>.5?1:-1)*(10+r()*4.85),Y=.1+r()**2*13,Z=r()*58-44,w=.021+r()*.04
    b.tri([X-w,Y,Z],[X,Y+.143,Z+w],[X+w,Y,Z],i%4?hot:gold,up)
  }
  for(const [w,h,c] of [[7.14,.4,bronze],[6.43,.23,hot],[5.96,.52,'#8f464b'],[5.34,.095,gold]])
    f.ring(0,5.18,-44,w,h,c,40)
  for(let j=0;j<20;j++){
    const a=j*T/20
    const p=(w,d)=>[w*cos(a+d),5.18+w*sin(a+d),-43.9]
    f.tri(p(6.46,-.079),p(7.4+r()*1.831,0),p(6.46,.079),j%3?bronze:hot)
    if(j%2===0)f.tri(p(5.35,-.081),p(4.31,0),p(5.35,.081),gold)
  }
  // Veins spread from the pours into the cooled basalt, beyond the aisle.
  for(const side of [-1,1])for(let z=-41;z<13;z+=6){
    let x=13.52,v=z
    for(let i=0;i<9;i++){
      const u=x-.6-r()*.51,q=v+(r()-.5)*2.72,w=.13*(1-i/9)
      for(const [width,y,c] of [[w*3,.011,'#7c3038'],[w,.013,hot],[w*.28,.015,gold]]){
        b.quad([x*side,y,v-width],[x*side,y,v+width],[u*side,y,q+width*.89],[u*side,y,q-width*.89],c,up)
        if(i===2||i===5)b.tri([x*side,y,v-width],[x*side,y,v+width],[u*side,y,v+side*1.61],c,up)
      }
      x=u;v=q
    }
  }
}
// Star atlas across the vault, with one ringed moon to the north.
function astral(b){
  const r=random(1951),f=frame(b,0,0)
  for(let j=0;j<144;j++){
    const a=T*j/144
    const p=(d,h)=>[33*sin(d),h,-20+54*cos(d)]
    const w=T/144
    b.quad(p(a,-6),p(a+w,-6),p(a+w,0),p(a,0),j%3?'#282448':'#645690',up)
    b.quad(p(a,.94),p(a+w,.94),p(a+w,1.01),p(a,1.01),violet,up)
    if(j%7===0&&abs(j-72)>13){
      const [X,,Z]=p(a,0),H=5+r()*17,W=1+r()*3
      f.spire(X,-8,Z,.16,H,'#302659',W,7)
      f.spire(X,H-8,Z,W,.48,'#8679cf',W,7)
      f.spire(X,H-7.52,Z,W,.12,violet,0,7)
      f.spire(X,H-7.4,Z,.385,2.5,brass,.201,6)
      f.jewel(X,H-3.52,Z,.538,3,cyan,6)
    }
  }
  for(let i=0;i<1680;i++){
    const a=r()*T,d=25+r()*18,Y=r()**1.4*36-3
    const X=d*cos(a),Z=-15+(d+20)*sin(a),w=.022+r()**5*.18
    b.tri([X-w,Y-w,Z],[X+w,Y-w,Z],[X,Y+w*1.7,Z+w],i%3?cyan:i%2?gold:violet,up)
    if(i%24===0){
      b.tri([X-w*5,Y,Z],[X,Y+w,Z],[X+w*5,Y,Z],gold,up)
      b.tri([X,Y-w*5,Z],[X+w,Y,Z],[X,Y+w*5,Z],gold,up)
    }
  }
  // A faceted moon with alternating latitude bands. A tilted orbit passes
  // through the moon's plane, hiding the far half behind its silhouette.
  const point=(i,j)=>[2+7*cos(j*PI/14)*sin(i*T/32),8+7*sin(j*PI/14),-55+7*cos(j*PI/14)*cos(i*T/32)]
  const bands=[[1.12,.477,1.93],[1.21,.59,1.78],[1.34,.813,1.924],[.573,.58,1.465]]
  for(let j=-7;j<7;j++)for(let i=0;i<32;i++){
    const sunlight=.84+.43*cos((j-4)*PI/16)*cos((i-6)*T/32)
    const hue=bands[(7+j)%4].map(c=>c*sunlight)
    b.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),hue,up)
  }
  const ring=(v,w)=>[2+w*cos(v),8+w*(.244*sin(v)+.446*cos(v)),-55+w*sin(v)]
  for(let i=0;i<64;i++){
    const a=i*T/64,d=(i+1)*T/64
    for(const [w,q,c] of [[8.55,1.17,cyan],[10.7,.23,gold],[11.5,.14,violet]])b.quad(ring(a,w),ring(a,w+q),ring(d,w+q),ring(d,w),c,up)
  }
  for(let j=0;j<3;j++)f.ring(0,6.21,-46,8.15+j*.34,.062,j?violet:gold,40)
  // Charts of the moon's phases on both side aisles.
  for(const side of [-1,1])for(let j=0;j<4;j++){
    const x=side*7.48,z=7-j*12.62
    for(let k=0;k<3;k++){
      const R=1.19+k*.752
      strip(b,x,.015,z,R,k===1?.047:.025,k===1?brass:'#758ed5',32)
      for(let n=0;n<=k;n++){
        const a=T*(r()*.52+n/(k+1))
        b.disc(x+R*cos(a),.018,z+R*sin(a),.117+r()*.11,[violet,gold,cyan][k],10)
      }
    }
    b.disc(x,.017,z,.526,'#6f82c4',16)
    b.disc(x+side*.149,.02,z,.413,navy,16)
  }
  for(const k of [-1,1])for(let i=-7;i<=3;i++){
    const X=k*13.45,Z=i*5.3
    f.jewel(X,-.74,Z,1.26,4.47,'#6357aa')
    f.jewel(X,1.64,Z,.52,2.3,violet)
    strip(b,X,1.35,Z,1.1,.07,cyan,12)
  }
}

function cathedral(b) {
  const f=frame(b,0,0),r=random(444)
  const glass=[cyan,gold,violet,[1.57,.615,1.114],[.558,1.452,1.369],[.64,.789,1.84]]
  for(const sign of [-1,1]){
    b.box(sign*17,-3,-15,2,32,66,'#1a354c')
    b.box(0,-2,sign*32-15,34,32,2,'#1c344b')
    for(let i=0;i<12;i++){
      const Z=-43+i*5,X=20.7*sign
      const g=frame(b,X,Z,-sign*PI/2)
      g.spire(-2.5,-.2,0,.66,21,stone,.413,6)
      const peak=12.69+r()*4
      for(let j=0;j<3;j++){
        const u=(j-1)*1.31,H=peak-abs(j-1)*1.78
        g.quad([u-.602,.7,0],[u+.602,.7,0],[u+.602,H-2,0],[u-.602,H-2,0],glass[(i*2+j)%6],[0,0,1])
        g.tri([u-.602,H-2,0],[u+.602,H-2,0],[u,H,0],gold,[0,0,1])
        for(let k=0;k<5;k++)g.ring(u,2+k*2.23,.038,.651,.159,bronze,4)
      }
      for(let k=0;k<12;k++)g.spire(r()*4-2,19-r()*3.4,.57,.017,7.26,'#406383',r()*.84+.22,5)
      g.box(0,0,.59,4.8,.74,1.56,stone)
    }
  }
  b.box(0,20,-15,39,1,69,'#233453')
  // Vaulted rose window assembled in sectors. Four opposing petals echo
  // the guardians. This is a fixed world landmark behind the Prime pedestal.
  for(const [w,h,c] of [[11.5,.38,stone],[10.8,.18,gold],[10.3,.47,brass],[9.76,.09,cyan],[5.72,.34,brass],[4.9,.17,gold],[2.2,.42,bronze],[1.4,.111,gold]])
    f.ring(0,8.92,-44,w,h,c,64)
  const p=(d,w)=>[w*cos(d),8.92+w*sin(d),-44.11]
  for(let j=0;j<24;j++){
    const a=T*j/24
    const shade=glass[(j%6===0?1:j+1)%6]
    f.tri(p(a,9.84),p(a-.123,7.19),p(a+.123,7.19),shade)
    f.tri(p(a,5.33),p(a-.123,7.19),p(a+.123,7.19),j%3===1?cyan:gold)
    f.tri(p(a,2.16),p(a-.121,4.53),p(a+.121,4.53),shade)
  }
  for(let j=0;j<12;j++){
    const a=T*j/12,X=cos(a)*5.8,Z=-29+sin(a)*5.8
    f.jewel(X,5.63+cos(2*a),Z,.381,1.574,glass[j%6])
    f.spire(X,5.81+cos(2*a),Z,.017,14.61,brass,.024)
  }
  for(const w of [4.37,4.68,5.72,6.1])strip(b,0,7.91-.7*(w-5),-29,w,.08,w<5?gold:cyan)
  for(const k of [-1,1])for(let j=0;j<33;j++){
    const x=k*(13.04+r()*1.56),z=r()*55-42,w=r()*.635
    splinter(b,x,-.06,z,.86+r()*3,w+.156,r,'#277b94')
  }
}

function arena(b){
  const r=random(78),f=frame(b,0,0)
  const marks=[cyan,[1.6,.42,.67]]
  const R=ZONES.arena.bounds[2]
  // Derive the visible boundary from the exact sanctuary rule.
  let line=0
  while(line<R&&!arenaSafe(0,line))line+=.0625
  b.box(0,-1.3,0,R*2+8,1.246,R*2+8,navy)
  for(let i=0;i<64;i++){
    const a=T*i/64,d=a+T/64
    const p=(v,w,h)=>radial(0,h,0,v,w)
    const wall=v=>(R+.75)/max(abs(sin(v)),abs(cos(v)))
    b.quad(p(a,line,0),p(a,wall(a),0),p(d,wall(d),0),p(d,line,0),i%2?'#3e878c':'#438494',up)
    b.quad(p(a,wall(a),0),p(a,wall(a),1.11),p(d,wall(d),1.11),p(d,wall(d),0),i%2?cream:'#d5c4b0')
    b.quad(p(a,wall(a),1.11),p(a,wall(a)+.36,1.11),p(d,wall(d)+.36,1.11),p(d,wall(d),1.11),brass,up)
    for(let j=0;j<6;j++){
      const w=18+j*1.17,h=.96+j*.516
      b.quad(p(a,w,h),p(a,w,h+.519),p(d,w,h+.519),p(d,w,h),j%2?stone:'#bb9e94')
      b.quad(p(a,w,h+.519),p(a,w+1.17,h+.519),p(d,w+1.17,h+.519),p(d,w,h+.519),j%2?stone:'#c9a49f',up)
    }
  }
  seal(b,0,0,0,line,'#f7cd72','#545379',16)
  strip(b,0,.042,0,line-.074,.148,cyan,64)
  for(let i=0;i<28;i++){
    const u=i*T/28,x=20*cos(u),z=20*sin(u),side=i<14?0:1
    const g=frame(b,x,z,-u-PI*.5)
    g.spire(0,1.9,0,.78,7.2,cream,.573,8)
    g.spire(0,8.9,0,.797,.37,brass,.853,8)
    g.spire(0,9.27,0,.99,1.49,side?'#b33169':'#226091',.026,8)
    g.jewel(0,10.98,0,.15,.61,marks[side])
    pennant(g,0,8.713,.72,1.04,2.87,side?'#be3658':'#3059ae',marks[side],u)
    f.rod([x,8.83,z],[20*cos(u+T/28),8.83,20*sin(u+T/28)],.246,brass)
    splinter(b,x*1.71,-2,z*1.71,10+r()*11,7.81,r,'#596a96')
  }
}

export function extraLandscape(zone,add){
  if(zone==='arena'){add(arena,0,0,34,'chunk');return}
  if(zone==='coast'){coast(add);return}
  const accent=zone==='caldera'?hot:zone==='astral'?violet:cyan
  const stone=zone==='caldera'?'#76434f':zone==='astral'?'#615899':'#64939e'
  const room={caldera,astral,heart:cathedral}[zone]
  if(!room)throw Error('Unknown chamber')
  add(room,0,-15,54,'chunk')
  add(b=>gallery(b,zone,accent,stone),0,-20,48,'chunk')
  for(const [x,z] of minePosts)add(b=>pillars(b,x,z,zone,accent),x,z,z< -32?7.79:7.47,'chunk')
}

// Tideglass Reach. Open water and low white sea-stacks on the west,
// an undulating forest plateau and drowned observatory to the north.
function palm(b,x,z,h,seed){
  const f=frame(b,x,z,seed*T,coastHeight(x,z)),r=random(floor(seed*10752))
  const p=t=>[h*.11*t*t,h*t,0]
  for(let j=0;j<5;j++)f.rod(p(j/5),p((j+1)/5),(.045-.005*j)*h,j%2?'#935539':'#9d633e',(.041-.005*j)*h,5)
  const g=f.at(h*.11,0)
  for(let i=0;i<11;i++){
    const a=i*2.414,shade=pick(r,['#185e5c','#278270','#35a46f','#74b85e','#a5c957'])
    const d=h*(.353+r()*.164),k=i%3?.119:.389
    const frond=(t,w)=>[d*(t*sin(a)+w*cos(a)),h+d*(sin(t*PI)*.41-t*k-abs(w)*.41),d*(t*cos(a)-w*sin(a))]
    for(let j=0;j<3;j++){
      const l=j/3,v=(j+1)/3
      for(const s of [-1,1])g.tri(frond(l,0),frond(l+.149,s*(.144-j*.024)),frond(v,0),shade,[s*.316,.868,.375])
    }
  }
  for(const k of [-1,1])g.jewel(k*.169,h-.24,0,.178,.418,'#cc8549',5)
}
function pines(b,x,z,h,seed){
  const f=frame(b,x,z,seed*T,coastHeight(x,z)),scarlet=seed>.88
  f.spire(0,-.15,0,.048*h,h*.912,bronze,.025*h)
  for(let j=0;j<4;j++){
    const a=.235+j*.157
    const color=scarlet?['#ae457c','#bf4782','#d05289','#f37795'][j]:['#284c6c','#286578','#368187','#48a189'][j]
    f.spire(0,a*h,0,h*(.279-.037*j),h*.37,color,0,8)
    f.spire(0,a*h,0,h*(.275-.037*j),-.028*h,color,0,8)
  }
}
function surf(b,x,z,r){
  const pt=(i,j)=>[x+i,coastHeight(x+i,z+j),z+j]
  const colors=['#56ab80','#75bd76','#89c478','#69b787']
  function face(A,B,C){
    const X=(A[0]+B[0]+C[0])/3,Z=(A[2]+B[2]+C[2])/3,h=coastHeight(X,Z)
    const road=coastRoad(X,Z)<1.13+r()*.219
    const c=X< -8?'#f5deb0':road?'#e7c792':Z< -44?'#729da4':h>3.7?'#3c977a':pick(r,colors)
    b.tri(A,B,C,tint(c,.915+r()*.133))
  }
  for(let j=0;j<12;j+=1.5)for(let i=0;i<12;i+=1.5){
    const A=pt(i,j),B=pt(i,j+1.5),C=pt(i+1.5,j),D=pt(i+1.5,j+1.5)
    face(A,B,C);face(B,D,C)
  }
  for(const [u,v,h,seed] of coastTrees)if(u>=x&&u<x+12&&v>=z&&v<z+12){
    if(v< -22||u>46)pines(b,u,v,h,seed)
    else palm(b,u,v,h,seed)
  }
}
function reeds(b,x,z,r){
  for(let j=0;j<94;j++){
    const X=x+12*r(),Z=z+12*r(),Y=coastHeight(X,Z)
    if(coastRoad(X,Z)<1.52||X< -8.32||hypot(X,Z-7)<4||hypot(X,Z+63)<6.52)continue
    const h=.112+r()*.455
    for(let side of [-1,1]){
      b.tri([X-.069,Y-.046,Z],[X+side*h*.682,Y+h,Z+.178],[X+.069,Y-.046,Z],side>0?'#89bc3b':'#449861',up)
      if(j%5===0)b.tri([X-.07,Y+h*.78,Z],[X+side*h*.37,Y+h*1.22,Z+.139],[X+.079,Y+h*.76,Z+.034],j%3?'#ef7daf':cream,up)
    }
  }
}
function dhow(b,x,z,a,s){
  const f=frame(b,x,z,a)
  const rim=(k,t,y)=>[s*t*2.67,s*(.202+t*t*.418+y),s*k*(1-t*t)*.883]
  for(const k of [-1,1]){
    for(let j=0;j<8;j++){
      const l=j*.25-1,d=l+.25
      f.quad(rim(k,l,0),rim(k,l,-1),rim(k,d,-1),rim(k,d,0),j%2?'#7a4451':'#61384d')
      f.quad(rim(k,l,.09),rim(k,l,0),rim(k,d,0),rim(k,d,.09),gold)
      f.quad(rim(k,l,.05),rim(0,l,.05),rim(0,d,.05),rim(k,d,.05),bronze,up)
    }
    const p=(t,d)=>[s*k*2.17*(1-t),s*(1.061+3.947*d*t),s*sin(t*PI)*.345]
    for(let i=0;i<5;i++){
      const t=i/5,v=t+.2
      f.quad(p(t,0),p(t,1),p(v,1),p(v,0),k>0?i===2?'#e95b4a':cream:'#ed5863',[0,0,1])
    }
  }
  f.spire(0,0,0,s*.077,s*5.325,brass,s*.062,4)
  f.tri([0,s*5.271,0],[s*1.184,s*4.899,s*.119],[0,s*4.658,0],cyan,[0,0,1])
}
function straits(b){
  const r=random(26162)
  for(let j=0;j<114;j++){
    const a=j*T/114,X=35+92*cos(a),Z=-14+132*sin(a)
    if(X< -8)continue
    splinter(b,X,-3,Z,14+r()*11,4+r()*6,r,pick(r,['#447283','#587696','#595f89']))
  }
  for(let i=0;i<36;i++){
    const X=-47+r()*16,Z=-86+i*4.1,w=1.48+r()*3.941,h=2+r()**2*19
    splinter(b,X,-2,Z,h,w,r,'#6c91ab')
    if(i%3===0){
      const f=frame(b,X,Z)
      f.spire(0,0,0,.676,h+3,cream,.54,6)
      f.spire(0,h+3,0,.69,2.77,'#367aa5',.018,6)
      f.jewel(0,h+5.91,0,.186,.664,gold,4)
    }
  }
  for(let k of [-1,1])for(let i=0;i<24;i++){
    const X=-9+i*4.1,Z=k===1?74+r()*2:-99-r()*3
    splinter(b,X,0,Z,coastHeight(X,Z)+2.72+r()*4.24,3.4,r,'#618597')
  }
  for(let i=0;i<49;i++)splinter(b,88+r()*2,0,-96+i*3.57,coastHeight(88,-96+i*3.57)+2.51+r()*6,3.82,r,'#517d8e')
}
function harbor(b){
  const f=frame(b,0,0)
  // Paired streamers catch the prevailing wind at the entrance to the port.
  for(const k of [-1,1]){
    const p=t=>[k*(5.31+sin(t*PI)),6.27-1.52*sin(t*PI),2.18+t*9.67]
    for(let j=0;j<16;j++){
      const a=p(j/16),d=p((j+1)/16),m=p((j+.5)/16)
      f.rod(a,d,.022,brass)
      f.tri(a,[m[0]+.073,m[1]-.549,m[2]],d,[cyan,gold,'#be4083','#326cc0'][j%4],[k,.16,0])
    }
    for(let j=0;j<6;j++){
      const x=-10.61-j*.89,z=k*1.126+7
      f.spire(x,-.38,z,.111,1.43,bronze,.09,5)
      f.spire(x,1.03,z,.126,.218,gold,0,6)
      if(j!==5)f.rod([x,.974,z],[x-.89,.974,z],.052,brass)
    }
  }
  for(let j=0;j<20;j++)f.box(-10.61-j*.23,.234,7,.227,.084,2.25,['#a37558','#bf8765','#c99675'][j%3])
  seal(b,0,7,.529,3.441,cyan,'#617191',8)
}
function coast(add){
  add(straits,0,0,0,'far')
  for(let z=-96;z<72;z+=12)for(let x=-12;x<84;x+=12){
    const seed=1+(z+84)*131+(x+12)
    add(b=>surf(b,x,z,random(seed*631)),x+6,z+6,11.65,'chunk')
    add(b=>reeds(b,x,z,random(seed*781)),x+6,z+6,8.62,'grass')
  }
  for(const [i,[x,z,r]] of mirrorHouses.entries())
    add(b=>pavilion(b,x,coastHeight(x,z),z,Math.atan2(-x,7-z),r,i,true),x,z,r)
  add(harbor,0,7,17,'chunk')
  for(const [x,z,s,a] of [[-19,7,1.23,.449],[-23,-32,1.65,.06],[-33,35,2.145,1.64],[-27,-4,1,-.413]])
    add(b=>dhow(b,x,z,a,s),x,z,s*4,'chunk')
  // The northern sea watch is framed by a distant fan of fluted peaks.
  add(b=>{
    const r=random(806)
    for(let i=-5;i<=5;i++){
      const X=i*3.64,Z=-102.73+sin(i*.53)*1.74,H=13.5+5*cos(i*1.39)
      splinter(b,X,-3,Z,H,3.611,r,'#767495')
      const f=frame(b,X,Z)
      f.spire(0,H-4.19,0,.825,8.7,cream,.611,7)
      f.spire(0,H+4.51,0,.91,3.46,'#287e88',.016,7)
      f.jewel(0,H+8.26,0,.227,.643,gold)
    }
  },0,-100,21,'chunk')
}
