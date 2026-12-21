// The same portrait mesh is baked by Nine Shores and Grand Voyage. Surface
// coordinates are in metres relative to the bridge of the nose. A drawing
// stroke follows the parametric surface, including when seen in profile.
import {C} from './geometry.js'
const {sin,cos,PI,sqrt,max,min,abs,exp,hypot}=Math, tau=2*PI
const colors=new Map()
function rgb(c){
  if(Array.isArray(c))return c
  if(!colors.has(c))colors.set(c,C(c))
  return colors.get(c)
}
function mix(a,b,t){
  a=rgb(a);b=rgb(b)
  if(t<=0)return a
  if(t>=1)return b
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
}
const norm=(x,y,z)=>{const r=1/(hypot(x,y,z)||1);return [x*r,y*r,z*r]}
const square=x=>x*x
const soft=(t,w=.035)=>min(1,max(0,.5+t/w))
const axes=[-1,1]
const furs=[
 ['#df793c','#8a3724','#ffcd87'],['#403447','#211e30','#927581'],
 ['#afa59f','#413947','#f3dfc3'],['#db7586','#7d3557','#ffc6b4'],['#298487','#154152','#9be3c9']
]
const muzzles=['#fff3dc','#ffd499','#dc956d','#a76b51']
const ink='#27192b',gold='#e4a952',sun='#ffe89d',snow='#fff4df',black='#130f22'
const eyeColors=['#445b9f','#56d7ac','#b188fc','#f39e36','#64cffe','#f87db1','#a06241']
const linen=['#a14343','#154374','#17605e','#644181','#ad5427']

// Builds a ring strip with continuous normals and gradients. Store colors in
// the same sRGB-space slots as the rest of the actor, with no extra draw calls.
function surface(b){
  const verts=b.data
  function vert(v){
    const [a,n,c]=v
    verts.push(a[0],a[1],a[2],n[0],n[1],n[2],c[0],c[1],c[2])
  }
  function strip(a,b,close=true){
    for(let j=0;j<a.length-(close?0:1);j++){
      const k=(j+1)%a.length
      if(a[j]!==a[k]){vert(a[j]);vert(a[k]);vert(b[j])}
      if(b[j]!==b[k]){vert(b[j]);vert(a[k]);vert(b[k])}
    }
  }
  function grid(n,m,point){
    let last
    for(let j=0;j<=m;j++){
      const row=[]
      for(let i=0;i<=n;i++)row.push(point(i/n,j/m))
      if(last)strip(last,row,false)
      last=row
    }
  }
  // A variable-radius strand swept about a tangent. The front-facing ridge
  // has a narrow lighter edge. Used by whiskers, hair, brows and antlers.
  function strand(points,radii,col,n=6,tip=col,depth=1){
    let last
    for(let i=0;i<points.length;i++){
      const p=points[i],prev=points[i-1]||p,next=points[i+1]||p
      const [x,y,z]=norm(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2])
      const d=hypot(x,y)||.0001,a=-y/d,f=x/d
      const r=radii[i],row=[],t=i/(points.length-1),base=mix(col,tip,t)
      if(!r)row.push(...Array(n).fill([p,[x,y,z],base]))
      else for(let j=0;j<n;j++){
        const angle=(j+.5)*tau/n,u=cos(angle),v=sin(angle)
        row.push([[p[0]+r*(a*u-x*z*v*depth/d),p[1]+r*(f*u-y*z*v*depth/d),p[2]+r*d*v*depth],
          norm(a*u-x*z*v/d,f*u-y*z*v/d,d*v),mix(base,snow,.14*max(0,v)**8)])
      }
      if(last)strip(last,row)
      last=row
    }
  }
  function oval(x,y,z,w,h,d,color,n=10,m=6,top=color){
    let last
    for(let j=0;j<=m;j++){
      const a=PI*(j/m-.5),t=sin(a),r=cos(a),row=[],c=mix(color,top,j/m)
      if(!j||j===m)row.push(...Array(n).fill([[x,y+t*h,z],[0,t,0],c]))
      else for(let i=0;i<n;i++){
        const u=r*cos(i*tau/n),v=r*sin(i*tau/n)
        row.push([[x+u*w,y+t*h,z+v*d],norm(u/w,t/h,v/d),c])
      }
      if(last)strip(last,row)
      last=row
    }
  }
  return {grid,strip,strand,oval,size:()=>b.data.length/9}
}

// Curved satin cowl, pushed back around the ears. The varying edge follows
// the brow in front and gathers below the cheeks towards the shoulders.
function cowl(s,base){
  // The hood follows an elliptical meridian. Gold piping is sampled from
  // the very same points as the opening, so it cannot detach at the brow.
  s.oval(0,-.018,-.131,.472,.46,.399,mix(base,'#071a31',.52),20,10,base)
  for(const k of axes){
    function point(u,v){
      const angle=PI*u,a=angle*(1-.23*u)
      const phi=v*PI*.49
      const width=.446+.021*sin(2*a)+.015*cos(7*angle)*u+.028*u
      const rise=.451-.019*sin(3*a)
      const tide=.012*sin(22*v+a*5)*u
      const x=(width+.083*sin(v*PI))*sin(a)*cos(phi),y=rise*cos(a)-.106*u*u+.039*sin(PI*v)
      const z=.372*cos(a*.68)-.532*sin(phi)-.045
      return [k*(x+tide),y,z+u*.091]
    }
    // Back of the mantle, overlaid with rippling side folds.
    s.grid(18,7,(u,v)=>{
      const p=point(u,v)
      const l=.09+.29*sin(14*u+6*v)+.12*v
      return [p,norm(p[0],p[1]+.06,p[2]+.064),mix(base,'#091835',l)]
    })
    for(const j of [0,.066]){
      const path=Array.from({length:19},(_,i)=>point(i/18,j))
      s.strand(path,path.map(()=>j?.005:.012),j?gold:sun,5,'#c48849')
    }
  }
}

function ears(s,race,cut,t,fur,shadow,tip,adorn){
  const cat=race===1,hare=race===2,deer=race===3
  for(const k of axes){
    const fold=cut===1||cut===5&&k===1,round=cut===3,long=cut===4
    const raise=cat?.438:hare?.576:.268
    const reach=(deer?.369:hare?.152:.17)+(long?.041:0)+.012*sin(t+k)
    const height=raise*(long?1.2:round?.84:1)
    const width=cat?.208:hare?.122:.139
    const tilt=deer?.88:hare?.245:.28
    function earPoint(u,v,d=0){
      const bend=fold?max(0,v-.52):0
      const w=width*(cat&&!round?1.05-.68*v:sin(.64+v*2.27)**.59)*sqrt(max(.001,1-v**4))
      return [k*((cat?.21:hare?.151:.291)+reach*v+u*w+.19*bend),
        (cat?.176:hare?.233:.078)+height*(v-1.99*bend)-u*w*tilt,
        -.015+v*(cat?.013:-.086)+(.099*u*u+d)*sqrt(max(.01,1-v**3))+.35*bend+.014*sin(t+k)*v]
    }
    // Recess the rose-coloured interior well behind a rounded pale lip.
    const detail=(i,j)=>{
      const u=2*i-1,v=j,a=abs(u),edge=a+max(0,j-.82)*2.5+max(0,.26-j)*2
      let c=mix('#ab4654','#ffb188',.23+.69*j+.17*u)
      c=mix(c,tip,soft(edge-.59,.18))
      c=mix(c,fur,soft(edge-.8,.1))
      const d=.029+.043*exp(-square((a-.74)/.22))+.034*max(0,.27-v)
      return [earPoint(u,v,d),norm(-u*k*.67,.05+.28*j,1),c]
    }
    s.grid(12,8,detail)
    s.grid(8,8,(i,j)=>{
      const u=i*2-1
      return [earPoint(u,j,.033-.129*sqrt(max(0,1-u*u))),norm(k*u,j*.5,-1),mix(shadow,fur,.42+j*.57)]
    })
    for(const side of axes){
      const path=Array.from({length:9},(_,i)=>earPoint(side,i/8,.031))
      s.strand(path,[.019,.023,.026,.026,.025,.023,.022,.017,.013],fur,5,tip)
    }
    // Wisps grow from the inner root and follow the ear, including a fold.
    for(let j=0;j<(cut===2?5:3);j++){
      const a=-.53+j*.19
      s.strand([earPoint(a,.21,.103),earPoint(a+.12,.37,.109),
        earPoint(a+.23,.57-j*.028,.08)],[.03,.021,0],tip,5,snow)
    }
    if(cut===2){
      const [x,y,z]=earPoint(0,1,.04)
      s.strand([[x-.012*k,y-.069,z],[x,y,z],[x+.042*k,y+.086,z-.026]],[.027,.02,0],shadow,5,tip)
    }
    if(deer&&adorn!==5){
      const p=(x,y,z=0)=>[k*x,y,z-.088]
      s.strand([p(.144,.258),p(.208,.423),p(.322,.539),p(.346,.66),p(.318,.743)],
        [.054,.048,.04,.023,0],'#743b35',8,sun)
      s.strand([p(.22,.421),p(.17,.525,.05),p(.171,.625,.076)],[.032,.024,0],'#ac5e35',7,gold)
      s.strand([p(.315,.52),p(.432,.59),p(.469,.66)],[.028,.019,0],gold,6,sun)
    }
  }
}

function head(s,race,pattern,palette,cream,humanTone){
  const cat=race===1,hare=race===2,deer=race===3
  const [base,shadow,highlight]=palette
  const height=cat?.378:hare?.353:deer?.371:.34,w=cat?.443:hare?.397:deer?.37:.345
  const depth=race?.379:.331
  const offset=race?.019:.044
  const rx=y=>w*(1-(race?.124:.021)*y/height+(cat?.066:.034)*exp(-square((y+.141)/.112))-(race?.096:.228)*soft(-y-.228,.17))
  const ry=y=>sqrt(max(0,1-square(y/height)))
  const chin=y=>race?0:max(0,-y-.127)*.78
  const relief=(x,y)=>{
    const u=abs(x)
    if(!race)return .039*exp(-square(x/.052)-square((y+.091)/.071))
    const bridge=(deer?.13:cat?.092:.055)*exp(-square(x/.127)-square((y+.114)/.104))
    const muzzle=.064*exp(-square((u-.071)/.092)-square((y+.159)/.069))
    return bridge+muzzle
  }
  const z=(x,y)=>depth*sqrt(max(0,1-square(y/height)-square(x/rx(y))))+offset+chin(y)+relief(x,y)
  function coat(x,y,u){
    const ax=abs(x)
    if(!race){
      const blush=exp(-square((ax-.202)/.081)-square((y+.123)/.051))
      const tone=mix(humanTone,'#df5864',.38*blush)
      return mix(tone,'#783b48',.19*max(0,y/.32)+.24*max(0,(-y-.163)/.139))
    }
    let c=mix(base,highlight,.21+.14*cos(22*x+4*y))
    const stripe=abs(sin(23*x-2*x*y))
    if(pattern===1){
      const f=soft(y-.077-ax*.4,.089)*soft(.61-stripe,.57)
      const side=soft(ax-.231,.154)*soft(.036-y,.11)*soft(.197+y,.086)*soft(.38-sin(71*y+9*ax),.89)
      c=mix(c,shadow,max(f,side))
    }else if(pattern===2){
      const tabby=base==='#df793c'?'#64372f':'#e18c4d'
      const edge=x+.04*cos(y*17+u)
      c=mix(cream,x>.06?shadow:tabby,soft(abs(edge)-.046,.075)*soft(y+.163+.04*sin(x*23)))
      if(u<0)c=mix(base,tabby,soft(.259-abs(x+y*.23)))
    }else if(pattern===3){
      c=mix(c,shadow,.95*soft(.162-abs(y+.037-.064*ax))*soft(ax-.064))
    }else if(pattern===4){
      c=mix(c,cream,soft(sin(x*39+y*6)*cos(y*34)-.367,.41))
    }else if(pattern===5){
      c=mix(c,cream,soft(.045+.121*abs(y-.035)-ax))
    }
    // A soft mask joins both cheek pads and follows the jaw to the chin.
    const edge=-.106-.068*cos(ax*15)+.198*exp(-square(ax/.115))-.126*max(0,-u)
    c=mix(c,cream,soft(edge-y,.073))
    if(u>0){
      c=mix(c,cream,.63*exp(-square((ax-.172)/.133)-square((y-.096)/.058)))
      c=mix(c,'#f68272',.23*exp(-square((ax-.27)/.082)-square((y+.135)/.056)))
    }
    return mix(c,shadow,.22*soft(-.243-y,.122))
  }
  s.grid(36,18,(i,j)=>{
    // More samples over the nose and cheeks. Keep the whole head welded.
    const angle=(i-.5)*tau-.53*sin((i-.5)*tau)
    const u=sin(angle),v=cos(angle),y=height*sin((j-.5)*PI),r=ry(y)
    const x=rx(y)*u*r
    const normal=norm(u*r*w/rx(y),y/height+.09,v*r*w/depth)
    const muzzle=v>0?relief(x,y):0
    if(muzzle>.001){
      normal[0]+=(relief(x-.003,y)-relief(x+.003,y))/.009
      normal[1]+=(relief(x,y-.003)-relief(x,y+.003))/.009
    }
    return [[x,y,v*r*depth+offset+chin(y)+muzzle],normal,coat(x,y,v)]
  })
  return z
}

function eye(s,k,z,race,style,iris,brows,build){
  const human=!race,keen=style===1,bright=style===2,dream=style===3
  const x0=human?.135:race===3?.15:.16,y0=human?-.046:-.016
  const w=(human?.075:.099)*(bright?1.05:1),h=w*(keen?.91:dream?.817:human?.946:.994)
  const point=(dx,dy,lift=0)=>{
    const x=(x0+dx*w)*k,y=y0+dy*h+dx*(keen?.016:dream?-.006:.002)
    return [x,y,z(x,y)+.008+.037*max(0,1-dx*dx-dy*dy)+lift]
  }
  // The cornea is continuous with the socket. Asymmetric lid rims and two
  // points of light give the eye a directional gaze at a distance.
  let last
  const segments=22
  for(const [r,upper,lower] of [[0,black,black],[.475,black,'#23182d'],[.52,'#211c38',iris],
    [.72,mix('#131126',iris,.39),mix(iris,'#fff9ad',.58)],[.835,'#261b2e',iris],[.874,ink,'#4c3043'],
    [.897,ink,'#eee1c1'],[.975,ink,snow],[1,ink,ink],[1.08,ink,'#895456']]){
    const row=[]
    if(r===0)row.push(...Array(segments).fill([point(-.098,.09),norm(k*.32,.09,1),rgb(black)]))
    else for(let i=0;i<segments;i++){
      const a=tau*i/segments,u=cos(a),v=sin(a)
      const outer=r>.874?1:0
      const dx=r*u-(1-outer)*.075,dy=(v*r+.061*(1-outer))*(1-(keen?.15:.085)*u*u)
      const col=mix(upper,lower,soft(.095-v,outer?.49:1.64))
      row.push([point(dx,dy),norm(k*(.387+.38*dx),.66*dy,1),col])
    }
    if(last)s.strip(last,row)
    last=row
  }
  const glint=(u,v,r,c)=>s.oval(...point(u*k,v,.004),r*w,r*h,.006,c,9,4)
  glint(-.328,.39,.213,'#ffffff')
  glint(.214,-.391,.071,'#d7faff')
  glint(.28,-.62,.058,'#fff8e6')
  const pt=(a,b)=>point(a,b,.006)
  s.strand([pt(.23,.942),pt(.677,.719),pt(.978,.395),pt(1.29,.497)],
    [.007,.012,.012,0],ink,6)
  if(human&&build===1)s.strand([pt(.78,.58),pt(1,.674),pt(1.22,.87)],[.009,.006,0],ink,5)
  const end=s.size()
  const brow=(x,y)=>{
    const u=(x0+w*x)*k,v=y0+h*(y+(keen?.095:-.05)*x)
    return [u,v,z(u,v)+.013]
  }
  s.strand([brow(-.77,1.328),brow(-.339,1.539),brow(.366,1.595),brow(.952,1.416)],
    [.003,human?.013:.011,.012,0],brows,6,mix(brows,snow,.17))
  return end
}

function markings(s,z,mark,race,base,shadow){
  const p=(x,y,lift=.009)=>[x,y,z(x,y)+lift]
  const stroke=(path,r,c,n=5)=>s.strand(path.map(([x,y])=>p(x,y)),r,c,n)
  if(race){
    const deer=race===3
    const snout=deer?'#341d26':'#b64553'
    const a=deer?.063:.041
    s.oval(...p(0,-.104,.005),a,.029,.028,snout,12,5,deer?'#67463f':'#ffad94')
    s.oval(...p(-.013,-.095,.033),.012,.005,.002,'#fff3cb',6,3)
    stroke([[0,-.109],[0,-.138],[0,-.163]],[.011,.006,.005],ink)
    for(const k of axes){
      const q=(x,y)=>p(k*x,y,.012)
      s.strand([q(0,-.16),q(.026,-.175),q(.059,-.177),q(.097,-.153)],[.006,.007,.006,0],ink)
      if(race===1)for(let j=0;j<3;j++){
        const y=-.143-.016*j
        const start=q(.114,y)
        s.strand([start,[k*.236,y+.02-j*.014,.453],[k*.429,y+.038-j*.054,.407],
          [k*(.581-j*.049),y+.051-j*.089,.345]],[.0034,.0038,.0023,0],'#ba8355',5,snow)
        s.oval(...q(.087+.013*(j%2),y+.017),.005,.005,.004,'#9b6050',5,3)
      }
      if(deer)for(const [x,y] of [[.084,.148],[.159,.189],[.213,.133],[.115,.239]])
        s.oval(...q(x,y),.014,.021,.015,snow,6,3)
    }
  }else{
    stroke([[-.071,-.174],[-.042,-.188],[0,-.193],[.037,-.187],[.074,-.169]],
      [0,.007,.008,.007,0],'#77293c')
    s.oval(...p(0,-.204,.006),.029,.008,.007,'#e88679',8,3)
    s.oval(...p(0,-.107,.005),.017,.009,.005,'#ec9986',8,3)
  }
  for(const k of axes){
    const x=k*(race?.269:.214),y=race?-.146:-.147
    if(mark===1){
      for(const [u,v] of [[-.039,-.009],[.002,.008],[.038,.017],[.027,-.014]])
        s.oval(...p(x+u*k,y+v),.008,.008,.006,'#9f5139',6,3)
    }else if(mark===3){
      for(let i=-1;i<=1;i++)stroke([[x+.019*i-.008,y-.011],[x+.019*i+.01,y+.013]],[.006,.005],'#ef686f')
    }else if(mark===4){
      const cx=k*(race?.169:.138),cy=race?-.011:-.033,r=race?.135:.109
      const path=Array.from({length:25},(_,i)=>{
        const u=cos(i*PI/12),v=sin(i*PI/12)
        return [cx+r*k*u,cy+r*v,(race?.497:.453)-u*.041]
      })
      s.strand(path,path.map(()=>.009),'#a5612d',6,sun)
      s.strand([path[12],[0,cy+.021,path[12][2]+.009]],[.011,.01],gold,6,sun)
      s.strand([path[0],[(race?.413:.35)*k,cy+.024,.058]],[.009,.009],gold)
    }else if(mark===5){
      for(let j=0;j<6;j++){
        const q=k*(.235-.039*j),h=-.151-.017*j
        s.strand([p(q,h,.001),p(q*.84,h-.072,.028),[q*.64,h-.166,.274]],
          [.022,.061,0],shadow,7,base)
      }
    }else if(mark===2&&k===-1){
      const path=Array.from({length:12},(_,i)=>p(x+.029*cos(.803+4.56*i/11),y+.029*sin(.803+4.56*i/11),.017))
      s.strand(path,path.map((_,i)=>.012*sin(PI*i/11)),gold,5,sun)
    }else{
      const r=mark===2?.035:.019
      for(const a of axes){
        stroke([[x+r*a,y],[x,y],[x,y+r*a]],[0,r*.32,0],sun)
      }
    }
  }
}

// Back-swept curls form a solid cap. Their tips move independently, while
// the roots stay on the scalp on every cached animation frame.
function locks(s,cut,t,[base,shadow,shine],adorn){
  s.oval(0,.064,-.084,.381,.346,.349,shadow,18,9,base)
  const edge=mix(base,shine,.47)
  for(let i=-3;i<=3;i++){
    const u=i/3,a=abs(u),length=cut===5?.142:.207
    const p=[u*.198,.346-.067*a,.056]
    const v=[u*.228,.286-.042*a,.236-.036*a]
    const m=[u*.302+.04,.204-.026*a,.337-.103*a]
    const tip=[u*.301+.084*(i>0?-1:1),.272-length-.045*a+.037*sin(1.8*i),.402-.136*a]
    s.strand([p,v,m,tip],[.052,.107,.068,0],i%2?shadow:base,9,i%2?base:edge,.74)
  }
  for(const k of axes){
    const q=(x,y,z)=>[k*x,y,z]
    for(let j=0;j<5;j++){
      const a=j*.36,x=.332*cos(a),z=-.094-.316*sin(a),sway=.023*sin(t+j)
      const p=[q(x*.808,.29,z*.653),q(x,.083,z),q(x,-.106,z)]
      const end=q(x+sway,-.21-.038*sin(3*j+t),z-.031)
      if(cut===1){
        s.strand([...p,q(x*1.12,-.31,z-.088),q(x*1.049+sway,-.559,z-.154),q(x*1.36+sway,-.749,z-.232)],
          [.085,.095,.099,.11,.08,0],shadow,7,j%2?base:edge)
      }else s.strand([...p,end],[.092,.098,.079,0],shadow,7,j%2?base:edge)
    }
    const roots=[q(.22,.239,.187),q(.322,.073,.18),q(.34,-.116,.131)]
    if(cut===1)s.strand([...roots,q(.287,-.364,.269),q(.329,-.49,.297),q(.38,-.465,.31)],
      [.106,.107,.074,.064,.037,0],base,8,edge)
    else if(cut===2){
      s.strand(roots,[.091,.09,.073],base,8,edge)
      for(let j=0;j<7;j++){
        const x=.337+.016*sin(t+j),y=-.09-.069*j,z=.143+.021*j
        s.strand([q(x+.031,y+.039,z),q(x-.039,y-.014,z+.031),q(x-.045,y-.065,z-.023)],
          [.053,.071,.046],j%2?base:shadow,8,j%2?edge:base)
      }
      s.oval(...q(.331,-.566,.276),.057,.048,.054,gold,7,4,sun)
      s.strand([q(.331,-.58,.277),q(.389,-.713,.292)],[.062,0],base,7,edge)
    }else s.strand([...roots.slice(0,2),q(.303,cut===5?-.045:-.221,.204)],[.096,.09,0],base,8,edge)
    if(cut===4&&adorn!==3){
      const x=.354*k
      s.oval(x,.224,-.166,.185,.171,.18,shadow,12,7,base)
      for(let j=0;j<3;j++){
        const path=Array.from({length:9},(_,i)=>[x+.152*cos(i*PI/8+.29*j),.224+.149*sin(i*PI/8+.29*j),-.067-.082*j])
        s.strand(path,path.map(()=>.039),base,6,edge)
      }
      s.oval(x+.058*k,.249,.002,.056,.054,.026,gold,8,4,sun)
    }
  }
  if(cut===3){
    const tip=.07*sin(t)
    s.strand([[0,.274,-.238],[0,.391,-.418],[-.059,.277,-.61],[tip,-.142,-.681],[.114+tip,-.404,-.627],[.193+tip,-.391,-.561]],
      [.108,.152,.174,.145,.078,0],base,12,edge)
    for(const k of axes)s.oval(.118*k,.351,-.443,.074,.074,.067,gold,9,4,sun)
  }
}

// Keep portrait origin independent of the stride so it can be authored in
// a single coordinate system. Both renderers pass in a geometry.js builder.
export function sculpt(b,y,t,race,tone,hue,hair,skin,look,palette){
  const start=b.data.length,s=surface(b)
  const {adorn=0,face=0,pattern=0,cut=0,mark=0,build=0,iris=0}=look
  const [base,shadow,shine]=race?(furs[hue]||furs[0]):hair
  const cream=muzzles[tone]||muzzles[0]
  const z=head(s,race,pattern,[base,shadow,shine],cream,skin)
  if(race){
    ears(s,race,cut,t,base,shadow,shine,adorn)
    // Break the cheek silhouette with paired soft tufts.
    for(const k of axes)for(let i=0;i<2;i++){
      const width=race===1?.436:race===2?.376:.354
      const x=k*width,h=-.067-i*.079
      s.strand([[x*.771,h,.073],[x*.906,h-.022,.11],[x*1.045,h-.034,.071],[x*1.139,h-.018-i*.038,.031]],
        [.089,.075,.036,0],i?cream:base,8,i?cream:shine)
    }
    if(!adorn)cowl(s,linen[palette]||linen[1])
    else for(let j=-1;j<=1;j++)s.strand([[j*.064,.329,.152],[j*.075,.395,.093],[j*.069+.067,.454-.036*abs(j),.004]],
      [.061,.033,0],base,7,shine)
  }else{
    for(const k of axes)s.oval(k*.33,-.047,.059,.06,.077,.052,skin,9,5)
    locks(s,cut,t,hair,adorn)
  }
  const brow=race?mix(shadow,base,.61):shadow
  b.eyes=[]
  for(const k of axes)b.eyes.push([s.size(),eye(s,k,z,race,face,eyeColors[iris]||eyeColors[0],brow,build)])
  markings(s,z,mark,race,base,shadow)
  const h=1.627+y
  for(let i=start;i<b.data.length;i+=9)b.data[i+1]+=h
}

export function tail(b,race,tone,hue,t,y,pattern){
  if(!race)return
  const [base,shadow]=furs[hue]||furs[0],cream=muzzles[tone]||muzzles[0],s=surface(b)
  if(race===1){
    const curl=.096*sin(t)
    const nodes=[],radii=[],length=18
    const start=b.data.length
    for(let i=0;i<=length;i++){
      const u=i/length,a=u*PI*1.338-2.565
      const r=.343-.15*u,x=.237+u*.384+r*cos(a)+curl*u*u
      nodes.push([x,y+.742+r*sin(a)+.044*u,-.151-.487*sin(PI*.61*u)])
      radii.push(.084*sqrt(min(1,8*(1-u)))*(.88+.26*u))
    }
    s.strand(nodes,radii,base,8,cream)
    // Tint a series of dark rings across the dorsal half of tabby tails.
    if(pattern===1){
      for(let i=start;i<b.data.length;i+=9){
        const a=(i-start)/(8*54),h=soft(sin((a+.2)*1.52),.52)
        const c=mix(cream,shadow,h*.73*(a>16?0:1))
        b.data[i+6]=c[0];b.data[i+7]=c[1];b.data[i+8]=c[2]
      }
    }
  }else{
    const r=race===2?.132:.098
    s.oval(.156,y+.676,-.378,r,.16,r+.045,base,9,6,cream)
  }
}
