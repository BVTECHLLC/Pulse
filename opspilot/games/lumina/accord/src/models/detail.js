import {frame} from './honeybell/village.js'
import {random} from './honeybell/geometry.js'
const {sin,cos,PI}=Math, tau=2*PI
export function crystals(f,r,h,palette=0){
  const [a,b,c]=[
    ['#3866bc','#43b6c0',[.32,1.56,1.68]],['#643b83','#c14e7d',[1.62,.26,.42]],
    ['#327db3','#56c7ed',[.47,1.45,1.75]],['#5632a2','#a261e1',[1.34,.51,1.61]]
  ][palette]
  f.halo(0,h*.87,r*.12,Math.min(1.71,r),c.map(v=>v*.37))
  for(let j=0;j<8;j++){
    const g=f.rotate(j*.8975)
    const X=j===0?0:r*(.38+.3*sin(j*1.97)),Y=j===0?h:h*(.37+.28*cos(j*3.44)),R=j===0?r*.26:r*.177
    const p=t=>[0,t*Y,X*(1+t)]
    g.rod(p(0),p(.71),R,a,R*1.27,5)
    g.rod(p(.335),p(.72),R*1.25,b,R*1.33,5)
    g.rod(p(.72),p(1),R*1.33,c,.003,5)
    g.rod(p(.536),p(.572),R*1.33,c,R*1.34,5)
  }
}
export function cobble(b,rng,x,z,w,d,color,h=.034){
  const X=w*.5,Z=d*.5,R=Math.min(X,Z)*.4
  const rim=[[-X+R,Z],[X-R,Z],[X,Z-R],[X,-Z+R],[X-R,-Z],[-X+R,-Z],[-X,-Z+R],[-X,Z-R]]
  const pt=(i,t)=>[x+rim[i%8][0]*(1+t),h-.026*t*11,z+rim[i%8][1]*(1+t)]
  if(b.simple){
    for(let i=1;i<7;i++)b.tri(pt(0,0),pt(i,0),pt(i+1,0),color,[0,1,0])
    return
  }
  for(let i=0;i<8;i++){
    b.tri([x,h+.005,z],pt(i,0),pt(i+1,0),color,[0,1,0])
    b.quad(pt(i,.091),pt(i+1,.091),pt(i+1,0),pt(i,0),color)
  }
}
export function rosette(f,r,palette,z=0,y=.061){
  const [outer,inner,metal]=palette
  const pt=(a,r,Y=0)=>[r*sin(a),y+Y,z+r*cos(a)]
  for(let j=0;j<36;j++){
    const a=tau*j/36,d=tau*(j+.98)/36
    f.quad(pt(a,r),pt(a,.932*r),pt(d,.932*r),pt(d,r),j%3?outer:metal,[0,1,0])
    f.quad(pt(a,.914*r),pt(a,.88*r),pt(d,.88*r),pt(d,.914*r),metal,[0,1,0])
    if(j%3!==0)continue
    const p=pt(a,r*(j%9?.55:.79)),c=pt(a,.196*r)
    f.tri(c,p,pt(a-.226,.21*r),metal,[0,1,0])
    f.tri(c,p,pt(a+.226,.21*r),inner,[0,1,0])
  }
}
export function shadow(b,x,z,r,shade='#537d52',y=.003){
  b.disc(x,y,z,r,shade,12)
}
// Painted faceted pine silhouettes, ground-cover islands and angular rock shelves.
export function pine(f,h,snow=false){
  f.spire(0,-.2,0,.054*h,h*.66,'#704443',.023*h)
  f.foliage(()=>pineCrown(f,h,snow))
}
function pineCrown(f,h,snow){
  for(let i=0;i<4;i++){
    const r=h*(.273-.046*i),y=(.164+i*.163)*h
    const pt=(j,u=1)=>{
      j%=14
      const a=j*tau/14+i,boughs=r*u*(j%2?.74:1.08)*(.93+.13*cos(j*5.386+h))
      return [sin(a)*boughs+.043*h*(1-u),y+(1-u)*.39*h+((j%2?.064:0)+.037*sin(a*3-h))*u*h,cos(a)*boughs]
    }
    for(let j=0;j<14;j++){
      const A=pt(j),B=pt(j+1),C=pt(j,.781-.075*sin(j)),D=pt(j+1,.781-.075*sin(j+1))
      f.quad(A,B,D,C,['#1c585a','#236760','#347d68','#478c72'][i])
      f.tri(C,D,pt(j,0),snow?(j%2?'#d8e8fc':'#efffff'):['#226158','#24785b','#3a8760','#55a368'][i])
    }
  }
}
export function ridge({id,rng,b,f}){
  const winter=id==='frost',green=id==='harbor',ash=id==='ember'
  const faces=green?['#375273','#537088','#375f78']:winter?['#7591ae','#7985b1','#8eabcd']:ash?['#684855','#7a464d','#57404d']:['#422744','#4e3259','#643546']
  const strata=random(4002)
  for(let j=0;j<86;j++){
    const a=(j/86-.5)*PI*1.5
    const far=j%2===1, R=far?42+rng()*11:32+rng()*4
    // The playable shore reaches x ±37. Stretch the cirque east and west
    // only, then include the largest possible rock foot in the setback.
    const x=sin(a)*R*1.54,z=-cos(a)*R
    const r=4.3+rng()*5,h=(far?9:4)+rng()*(winter||!green?14:9)
    if(Math.abs(x)<38+1.31*r&&z>-23-1.31*r)continue
    const g=frame(b,x,z,rng()*6)
    // Uneven cirques with a branching snow line. A valley on the north
    // face keeps the palace and the stream that feeds the mill visible.
    const u=green?Math.abs(x+z*.28):100
    const H=h*(green?.63+.22*cos(3*a):1)*(1-.57*Math.max(0,1-u/16))
    const top=[(strata()-.5)*r,H,(strata()-.5)*r],foot=[],ledges=[],screes=[]
    for(let i=0;i<11;i++){
      const phase=tau*i/11,radius=r*(.85+strata()*.46)
      const x=sin(phase)*radius,z=cos(phase)*radius
      const p=(v,q)=>[v*top[0]+x*q,H*v,v*top[2]+z*q]
      foot.push([x,-3,z])
      ledges.push(p(.16+strata()*.2,(i%2?.49:.82)+.09*strata()))
      const line=.53+.4*strata()
      screes.push(p(line,(1-line)*(.46+strata()*.42)))
    }
    for(let i=0;i<11;i++){
      const k=(i+1)%11
      const stone=faces[(i+j)%3]
      g.quad(foot[i],foot[k],ledges[k],ledges[i],green?'#3b7068':faces[j%3])
      g.tri(ledges[i],ledges[k],screes[i],stone)
      g.tri(ledges[k],screes[k],screes[i],faces[(i+j+1)%3])
      g.tri(screes[i],screes[k],top,winter||green?(i%2?'#b0cee4':'#eff7fa'):stone)
    }
    if(!winter&&!green)g.spire(...top,.39,.46,[1.52,.32,.11],0,5)
  }
  for(let j=0;j<64;j++){
    const t=j%3,z=t?19.5-Math.floor(j/3)*2.05:-25.39-rng()*.71,x=t?(t>1?-1:1)*(40.32+rng()*.94):-37+j*1.175
    const g=f.at(x,z,rng()*6)
    g.spire(0,-1.3,0,2.34,1.43+rng()*.81,winter?'#b8d6eb':faces[j%3],1.18,5)
    if(green||winter){
      pine(g,2.91+rng()*4.12,winter||j%5===1)
      if(green&&!b.simple&&j%3)pine(g.at(.78+.4*sin(j),1.25),1.41+2.03*strata())
    }
    else g.spire(0,.02,0,1.79,1.31+5*rng(),faces[(j+1)%3],.69,6)
  }
}
