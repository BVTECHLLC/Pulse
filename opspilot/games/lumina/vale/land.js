// Static, deterministic geometry. Ground, props and wind-reactive plants are
// independently batched so distant decorative layers can be culled first.
import {C, random} from './geometry.js'
import {terrain, heightAt, shore, road, region, groves, pillars, minePosts, bridgeLevel} from './atlas.js'
const {sin,cos,max,min,abs,hypot,PI,floor}=Math, T=2*PI
const tint=(c,k)=>C(c).map(v=>min(1,v*k))
const mix=(a,b,k)=>C(a).map((v,i)=>v*(1-k)+C(b)[i]*k)
const sat=t=>min(1,max(0,t))
const pick=(r,list)=>list[floor(r()*list.length)]
const flame=[1.63,1.15,.57], gleam=[.34,1.47,1.28]
const up=[0,1,0]
const palette={
  'Aurora Quay':['#4e9c88','#6ecc9b','#978c89','#e2c38e','#fbe4a4','#ff93cf','#97d6ff'],
  'Dawnwell':['#53925f','#a9c74f','#b78c5d','#e1c58d','#fff0ab','#ffa0b7','#dfb7ff'],
  'Emberwood':['#747634','#e89634','#a76537','#efbf7c','#ffc342','#ff7961','#ffe7a4'],
  'Starfall Rise':['#4f7a80','#80b790','#918d89','#d2bea1','#9cdaff','#e9c6ff','#8d8fff'],
  'Thornwake Thicket':['#416953','#91bd68','#b59464','#efc994','#f4979f','#fddd8c','#bd87ff'],
  'Sunthread Downs':['#86a540','#e6cf5b','#b98d50','#edcc88','#ffd84a','#ff8a46','#fff2c6']
}
const at=(x,y,z,a,r)=>[x+r*cos(a),y,z+r*sin(a)]
function post(b,x,y,z,r,h,R,c,n=6){
  if(r&&R)return b.cone(x,y,z,r,h,c,n,R)
  for(let i=0;i<n;i++){
    const a=i*T/n,d=(i+1)*T/n
    if(r)b.tri(at(x,y,z,a,r),[x,y+h,z],at(x,y,z,d,r),c)
    else b.tri([x,y,z],at(x,y+h,z,a,R),at(x,y+h,z,d,R),c)
  }
}
function ridge(b,x,y,z,r,w,col,n=32){
  for(let i=0;i<n;i++){
    const p=(a,t)=>[x+sin(a)*t,y,z+cos(a)*t]
    const a=T*i/n,d=T*(i+1)/n
    b.quad(p(a,r),p(a,r+w),p(d,r+w),p(d,r),col,up)
  }
}
// Convex low-polygon volumes. Offset the two latitude rings for a rounded
// silhouette and alternating facets instead of axis-aligned cones.
function crown(b,x,y,z,w,h,d,col,r,n=6,rock=false) {
  const phase=T*r(),lo=[],hi=[]
  for(let i=0;i<n;i++){
    const a=phase+i*T/n,q=a+PI/n,j=.82+r()*.22,k=rock?.52+r()*.31:.81+r()*.18
    lo.push([x+w*cos(a)*j,y-h*(rock?.82:.29+r()*.16),z+d*sin(a)*j])
    hi.push([x+w*cos(q)*k,y+h*(rock?.28+r()*.42:.27+r()*.22),z+d*sin(q)*k])
  }
  const cap=[x+w*(r()-.5)*.4,y+h,z+d*(r()-.5)*.4],base=[x,y-h,z]
  const top=tint(col,rock?1.06:1.12),bottom=tint(col,.74)
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    b.tri(lo[i],hi[i],lo[j],col)
    b.tri(lo[j],hi[i],hi[j],tint(col,.92+r()*.17))
    b.tri(hi[i],cap,hi[j],top)
    if(!rock)b.tri(lo[i],lo[j],base,bottom)
  }
}
function twig(b,A,B,w,col){
  if(abs(A[1]-B[1])<.017){
    // Keep the cross-section perpendicular to the span on horizontal rods.
    const x=B[2]-A[2],z=A[0]-B[0],l=hypot(x,z)||1
    const q=([X,Y,Z],a)=>[X+x/l*w*cos(a),Y+w*sin(a),Z+z/l*w*cos(a)]
    for(let j=0;j<3;j++){
      const a=j*T/3,d=(j+1)*T/3
      b.quad(q(A,a),q(B,a),q(B,d),q(A,d),col)
    }
    return
  }
  for(let j=0;j<3;j++){
    const a=j*T/3,d=(j+1)*T/3
    b.quad(at(...A,a,w),at(...B,a,w*.5),at(...B,d,w*.5),at(...A,d,w),col)
  }
}
function hazel(b,x,z,h,kind,r) {
  const y=terrain(x,z)-.105
  post(b,x,y,z,.046*h,h*.73,.023*h,'#70413b',5)
  if(kind===1){
    for(let j=0;j<5;j++){
      const n=14,base=y+h*(.162+j*.139),w=h*(.218-.028*j)
      const pt=i=>{
        const a=i*T/n+j
        return at(x,base+h*(i%2?.046:0),z,a,w*(i%2?.7:1))
      }
      const c=mix('#164756','#599a7e',j*.22)
      for(let i=0;i<n;i++)b.tri(pt(i),[x,base+h*.36,z],pt(i+1),tint(c,.95+r()*.1))
    }
    return
  }
  const colors=kind===2?['#ae3c27','#dc5024','#f27e24','#ed9a27','#ffbe38']:
    kind===0?['#bc5370','#eb6581','#ff8c95','#ffabb3','#ffd0bc']:
    ['#2d664e','#43804d','#789d40','#a5bb45','#c4cf5a']
  for(let j=0;j<5;j++){
    const a=j*2.41+r()*.62,X=x+h*.206*cos(a),Z=z+h*.206*sin(a),Y=y+h*(.612+j*.032)
    twig(b,[x,y+h*.354,z],[X,Y,Z],.027*h,'#814840')
    crown(b,X,Y,Z,h*.216,h*(.165+r()*.08),h*.218,colors[j%4],r,5)
  }
  crown(b,x,y+.87*h,z,h*.255,h*.204,h*.272,colors[3],r,7)
  // Bright blossom sprays suspended just outside the canopy.
  for(let i=0;i<18;i++){
    const a=i*2.4,k=h*(.22+r()*.161),X=x+cos(a)*k,Z=z+sin(a)*k,Y=y+h*(.55+r()*.396)
    const s=.05+r()*.094
    b.tri([X-s,Y,Z],[X,Y+s*1.51,Z-s],[X+s,Y+.02,Z],colors[4],up)
  }
}
function fields(b,x,z,r){
  const central=x<12&&z>=-12&&z<24
  const n=12,size=1
  const points=[]
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const X=x+i*size,Z=z+j*size
    points.push([X,terrain(X,Z),Z])
  }
  function face(a,d,c){
    const X=(a[0]+d[0]+c[0])/3,Y=(a[1]+d[1]+c[1])/3,Z=(a[2]+d[2]+c[2])/3
    const place=region(X,Z),col=palette[place]||palette.Dawnwell,k=road(X,Z)
    const sun=.49+sin(X*.37+Z*.45)*.19+cos(X*.181-Z*.284)*.17+cos(X*1.16+Z)*.063
    const flora=mix(col[0],col[1],sat(sun)),path=mix(col[2],col[3],.33+.34*r())
    let base=mix(path,flora,sat((k-1.065+r()*.26)*1.79))
    if(Y<.012&&X<-10.65)base='#aeaf71'
    if(Y<-.002)base='#507571'
    if(abs(Z+29)<6&&X<17)base=mix('#56516a','#a5afa8',r())
    b.tri(a,d,c,tint(base,.96+r()*.084))
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*(n+1)+i,a=points[k],c=points[k+1],d=points[k+n+1],e=points[k+n+2]
    const u=a[0]+size/2,v=a[2]+size/2
    if(central&&abs(road(u,v)-1.18)<.59){
      // Subdivide only the path shoulders, keeping adjoining tile edges intact.
      const m=[u,terrain(u,v),v]
      face(a,d,m);face(d,e,m);face(e,c,m);face(c,a,m)
    }else if((i+j)%2===0){face(a,d,c);face(c,d,e)}
    else{face(a,d,e);face(a,e,c)}
  }
  // Flat flagstones are scattered selectively along the natural dirt roads.
  for(let i=0;i<(central?116:42);i++){
    const X=x+12*r(),Z=z+12*r(),Y=terrain(X,Z)
    if(road(X,Z)>1.38||X< -10.6||hypot(X,Z+8)<3.61||abs(Z+29)<6||hypot(X,Z+63)<7.1)continue
    const W=.073+r()*.193,H=.06+r()*.146
    const p=(a,c)=>[X+a*W,terrain(X+a*W,Z+c*H)+.014,Z+c*H]
    b.quad(p(-.84,-1),p(-1,.72),p(.91,1),p(.84,-.86),pick(r,['#d7b981','#ae8556','#dfc592','#c39f6d']))
  }
  for(const [X,Z,h,kind] of groves){
    if(X>=x&&X<x+12&&Z>=z&&Z<z+12)hazel(b,X,Z,h,kind,r)
  }
  // Replace the map's sharp rectangle with a broken ring of crags.
  if(z===-84||z===48||x===60){
    for(let i=0;i<6;i++){
      const X=x===60?69+r()*3:x+2*i,Z=x===60?z+2*i:z<0?-81-r()*2:55+r()*2
      const H=1.8+r()*4.2
      crown(b,X,terrain(X,Z)+H*.36,Z,2.53,H,2.62,pick(r,['#506479','#716775','#7a8286']),r,6,true)
      if(i%2===0)hazel(b,X,Z,H+5.73,1,r)
    }
  }
}
function grass(b,x,z,r,island=false) {
  const inTown=x<12&&z>=-12&&z<24
  const n=island?632:inTown?632:154
  for(let i=0;i<n;i++){
    const X=x+(island?5.4:12)*r(),Z=z+(island?5.4:12)*r(),Y=terrain(X,Z)
    if(Y<-.066||(!island&&(road(X,Z)<1.23+(.27*r())||hypot(X,Z+8)<4.49||hypot(X,Z+63)<7.39||(X<17&&abs(Z+29)<6.33))))continue
    const name=region(X,Z),colors=palette[name]||palette.Dawnwell,south=name==='Sunthread Downs'
    const H=(island?.12:.092)+r()*(south?.394:.253)
    const col=mix(colors[0],colors[1],.24+r()*.76)
    const dark=tint(col,.92)
    for(let j=0;j<2;j++){
      const a=j*2+r(),w=H*.205,U=cos(a)*w,V=sin(a)*w
      b.tri([X-U,Y-.06,Z-V],[X+V*2.33,Y+H*(.76+r()*.47),Z-U*2.7],[X+U,Y-.06,Z+V],j?col:dark,[U,1,V])
    }
    // Poppy and starflower patches, with broad petals visible from above.
    if(r()<(island?.178:inTown?.118:.105)){
      const color=colors[4+floor(r()*3)],yt=Y+H*1.34,size=(island?.062:.074)+r()*.054
      b.tri([X-.019,Y-.05,Z],[X+.019,Y-.05,Z],[X,yt,Z],'#447c44',up)
      for(let j=0;j<5;j++){
        const a=j*T/5,U=cos(a)*size,V=sin(a)*size
        b.tri([X,yt,Z],[X+U-V*.65,yt+.04,Z+V+U*.65],[X+U+V*.65,yt+.064,Z+V-U*.65],color,up)
      }
      b.tri([X-.049,yt+.018,Z],[X,yt+.086,Z-.038],[X+.046,yt+.018,Z+.017],'#ffd576',up)
    }else if(south&&i%3===0){
      b.tri([X,Y+H*.72,Z],[X+.07,Y+H*1.46,Z],[X+.126,Y+H*.86,Z+.037],'#ffdb74',up)
    }
  }
}
function isle(b){
  const n=18,x=-18.7,z=9.8
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const p=(u,v)=>{const X=x+(i+u)*.3556,Z=z+(j+v)*.3556;return [X,terrain(X,Z),Z]}
    const a=p(0,0),d=p(0,1),c=p(1,0),e=p(1,1)
    if(max(a[1],d[1],c[1],e[1])<-.24)continue
    b.tri(a,d,c,'#799d42');b.tri(c,d,e,'#709445')
  }
}

// A continuous double ridge outside the traversable bounds.
function peaks(b){
  const r=random(37014),n=120
  for(let band=0;band<2;band++){
    const rows=[]
    for(let i=0;i<n;i++){
      const a=T*i/n, ridge=(band?17:12)*(1+.21*sin(11*a)+.17*cos(19*a)+.45*r())
      rows.push(Array.from({length:4},(_,j)=>{
        const d=band*18+j*3+r()*2
        return [27+(61+d)*cos(a),j?ridge*j/3+(j<3?r()*4:0):-5,-12+(77+d)*sin(a)]
      }))
    }
    for(let i=0;i<n;i++)for(let j=0;j<3;j++){
      const a=rows[i],c=rows[(i+1)%n]
      const col=band&&j===2&&a[3][1]>20?'#ffefdf':band?'#767990':'#44536d'
      b.tri(a[j],c[j],a[j+1],tint(col,.74+r()*.38))
      b.tri(c[j],c[j+1],a[j+1],tint(col,.73+r()*.39))
    }
  }
  // Fragments of the old raised sea-road stand against the western sky.
  for(let i=0;i<5;i++){
    const x=-34+i*5,z=-29
    b.box(x,-2,z,1,13,1.35,'#686177');b.box(x,10,z,5.25,1.2,1.25,'#827281')
    for(let k=0;k<9;k++){
      const p=(v,h)=>[x+2.5+cos(v*PI/9)*2.15,h?10.2:7.7+sin(v*PI/9)*2.15,z+.55]
      b.quad(p(k,0),p(k,1),p(k+1,1),p(k+1,0),'#80798a',[0,0,1])
    }
  }
  b.box(-9,-2,-29,1.04,13,1.35,'#686177')
  b.box(-10.23,10,-29,2.57,1.2,1.25,'#827281')
  for(let i=0;i<18;i++){
    const x=-39+r()*8,z=22-i*4
    crown(b,x,1.35,z,5.33,4+r()*3.62,4.05,'#516177',r,6,true)
    for(let j=0;j<2;j++){
      const X=x+r()*3,Z=z+r()*2,H=5+r()*7
      post(b,X,-1,Z,.261,H*.73+4,.19,'#4e4343',4)
      for(let k=0;k<3;k++)post(b,X,4+k*.217*H,Z,2.1-.402*k,H*.51,0,['#1f5255','#29685a','#447563'][k],5)
    }
  }
  for(let i=0;i<7;i++){
    const x=-29+r()*8,z=-26+r()*4
    crown(b,x,.1,z,3,1.2+r()*2.44,3.52,'#667987',r,6,true)
    post(b,x,1.15,z,1.65,3+r()*4,0,'#3d6964',6)
  }
  for(let i=0;i<13;i++){
    const x=-25+cos(i*2.29)*4.5,z=-29+sin(i*2.29)*3.9,H=i===0?11:2+r()*6,W=i===0?1.76:1.18
    post(b,x,0,z,W,H+11,W*.81,'#c2b5a7',8)
    post(b,x,H+11,z,W*1.08,H*.65,0,'#3f5972',8)
    post(b,x,H*1.65+11,z,.125,1.5,0,'#efcb78',5)
    for(let j=0;j<4;j++)b.quad([x-.134,H+10-j*1.25,z+W*.972],[x+.134,H+10-j*1.25,z+W*.972],[x+.134,H+10.57-j*1.25,z+W*.972],[x-.134,H+10.57-j*1.25,z+W*.972],flame,[0,0,1])
  }
  // Sunlit banks of cumulus beyond the copper spires.
  for(let i=0;i<5;i++){
    const x=24+86*cos(i*2.4),z=-12+91*sin(i*2.4),y=32+r()*16
    for(let j=-3;j<=3;j++)crown(b,x+j*3.7,y+r()*3,z+sin(j*2.1)*4,
      4+r()*3,2.7+.82*(4-abs(j)),5+r()*4,'#f4e9eb',r,5)
  }
}
function skyRuin(b,x,y,z,s){
  const r=random(12114)
  post(b,x,y-s*1.18,z,.06,s*1.28,s,'#5d596e',9)
  post(b,x,y+.1*s,z,s*1.03,.16*s,s*.98,'#83986a',9)
  post(b,x,y+.26*s,z,s*.98,.01,0,'#b1b458',9)
  for(let j=0;j<8;j++){
    const a=T*j/8,U=x+s*.727*cos(a),V=z+s*.727*sin(a),H=(.22+r()*.82)*s
    post(b,U,y+.22*s,V,.081*s,H,s*.066,'#dccaa8',6)
    post(b,U,y+.22*s+H,V,.097*s,.087*s,.097*s,'#d79b48',6)
    post(b,U,y-1.42*s,V,.019*s,(1.67-r()*.21)*s,s*.215,'#6c6073',5)
  }
  post(b,x,y+.259*s,z,.061*s,1.59*s,.003*s,gleam,5)
  ridge(b,x,y+.44*s,z,s*1.15,.052*s,flame,26)
  ridge(b,x,y+.68*s,z,s*1.31,.026*s,gleam,26)
  for(let i=0;i<6;i++){
    const X=x+s*(1.34+r()*.66)*cos(i),Z=z+s*(1.34+r()*.66)*sin(i)
    crown(b,X,y-s*r()*.8,Z,s*.14,s*.22,s*.127,'#908795',r,4,true)
  }
}
function bridge(b){
  for(const k of [-1,1]){
    const X=k*1.82
    for(let i=0;i<18;i++){
      const left=-35+i*2/3,right=left+2/3
      const p=(z,top)=>[X,top?bridgeLevel(z):bridgeLevel(z)-.46-(z+29)**2*.111,z]
      b.quad(p(left,0),p(right,0),p(right,1),p(left,1),i%2?'#918985':'#b89581',[k,0,0])
    }
    for(let i=0;i<=6;i++){
      const z=-35+i*2,y=bridgeLevel(z)
      post(b,X,y-.31,z,.128,1.21,.097,'#693943',5)
      post(b,X,y+.831,z,.155,.103,.155,'#d6aa60',5)
      if(i%2===0){
        post(b,X,y+.934,z,.153,.28,.119,flame,6)
        post(b,X,y+1.214,z,.224,.218,0,'#6e6947',6)
      }
      if(i<6){
        for(const h of [.62,.31])twig(b,[X,y+h,z],[X,bridgeLevel(z+2)+h,z+2],.094,'#9f6241')
      }
    }
  }
  for(let i=0;i<36;i++){
    const a=-35+i/3,d=a+.328
    const p=(x,z,h=0)=>[x,bridgeLevel(z)+h,z]
    b.quad(p(-1.9,a),p(-1.9,d),p(1.9,d),p(1.9,a),['#b07047','#b6754e','#bf885b'][i%3],up)
    b.quad(p(-1.9,d,-.09),p(1.9,d,-.09),p(1.9,d),p(-1.9,d),'#73423c')
  }
  const r=random(77482)
  for(const k of [-1,1])for(let i=0;i<4;i++){
    const X=k*(3+i*2.15),Z=-29+r()*2
    crown(b,X,-.332,Z,.344+r()*.62,.258+r()*.446,.721,'#656473',r,5,true)
  }
}
function zodiac(b,x,z,y,R){
  const mark=R>5
  post(b,x,y+.007,z,R,.003,0,mark?'#565770':'#76867c',40)
  for(let i=0;i<40;i++){
    const p=(u,k)=>[x+sin((u+i)*T/40)*k,y+.018,z+cos((u+i)*T/40)*k]
    for(let j=0;j<3;j++)b.quad(p(.019,R*(j+.21)/3.2),p(.981,R*(j+.21)/3.2),p(.981,R*(j+1.169)/3.2),p(.019,R*(j+1.169)/3.2),mark?['#8494a4','#657582','#6e817e'][(i+j)%3]:['#819b90','#93a394','#95a99c'][(i+j)%3],up)
    b.tri(p(.2,R*1.057),p(.8,R*1.057),p(.5,R*(i%2?1.207:1.117)),'#f5d78c',up)
    if(mark&&i%5===0)b.tri(p(.15,R*.84),p(.85,R*.84),p(.5,R*.36),gleam,up)
  }
  ridge(b,x,y+.023,z,R,.07,gleam,40)
  ridge(b,x,y+.023,z,R*.36,.05,'#d9d7a4',40)
}
function pillar(b,i,x,z){
  const y=heightAt(0,-63)
    const h=3.42+cos(i*1.09)*.89+(i%3===0?2.7:0)
    post(b,x,y,z,.914,.297,.89,'#73728a',8)
    post(b,x,y+.297,z,.79,.32,.59,'#b09982',8)
    post(b,x,y+.617,z,.597,h,.455,'#e6dab9',8)
    post(b,x,y+h+.617,z,.54,.287,.761,'#c1b099',8)
    post(b,x,y+h+.904,z,.731,.117,.731,'#dca758',8)
    post(b,x,y+h+1.02,z,.682,.015,0,'#988583',8)
    if(i%3===0||i%5===0){
      post(b,x,y+h+1.137,z,0,.494,.224,gleam,5)
      post(b,x,y+h+1.631,z,.224,.823,0,gleam,5)
    }
    for(let j=0;j<6;j++){
      const a=j*T/6
      twig(b,at(x,y+.581,z,a,.565),at(x,y+h+.623,z,a,.468),.043,'#b6a078')
    }
}
function observatory(b){
  const y=heightAt(0,-63)
  zodiac(b,0,-63,y,6.65)
  // The broken armillary, lifted above head height with clear exit paths.
  for(let i=0;i<4;i++){
    const a=i*.87,tilt=.59+i*.31,R=3.23+i*.468
    const p=(v,w)=>[sin(v)*w*cos(a)-cos(v)*w*sin(a)*cos(tilt),
      y+8.92+cos(v)*w*sin(tilt),-73+cos(v)*w*cos(a)*cos(tilt)+sin(v)*w*sin(a)]
    for(let j=0;j<48;j++){
      const l=T*j/48,d=T*(j+1)/48
      b.quad(p(l,R),p(l,R+.13),p(d,R+.13),p(d,R),i===1?gleam:i===2?flame:'#ddaf69')
      if(j%12===0)b.sphere(...p(l,R),.214,i%2?flame:gleam,3,5)
    }
  }
  post(b,0,y+6.8,-73,0,2.28,1.13,gleam,7)
  post(b,0,y+9.08,-73,1.13,2.28,0,flame,7)
  for(let i=0;i<4;i++)ridge(b,0,y+.213+i*.33,-73,2-i*.13,.089,flame)
}
function lilies(b){
  const r=random(19107)
  for(let i=0;i<68;i++){
    const z=r()*22-10,x=shore(z)-.61-r()*1.45
    if(abs(z-2)<1.3)continue
    b.disc(x,-.145,z,.05+r()*.21,pick(r,['#6caa71','#588557','#8cba68']),6)
    if(r()<.16)post(b,x,-.135,z,.078,.147,0,'#f5acd6',6)
  }
}
export function landscape(add){
  add(peaks,0,0,0,'far')
  for(const [x,y,z,s] of [[-27,18,-51,4.6],[17,16,-42,3.3],[55,19,-24,5.3],[34,14,37,3.2],[-37,15,12,4.35]]){
    add(b=>skyRuin(b,x,y,z,s),x,z,s*2.24,'chunk')
  }
  for(let z=-84;z<60;z+=12)for(let x=-12;x<72;x+=12){
    const seed=1+(z+84)*131+(x+12)
    add(b=>fields(b,x,z,random(seed*31)),x+6,z+6,11.65,'chunk')
    add(b=>grass(b,x,z,random(seed*61)),x+6,z+6,8.62,'grass')
  }
  add(isle,-15.35,13,3.27,'chunk')
  add(b=>grass(b,-18,10.32,random(837),true),-15.35,13,3.42,'grass')
  add(lilies,-12.4,1,0,'pads')
  add(b=>zodiac(b,0,-8,0,3.19),0,-8,4.48,'chunk')
  add(bridge,0,-29,10.4,'chunk')
  add(observatory,0,-63,17,'chunk')
  for(const [i,[x,z]] of pillars.entries())add(b=>pillar(b,i,x,z),x,z,.83)
}

// Gilded Deep. This space uses its own coordinate frame and can load lazily.
// Solid amber quartz marks the two harvestable seams. The wall geodes are cool.
function geode(b,x,y,z,h,r,ore=false) {
  const shades=ore?['#d88c26','#fac249',[1.5,.77,.151],flame,'#f5a530']:
    r()>.48?['#153c61','#27688c','#76dfff',[.215,1.081,1.497],'#367e91']:
    ['#4f2e89','#894997','#c77efa',[1.089,.493,1.69],'#7e539e']
  const count=ore?11:7
  for(let k=0;k<count;k++){
    const yaw=T*k/count,L=(k===0?1:.281+r()*.611)*h,w=(.083+r()*.044)*h
    const lean=k===0?.024:.15+r()*.51
    const A=[x+sin(yaw)*lean*h*.462,y,z+cos(yaw)*lean*h*.462]
    const B=[A[0]+L*lean*sin(yaw),y+L*.76,A[2]+L*lean*cos(yaw)]
    const C=[B[0]+L*lean*sin(yaw)*.241,y+L,B[2]+L*lean*cos(yaw)*.241]
    for(let j=0;j<5;j++){
      const a=j*T/5+lean,d=a+T/5
      const p=at(...A,a,w),q=at(...A,d,w),s=at(...B,a,w*.81),t=at(...B,d,w*.81)
      b.quad(p,s,t,q,shades[(j+k)%5])
      b.tri(s,C,t,shades[2+j%2])
    }
  }
}
function vault(b){
  const r=random(48815)
  b.box(0,-1.4,-15,45,1.38,81,'#34274b')
  b.box(0,17,-15,45,3,81,'#111630')
  for(const k of [-1,1]){
    b.box(k*20.8,-1,-15,2.35,21,81,'#171635')
    b.box(0,-1,-15+k*37,45,21,2.34,'#171635')
  }
  for(let j=0;j<62;j++){
    const z=j-46
    for(let i=-15;i<15;i++){
      const x=i
      const shade=.85+sin(.47*z+x*.5)*.053+cos(x*1.07-z*.29)*.064
      const c=tint(abs(x)<3?'#756877':'#544964',shade)
      const p=(u,v)=>[x+u,0,z+v]
      b.tri(p(0,0),p(0,1),p(1,0),c,up)
      b.tri(p(1,0),p(0,1),p(1,1),tint(c,.96+r()*.09),up)
    }
  }
  for(let i=0;i<208;i++){
    const x=r()*32-16,z=r()*62-46,y=13+r()*3.62
    crown(b,x,y,z,2+r()*2.14,3.73+r()*2.96,3.1,pick(r,['#554466','#31304a','#342941']),r,5)
    post(b,x,y-3.72-r()*2,z,.018,5.14,.62+r(),'#433953',5)
  }
  for(let k of [-1,1])for(let i=0;i<32;i++){
    const X=k*(15.77+r()*.83),Z=i*2-46
    crown(b,X,2,Z,2.54+r()*1.27,4.8+r()*5.46,2.73,pick(r,['#543e63','#433659','#353c5a']),r,6,true)
    crown(b,X,9.35,Z,3.17,5.07,3.05,'#42395b',r,5)
    if(i%3===0)geode(b,k*12.64,1.21+r()*4,Z,1.25+r()*2.73,r)
  }
  for(let k of [-1,1])for(let i=0;i<15;i++){
    const X=i*2-14,Z=-15+k*(k>0?34.3:30.94)
    crown(b,X,2.66,Z,2.43,6.45+r()*4.26,3.26,'#514669',r,6,true)
    crown(b,X,10.5,Z,2.12,5.53,3.26,'#352c52',r,5)
    if(i%2)geode(b,X,3+r()*3,Z-3*k,2.01+r()*2.86,r)
  }
  // Broken amethyst seams and light-bearing mushrooms along the edges.
  for(let i=0;i<295;i++){
    const x=(r()>.5?1:-1)*(9.53+r()*3.46),z=r()*54-42
    const size=.04+r()*.227
    if(i%3){
      post(b,x,0,z,size*.136,size*1.446,size*.109,'#c4c8e9',4)
      post(b,x,size*1.446,z,size*.617,size*.564,0,i%5?gleam:[1.21,.438,1.01],6)
    }else crown(b,x,.015,z,size*2.14,size*1.73,size*2.8,'#584e70',r,5,true)
  }
}
function timber(b,x,z) {
  b.box(x,-.13,z,1.29,.44,1.29,'#4d4561')
  b.box(x,.305,z,.927,.33,.927,'#9a8392')
  b.box(x,.635,z,.694,10.78,.692,'#84514d')
  for(const y of [.68,1.174,3.06,6.54,8.761]){
    b.box(x,y,z,.776,.196,.774,'#c39358')
    b.box(x,y+.074,z,.789,.066,.789,'#533f52')
  }
  for(const k of [-1,1]){
    twig(b,[x,5.83,z],[x-k*3.078,9.1,z],.287,'#a9745e')
    const X=x-Math.sign(x)*.56,Z=z+k*.47
    b.box(X,3.19,Z,.18,.122,.93,'#99826a')
    post(b,X,2.51,Z,.177,.613,.184,'#c37831')
    post(b,X,2.559,Z,.199,.424,.183,flame)
    post(b,X,2.98,Z,.271,.232,.048,'#b67f4f')
  }
  if(x>0){
    b.box(0,8.84,z,19.74,.61,.659,'#72494b')
    for(let i=-5;i<=5;i++){
      const X=i*1.23,Y=6.65+1.95*(i/5)**2
      if(i<5)twig(b,[X,Y,z],[X+1.23,6.65+1.95*((i+1)/5)**2,z],.044,'#f0ca74')
      post(b,X,Y-.264,z,.159,.248,.126,i%2===0?flame:gleam)
    }
  }
}
function seams(b){
  // A shallow rail bed branches from the sunlit door to both seams.
  for(const [u,v] of [[-6,-5],[6,-16]]){
    const origin=u<0?5:-7
    const p=(i,d)=>[u*(.5-.5*cos(PI*i/20))+d,.016,origin+(v-origin)*i/20]
    for(let j=0;j<20;j++){
      for(const k of [-1,1]){
        b.quad(p(j,.49*k),p(j,.428*k),p(j+1,.428*k),p(j+1,.49*k),'#bfac88',up)
      }
      b.quad(p(j,.709),p(j,-.709),p(j+.248,-.709),p(j+.248,.709),'#9f6551',up)
    }
    ridge(b,u,.041,v,.969,.049,flame)
  }
  for(let i=0;i<25;i++){
    const z=8-i*.631
    b.box(0,.006,z,1.45,.008,.125,'#855450')
  }
  for(const k of [-1,1])b.box(k*.463,.018,.58,.078,.021,15.16,'#ced2cc')
  for(let i=0;i<3;i++)ridge(b,0,.029+.018*i,8,1.08+i*.18,.05,flame)
}
function sunlitStair(b){
  // A sunlit stair and illuminated arch point back to the surface.
  for(let j=0;j<7;j++)b.box(0,j*.197,10.28+j*.424,3.54,.197,.43,'#ab8d77')
  for(const k of [-1,1]){
    b.box(1.93*k,0,12.31,.55,4.5,1.14,'#bc9574')
    b.box(1.937*k,2.73,11.68,.381,.692,.372,flame)
    post(b,1.93*k,4.5,12.31,.483,1.27,0,'#f3b951')
  }
  b.box(0,4.22,12.42,4.77,.362,1.12,'#b88f59')
  b.box(0,1.14,12.59,3.316,3.06,.228,[1.26,1.194,.926])
}
export function mineLandscape(add){
  add(vault,0,-15,49,'chunk')
  add(seams,0,-4,25,'chunk')
  add(sunlitStair,0,12,2.27)
  for(const [u,v] of [[-6,-5],[6,-16]]){
    const X=u+Math.sign(u)*1.53
    add(b=>{
      const r=random(56+v)
      crown(b,X,.245,v,1.39,.87,1.14,'#8c6f61',r,7,true)
      geode(b,X,.479,v,2.64,r,true)
      geode(b,X-.43,.13,v+.848,1.087,r,true)
    },X,v,1.06)
  }
  for(const [x,z] of minePosts)add(b=>timber(b,x,z),x,z,.77)
  add(b=>{
    zodiac(b,0,-34,0,5.89)
    for(let i=0;i<5;i++)ridge(b,0,.142+i*.606,-44,1.49-i*.163,.059,gleam)
    geode(b,0,.04,-44,5.63,random(3311),true)
    for(const k of [-1,1])geode(b,k*4.26,.028,-41.6,3.4,random(k*187))
  },0,-34,10,'chunk')
}
