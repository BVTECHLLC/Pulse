// Sea-glass and limewash. Frames point along local +Z, so the same
// architectural details work on street fronts, gables and the beacon gallery.
import {eaves} from './winter.js'
import {frame,lantern} from './village.js'
import {random} from './geometry.js'
import {buildings,harvestSites,trailheads} from './archipelago.js'

const {PI,cos,sin}=Math, turn=2*PI
const wood='#613d46', pine='#b27253', dark='#3b3348', shell='#ffedc7', stone='#bcaba5'
const brass='#cf8748', gilt='#ffc96c', mint='#50b3a3', berry='#da4566'
const light=[1.28,.84,.37], shine=[1.57,1.27,.69], sky=[.36,1.13,1.21]
const styles=[
  ['#1b495e','#246879','#298a8d','#45a99c','#fce0ac'],
  ['#82304b','#bc3d54','#da5161','#f07171','#ffe4ba'],
  ['#453c72','#55549a','#6f69bd','#9382d6','#f1d3bf'],
  ['#204472','#226799','#388ab4','#5ab9ca','#ffeed3']
]
const directions=[-1,1]

function star(f,x,y,z,r){
  for(const k of directions){
    f.tri([x,y+k*r,z],[x-.23*r,y,z],[x+.23*r,y,z],shine,[0,0,1])
    f.tri([x+k*r*.71,y,z],[x,y+r*.31,z],[x,y-r*.31,z],gilt,[0,0,1])
  }
}

function windowbox(f,x,y,z,w,rng){
  f.box(x,y,z,w,.16,.25,wood)
  f.box(x,y+.13,z,w+.065,.058,.29,pine)
  for(let j=0;j<9;j++){
    const X=x+w*(j-4)*.112,Y=y+.19+.088*rng(),Z=z+.122*rng()
    const c=['#50885a','#87b841','#267360'][j%3]
    f.jewel(X,Y,Z,.136,.29,c,4)
    if(j%3)f.jewel(X,Y+.092,Z+.038,.089,.14,[berry,'#fff4db','#ff97a8',gilt][j%4],4)
    else f.tri([X-.128,Y,Z+.064],[X+.08,Y,Z+.127],[X+.084*rng(),Y-.33*rng()-.08,Z+.23],c,[.25,.56,.79])
  }
}

function opening(f,x,y,z,r,h,c,door=false){
  // Recessed arch, vertical muntins and a tiny diamond of stained glass.
  const cap=y+h-r,p=[[x-r,y,z],[x-r,cap,z],[x-r*.7,cap+r*.7,z],
    [x,cap+r,z],[x+r*.7,cap+r*.7,z],[x+r,cap,z],[x+r,y,z]]
  f.plane(p,door?c[1]:light)
  f.edging(p,.067,wood)
  f.box(x,y-.09,z,r*2+.25,.11,.19,door?stone:pine)
  if(door){
    for(let i=-2;i<=2;i++)f.facing(x+i*r*.355,y,z+.006,.018,h-r*.93,.015,c[0])
    f.box(x,y-.125,z+.15,r*2+.47,.072,.43,stone)
    f.ring(x,cap-.106,z+.029,.268,.269,brass,4)
    f.ring(x,cap-.106,z+.041,.211,.22,shine,4)
    f.jewel(x+r*.61,y+.71,z+.077,.071,.146,gilt)
    f.box(x+r+.218,cap+.28,z+.115,.084,.081,.465,wood)
    lantern(f,x+r+.218,cap-.04,z+.319,.85)
  }else{
    f.facing(x,y,z+.02,.044,h,.045,wood)
    f.facing(x,cap-.38,z+.025,r*2,.044,.049,wood)
    for(const k of directions){
      const u=x+k*(r+.173)
      f.box(u,y,z,.229,h-r*.89,.09,c[2])
      for(const dy of [.134,h-r-.203])f.facing(u,y+dy,z+.052,.239,.054,.06,c[0])
    }
  }
}

// Signs hang just below the eaves. A steaming cup and an anvil distinguish
// the two workshops even with all text labels turned off.
function tradeSign(f,w,d,smith,c){
  const x=w-.343,z=d+1.257,y=1.847
  f.rod([x,2.924,d],[x,2.924,z+.069],.08,wood)
  f.rod([x,2.293,d],[x,2.924,d+.725],.058,brass)
  f.rod([x,2.967,z],[x,2.201,z],.036,brass)
  f.ring(x,y,z,.476,.49,c[0])
  f.ring(x,y,z+.007,.475,.041,gilt)
  const point=(u,v)=>[x+u,y+v,z+.026]
  if(smith){
    f.plane([point(-.306,.126),point(.362,.126),point(.201,-.024),point(-.196,-.024)],shell)
    f.plane([point(-.192,-.169),point(-.094,-.009),point(.073,-.009),point(.175,-.169)],shell)
    f.edging([point(-.219,-.183),point(.189,-.183)],.029,gilt)
  }else{
    f.ring(x+.177,y-.018,z+.014,.109,.045,shell,8)
    f.plane([point(-.251,.062),point(-.151,-.149),point(.074,-.149),point(.174,.062)],shell)
    f.edging([point(-.263,-.161),point(.188,-.161)],.021,gilt)
    for(const i of [-.106,.024])f.edging([point(i,.093),point(i+.046,.197),point(i,.261)],.019,shell)
  }
}

function ivy(f,x,y,z,n,rng){
  for(let i=0;i<n;i++){
    const u=x+(rng()-.5)*.31,h=y-i*.112,w=.196-.099*i/n
    const k=i%2?1:-1,d=z+.048*rng()
    f.tri([u-w,h,d],[u+k*w*.81,h-w*1.53,d+.118],[u+w,h,d+.019],
      ['#397754','#65ac5a','#96c955'][i%3],[.12,.46,.88])
    if(i%4===0)f.jewel(u,h,d+.11,.083,.156,i%8?'#ff91ad':shell,4)
  }
}

// The pitch flattens towards the gutter. A darker strip under each course
// gives the staggered scallops a readable shadow at high camera angles.
function shingle(f,w,d,h,rise,c,rng){
  const n=Math.ceil(w*3.4),rows=Math.ceil(rise*2.9)
  for(const k of directions){
    const p=(t,u,dy=0)=>[w*u,h+rise*(1-t)-.21*sin(PI*t)+.096*u**4+dy,d*k*t]
    for(let j=0;j<rows;j++){
      const t=j/rows,T=(j+1)/rows,normal=[0,d,k*(rise+.66*cos(PI*t))]
      const length=Math.hypot(...normal),N=normal.map(v=>v/length)
      f.quad(p(t,-1,-.145),p(t,1,-.145),p(T,1,-.145),p(T,-1,-.145),c[0],N)
      for(let i=0;i<n+(j%2);i++){
        const left=Math.max(-1,(2*i-j%2)/n-1),right=Math.min(1,(2*i+2-j%2)/n-1)
        const col=c[Math.min(3,1+Math.floor(rng()*1.74+t*.94))]
        const A=p(T,left),B=p(T,right)
        f.quad(p(t,left),p(t,right),B,A,col,N)
        f.tri(A,B,p(T+.21/rows,(left+right)/2,.025),col,N)
      }
    }
    f.box(0,h-.128,k*(d-.041),w*2,.162,.163,wood)
    for(const side of directions){
      const edge=Array.from({length:rows+1},(_,i)=>p(i/rows,side))
      f.chain(edge,.124,wood)
      f.chain(edge.map(([x,y,z])=>[x+.052*side,y+.056,z]),.069,gilt)
      f.jewel(w*side,h+.083,d*k,.086,.326,brass)
    }
  }
  for(let i=0;i<n;i++){
    const q=t=>[w*t,h+rise+.052+.096*t**4,0]
    f.rod(q(2*i/n-1),q(2*(i+1)/n-1),.135,i%4?c[1]:brass,.167,6)
  }
}

function awning(f,w,h,d,c){
  // The stripes follow a curve and fold down behind a scalloped fringe.
  for(const k of directions){
    f.rod([k*w*.94,h-.83,d],[k*w*.94,h-.45,d+1.04],.049,wood)
    lantern(f,k*w*.94,h-.69,d+.89,.79)
  }
  for(let i=0;i<13;i++){
    const x=w*(2*i/13-1),X=x+w*2/13,u=(x+X)/2,p=(t,v)=>[v,h-.44*(2*t-t*t),d+t]
    const color=i%2? shell:c[2]
    for(let j=0;j<2;j++){
      const a=.5*j,b=a+.5
      f.quad(p(a,x),p(b,x),p(b,X),p(a,X),color)
    }
    f.quad(p(1,x),p(1,X),[X,h-.54,d+1],[x,h-.54,d+1],color,[0,0,1])
    f.tri([x,h-.54,d+1],[u,h-.691,d+1.04],[X,h-.54,d+1],color,[0,.12,.99])
  }
}

function clock(f,y,z,r){
  f.ring(0,y,z,r,r,dark,16)
  f.ring(0,y,z+.02,.97*r,.075*r,gilt,16)
  f.ring(0,y,z+.031,.81*r,r,light,16)
  for(let j=0;j<12;j++){
    const t=turn*j/12
    f.ring(.692*r*sin(t),y+.692*r*cos(t),z+.047,.056*r,r,wood,4)
  }
  f.edging([[-r*.35,y+r*.31,z+.06],[0,y,z+.06],[r*.2,y+.56*r,z+.06]],.039,dark)
}

function cottage(f,r,kind,c,rng){
  const hall=kind==='hall',barn=kind==='barn',shop=kind==='cafe'||kind==='smith'
  const w=.787*r,d=.624*r,h=hall?5.81:barn?4.02:3.19+rng()*.38,rise=hall?3.46:2.46
  f.box(0,-.05,0,2*w+.09,.44,2*d+.091,'#88757c')
  f.box(0,.39,0,2*w,h-.39,2*d,barn?c[1]:c[4])
  for(let j=0;j<4;j++){
    const side=j%2,g=f.rotate(j*PI/2),W=side?d:w,D=side?w:d
    g.facing(0,.331,D,2*W+.14,.136,.179,wood)
    g.facing(0,h-.2,D,2*W+.14,.161,.192,wood)
    g.facing(0,h-.36,D,2*W+.14,.073,.168,pine)
    for(let i=0;i<8;i++)g.facing(W*((i+.5)/4-1),.039,D+.04,W/4-.027,.25,.093,i%2?stone:'#a19392')
    for(const k of directions){
      const x=k*W*.599
      g.box(k*(W-.045),.33,D,.175,h-.31,.166,barn?shell:wood)
      g.rod([k*(W-.075),h-.992,D+.064],[k*(W-.75),h-.18,D+.066],.089,barn?shell:wood)
      opening(g,x,.985,D+.048,.331,1.193,c)
      if(!j||side)windowbox(g,x,.705,D+.12,1.139,rng)
      if(hall){
        opening(g,x,3.064,D+.048,.341,1.424,c)
        g.box(k*W*.293,2.661,D,.126,2.39,.154,wood)
      }
    }
    if(hall){
      g.facing(0,2.539,D,2*W+.19,.183,.309,wood)
      g.facing(0,3.013,D,.928,1.864,.114,c[1])
      g.tri([-.464,3.013,D+.061],[0,2.678,D+.061],[.464,3.013,D+.061],c[2],[0,0,1])
      g.ring(0,3.919,D+.075,.393,.04,gilt)
      star(g,0,3.919,D+.092,.495)
      if(j===0){
        g.box(0,2.651,D+.252,3.991,.142,.718,pine)
        for(let i=-6;i<=6;i++)g.box(i*.316,2.775,D+.581,.056,.518,.064,wood)
        g.box(0,3.288,D+.581,4.05,.08,.129,gilt)
        for(const k of directions)windowbox(g,k*1.294,2.956,D+.71,.9,rng)
      }
    }
    if(side){
      // The gable follows the actual concavity of both eaves.
      for(const k of directions){
        const p=t=>[W*t*k,h+rise*(1-t*W/(W+.453))-.21*sin(PI*t*W/(W+.453)),D]
        for(let i=0;i<5;i++){
          const A=p(i/5),B=p((i+1)/5)
          g.quad(A,B,[B[0],h-.02,D],[A[0],h-.02,D],c[4],[0,0,1])
        }
        g.rod([k*W,h-.026,D+.063],[0,h+rise-.17,D+.067],.115,wood)
        g.rod([k*W*.85,h-.13,D+.088],[0,h+.54,D+.067],.084,pine)
      }
      g.ring(0,h+.562,D+.11,.445,.46,c[0])
      g.ring(0,h+.562,D+.124,.359,.069,gilt)
      star(g,0,h+.562,D+.133,.247)
    }else if(j)opening(g,0,.89,D+.048,.333,1.29,c)
  }
  if(barn){
    f.box(0,.074,d,1.82,2.12,.16,wood)
    f.box(0,.092,d+.094,1.61,1.994,.069,c[0])
    for(const k of directions){
      f.rod([k*.78,.15,d+.14],[-k*.78,2.072,d+.14],.067,shell)
      f.facing(0,1.044+k*.124,d+.165,.1,.104,.061,gilt)
    }
  }else opening(f,0,.157,d+.048,.453,2.054,c,true)
  if(shop){
    awning(f,w*.897,2.774,d+.07,c)
    tradeSign(f,w,d,kind==='smith',c)
  }
  if(!barn){
    for(const k of directions){
      ivy(f,k*w,h-.159,d+.186,5+Math.floor(rng()*7),rng)
      if(hall||kind==='home')ivy(f,k*w*.89,h-.189,d+.192,5,rng)
    }
  }
  shingle(f,w+.371,d+.453,h,rise,c,rng)
  eaves(f,w+.336,h,d+.562)
  // A steep central dormer cuts through the tiled slope.
  const y=h+.06,W=hall?1.16:.741,H=hall?1.369:.788,Z=d+.22
  f.box(0,y-.081,Z-.766,W*2,H+.081,1.532,c[4])
  f.tri([-W,y+H,Z],[W,y+H,Z],[0,y+2*H,Z],c[4])
  for(const k of directions){
    f.quad([0,y+2*H+.093,Z+.19],[k*(W+.173),y+H-.048,Z+.19],
           [k*(W+.173),y+H-.048,Z-1.681],[0,y+2*H+.093,Z-1.681],c[1],[k*.706,.708,0])
    f.rod([0,y+2*H+.093,Z+.19],[k*(W+.173),y+H-.048,Z+.19],.104,brass)
    f.box(k*W,y-.027,Z,.119,H+.155,.13,wood)
  }
  if(hall)clock(f,y+.928,Z+.046,.864)
  else{
    f.ring(0,y+.57,Z+.061,.443,.45,c[0])
    f.ring(0,y+.57,Z+.079,.41,.06,gilt)
    f.ring(0,y+.57,Z+.097,.312,.321,light)
    f.facing(0,y+.27,Z+.107,.076,.6,.057,wood)
    f.facing(0,y+.53,Z+.108,.603,.076,.059,wood)
  }
  f.box(0,y-.08,Z,W*2+.297,.1,.22,wood)
  f.jewel(0,y+2*H+.186,Z+.19,.104,.514,gilt)
  const X=-.636*w,Y=h+rise-.18
  f.box(X,h-.31,-.538,.547,rise+.131,.582,stone)
  f.box(X,Y-.103,-.538,.684,.176,.683,wood)
  f.box(X,Y+.073,-.538,.739,.088,.731,pine)
  for(const k of directions){
    const u=X+k*.161
    f.spire(u,Y+.16,-.538,.137,.278,brass,.136)
    f.spire(u,Y+.438,-.538,.159,.089,wood,.159)
    f.spire(u,Y+.527,-.538,.159,.006,dark)
  }
  if(hall){
    f.rod([0,h+rise,0],[0,h+rise+1.99,0],.083,brass,.036)
    f.jewel(0,h+rise+2.056,0,.116,.351,shine)
    pennant(f,h+rise+1.849)
  }
}

function pennant(f,y){
  for(let j=0;j<5;j++){
    const p=(t,k)=>[t*1.731,y+.124*cos(t*turn)-.557*(1-t*t)*k,.188*sin(t*turn)]
    const a=j/5,b=a+.2
    for(let i=0;i<3;i++){
      const col=i===1?gilt:berry
      if(j===4)f.tri(p(a,i/3),p(a,(i+1)/3),p(1,0),col)
      else f.quad(p(a,i/3),p(a,(i+1)/3),p(b,(i+1)/3),p(b,i/3),col)
    }
  }
}

// Stacked rings with a shared edge keep the tower silhouette watertight.
function lathe(f,base,radius,course,n=12){
  let y=base,r=radius
  for(const [h,R,col] of course){
    f.spire(0,y,0,r,h,col,R,n)
    y+=h;r=R
  }
  return y
}

function gallery(f,y,r,n=12){
  lathe(f,y-.31,r*.73,[[.17,r+.03,wood],[.09,r+.03,pine],[.052,0,stone]],n)
  for(let j=0;j<n;j++){
    const g=f.rotate(turn*j/n)
    g.spire(0,y-.12,r,.058,.902,wood,.051,4)
    const P=(t,h)=>[r*sin(t),y+h,r*cos(t)]
    for(const h of [.23,.74])g.rod(P(0,h),P(turn/n,h),.042,h>.5?gilt:brass)
    if(j%3===0)g.jewel(0,y+.85,r,.092,.237,light)
  }
}

function mill(f,c){
  lathe(f,-.1,2.34,[[.63,2.32,stone],[.142,2.251,wood],[2.16,1.963,shell],
    [.39,1.82,brass],[2.69,1.479,c[4]],[.713,1.442,wood],[.19,2.04,wood],
    [.128,2.017,gilt],[.362,1.573,c[2]],[.861,.91,c[1]],[.563,.115,c[0]],[.43,.01,brass]])
  for(let i=0;i<12;i++){
    const g=f.rotate(i*turn/12)
    g.rod([0,.42,2.292],[0,3.158,1.86],.087,wood)
    g.rod([0,3.159,1.883],[0,6.411,1.502],.092,pine)
    if(i%3!==0){
      const k=g.rotate(PI/12)
      k.facing(0,1.21,2.101,.592,1.081,.127,wood)
      k.facing(0,1.26,2.107,.435,.974,.143,light)
      k.facing(0,1.686,2.182,.456,.056,.085,wood)
      k.ring(0,4.62,1.651,.357,.371,c[0])
      k.ring(0,4.62,1.678,.271,.311,light)
    }
  }
  gallery(f,3.19,2.381)
  opening(f,0,.175,2.266,.472,2.124,c,true)
  f.rod([0,5.72,1.16],[0,5.72,2.687],.198,wood,.198,10)
  f.jewel(0,8.937,0,.149,.504,gilt)
}

// A separate local-space mesh rotates on the shaft in the renderer.
function sails(f,c){
  for(let j=0;j<4;j++){
    const a=PI*.5*j+.322
    const p=(r,w)=>[r*sin(a)+w*cos(a),r*cos(a)-w*sin(a),w*.214]
    f.rod(p(0,0),p(4.31,0),.113,wood,.054)
    f.rod(p(1.005,.48),p(4.193,.968),.034,pine)
    for(let i=0;i<8;i++){
      const u=1+i*.397,v=u+.397,R=.48+i*.061,T=R+.061
      const N=[-.208*cos(a),.208*sin(a),.978]
      f.quad(p(u,.052),p(v,.052),p(v,T),p(u,R),i===6?c[2]:i===7?gilt:shell,N)
      f.rod(p(v,-.133),p(v,T+.054),.035,pine)
    }
  }
  f.ring(0,0,.104,.387,.441,brass)
  f.ring(0,0,.147,.305,.334,c[0])
  star(f,0,0,.179,.253)
}

function beacon(f,tower,c){
  const h=tower?5.42:7.66
  lathe(f,-.1,2.41,[[.39,2.412,dark],[.289,2.092,stone],[.197,2.121,brass],
    [h*.264,1.931,shell],[h*.259,1.713,c[2]],[h*.255,1.531,shell],[h*.222,1.357,c[2]]])
  for(let j=0;j<8;j++){
    const g=f.rotate(j*PI/4)
    const y=h*.661+.612
    g.ring(0,y,1.631,.391,.425,wood)
    g.ring(0,y,1.662,.311,.31,light)
    g.ring(0,y,1.672,.354,.057,brass)
    if(j%2)g.rod([0,.47,2.125],[0,h+.717,1.392],.089,stone)
  }
  opening(f,0,.167,2.08,.507,2.377,c,true)
  const Y=h+.911
  gallery(f,Y,2.118,16)
  lathe(f,Y,1.321,[[.132,1.247,brass],[.32,1.183,c[0]],[.083,0,gilt]])
  for(let j=0;j<8;j++){
    const g=f.rotate(turn*j/8)
    g.spire(0,Y+.43,1.178,.086,1.871,wood,.073,5)
    g.rod([0,Y+1.719,1.178],[.426,Y+2.231,1.007],.061,gilt)
    g.rod([0,Y+1.719,1.178],[-.426,Y+2.231,1.007],.061,gilt)
    if(tower)g.jewel(0,Y+2.44,1.48,.103,.774,sky)
  }
  f.jewel(0,Y+1.391,0,.831,1.943,tower?sky:shine,10)
  lathe(f,Y+1.112,.585,[[.116,.871,gilt],[.22,.871,tower?sky:light],[.116,.615,gilt]])
  const top=lathe(f,Y+2.158,1.159,[[.16,1.661,wood],[.117,1.657,gilt],[.348,1.295,c[2]],
    [tower?1.36:.662,.675,c[1]],[tower?1.717:.387,.115,c[0]],[.243,.076,gilt],[1.721,0,brass]])
  if(tower){
    f.ring(0,top-.31,0,.624,.086,gilt,24)
    star(f,0,top-.31,.04,.671)
  }else pennant(f,top-.056)
}

function fountain(f){
  lathe(f,-.012,1.597,[[.219,1.59,stone],[.12,1.469,'#917881'],[.131,1.561,shell],
    [.067,1.563,gilt],[.024,1.431,shell],[.01,0,'#40aecc']],20)
  lathe(f,.466,.482,[[.187,.371,stone],[.647,.219,shell],[.151,.539,gilt],
    [.221,.858,stone],[.089,.859,shell],[.034,.752,brass],[.012,0,sky]],16)
  for(let j=0;j<8;j++){
    const g=f.rotate(turn*j/8)
    g.jewel(0,.362,1.568,.086,.198,brass,4)
    const P=t=>[0,1.734+.662*t-1.852*t*t,.733+.517*t]
    for(let i=0;i<5;i++)g.rod(P(i/5),P((i+1)/5),.031,i===1?shine:sky,.032)
    g.jewel(0,.571,1.246,.149,.104,'#a5ffef')
  }
  f.jewel(0,2.152,0,.314,1.241,sky)
  for(const a of [0,PI/2]){
    const g=f.rotate(a)
    g.ring(0,2.163,0,.627,.051,gilt,20)
    star(g,0,2.159,.311,.196)
  }
}

function fishmonger(f,c,rng){
  f.box(0,.013,0,3.61,.191,2.66,wood)
  f.box(0,.21,-1.03,3.378,1.728,.211,c[0])
  f.box(0,.21,.74,3.378,.639,.717,c[1])
  f.box(0,.849,.74,3.472,.131,.842,pine)
  for(const k of directions){
    for(const l of directions)f.box(k*1.595,.17,l*1.04,.143,2.594,.146,wood)
    windowbox(f,k*1.532,.207,1.298,.731,rng)
    f.rod([k*1.51,.986,-.743],[k*1.799,3.629,.494],.042,brass,.021)
    f.rod([k*1.799,3.629,.494],[k*1.79,1.452,1.348],.012,shell)
    f.jewel(k*1.79,1.451,1.348,.076,.214,berry)
  }
  for(let i=0;i<7;i++){
    const x=(i-3)*.383,y=1.758-.74*rng(),z=-.852
    f.rod([x,2.511,z],[x,y+.188,z],.014,stone)
    f.jewel(x,y,z,.126,.483,i%2?mint:'#95cce6')
    f.tri([x-.147,y+.312,z],[x,y+.151,z],[x+.147,y+.312,z],brass,[0,0,1])
    f.ring(x,y-.105,z+.106,.028,.03,dark,5)
    f.spire(x,.978,.81,.157,.061,light,.126)
    f.jewel(x,1.081,.81,.152,.211,i%3?mint:berry)
  }
  shingle(f,1.964,1.452,2.526,1.091,c,rng)
  awning(f,1.728,2.579,1.169,c)
}

function oldWell(f,rng){
  lathe(f,-.07,.86,[[.164,.859,stone],[.578,.817,'#897381'],[.133,.896,stone],
    [.023,.575,shell],[-.281,.574,dark],[.005,0,'#59a9cb']])
  for(const k of directions)f.box(.734*k,0,0,.137,2.351,.145,wood)
  f.rod([-1,1.661,0],[1,1.661,0],.077,brass)
  f.rod([0,1.693,0],[0,.417,0],.031,pine)
  f.spire(.294,.833,.671,.139,.323,wood,.201)
  f.spire(.294,1.156,.671,.217,.053,brass,.217)
  f.spire(.294,1.209,.671,.168,.004,sky)
  shingle(f,.997,.842,2.167,.819,styles[0],rng)
}

function shipping(f){
  f.box(0,0,0,1.321,.822,1.111,wood)
  for(let j=0;j<5;j++)f.box(0,.048+j*.154,0,1.363,.136,1.151,pine)
  for(const k of directions)f.box(.587*k,.013,0,.144,.855,1.188,brass)
  f.box(0,.841,0,1.466,.121,1.277,styles[0][0])
  f.box(0,.963,0,1.392,.042,1.213,mint)
  f.box(0,.712,.601,.184,.182,.071,gilt)
  // Folded postal seal.
  f.box(0,.264,.588,.623,.319,.03,shell)
  f.edging([[-.311,.584,.604],[0,.389,.604],[.311,.584,.604]],.019,berry)
}

function expedition(f){
  // Keep the middle open for the hero and for the floating journey label.
  for(const k of directions){
    for(let i=0;i<5;i++){
      f.box(k*1.491,.016+i*.381,0,.622,.349,.731,i%2?stone:'#a18d8b')
    }
    f.box(k*1.491,1.895,0,.792,.164,.852,brass)
    lantern(f,k*1.491,1.672,.593,1.47)
    for(let i=0;i<4;i++)f.spire(k*(1.67+i*.173),.001,.181*sin(i*3),.284,1.615-.383*i,'#625983')
  }
  const P=(a,r,z)=>[r*cos(a),2.051+r*sin(a),z]
  for(let j=0;j<11;j++){
    const a=PI*(j+.019)/11,b=PI*(j+.98)/11,col=j===5?brass:j%2?stone:'#dad3c5'
    for(const k of directions){
      const z=k*.353
      f.quad(P(a,1.211,z),P(b,1.211,z),P(b,1.798,z),P(a,1.798,z),col,[0,0,k])
      const r=k===1?1.798:1.211
      f.quad(P(b,r,z),P(a,r,z),P(a,r,-z),P(b,r,-z),col)
    }
  }
  f.jewel(0,3.613,.389,.207,.688,sky,4)
  for(let i=0;i<8;i++)f.box(0,.026,1.62-.46*i,2.021,.051,.313,wood)
  for(const k of directions)f.box(k*.641,.074,0,.123,.053,3.551,brass)
}

function festoon(f,w,c){
  const p=t=>[w*(t-.5),4.261-.86*sin(PI*t),.219*sin(turn*t)]
  for(const k of directions){
    f.spire(k*w*.5,0,0,.09,4.371,wood,.061)
    f.jewel(k*w*.5,4.422,0,.113,.36,light)
    f.spire(k*w*.5,.413,0,.101,.137,brass,.102)
  }
  const n=Math.round(w/.646)
  for(let j=0;j<n;j++){
    const A=p(j/n),B=p((j+1)/n),[x,y,z]=p((j+.5)/n)
    f.rod(A,B,.022,wood)
    if(j%4===2)lantern(f,x,y-.266,z,.802)
    else{
      const col=[c,gilt,mint,berry][j%4]
      f.tri(A,[x,y-.553,z+.113],B,col,[0,.27,.962])
      f.tri([x-.094,y-.049,z+.031],[x,y-.218,z+.065],[x+.094,y-.049,z+.031],shell,[0,.27,.962])
    }
  }
}
function orchardFence(f,length){
  for(const h of [.274,.577])f.box(0,h,0,length,.128,.081,pine)
  for(let j=0;j<=3;j++){
    const x=(j/3-.5)*length
    f.box(x,0,0,.144,.841,.149,wood)
    f.spire(x,.846,0,.164,.127,gilt,0,4)
  }
}

function marketStreet(f){
  const rng=random(281)
  for(const k of directions){
    const g=f.at(k*3.932,4.927,-k*PI/4)
    g.box(0,0,0,1.96,.357,.633,wood)
    for(let i=0;i<3;i++)g.box(0,.047+i*.104,0,2.009,.088,.674,pine)
    for(const s of directions)g.box(s*.786,.016,0,.097,.396,.726,brass)
    for(let i=0;i<15;i++){
      const X=(i-7)*.121,H=.431+.196*rng(),Z=.377*(rng()-.5)
      g.jewel(X,H,Z,.228,.453,i%3?'#439869':'#7db83c',5)
      g.jewel(X,H+.139,Z+.027,.125,.208,[shell,berry,'#ff9ba9',gilt][i%4],5)
      if(i%3===0)ivy(g,X,H,.274,3,rng)
    }
  }
  for(const x of [-14.631,-8.372]){
    orchardFence(f.at(x,-5.419),2.897)
    orchardFence(f.at(x,3.451),2.897)
  }
  for(const x of [-15.997,-7.006]){
    orchardFence(f.at(x,-3.846,PI/2),2.91)
    orchardFence(f.at(x,1.81,PI/2),2.91)
  }
  // A lantern-lit corridor frames the clock over the council hall.
  festoon(f.at(0,-5.313),7.217,mint)
  for(const k of directions){
    festoon(f.at(k*4.914,12.831,PI/2-k*.38),6.921,k<0?berry:mint)
    for(const z of [-8.54,3.926]){
      const g=f.at(k*3.3,z)
      g.spire(0,0,0,.228,.36,stone,.177)
      g.spire(0,.35,0,.108,2.717,wood,.076)
      g.rod([k*.212,3.026,0],[-k*.81,3.026,0],.074,pine)
      g.rod([0,2.464,0],[-k*.49,3.023,0],.052,brass)
      lantern(g,-k*.739,2.633,0,1.323)
    }
  }
}

function observatory(f){
  const teal='#027d80',clay='#ac563e'
  lathe(f,-.02,2.46,[[.33,2.45,clay],[.16,2.28,gilt],[2.61,2.12,'#ffdb92'],
    [.19,2.25,clay],[.11,2.31,gilt],[.15,2.11,teal],[.72,1.93,mint],[.63,1.52,teal],
    [.42,.99,mint],[.29,.39,teal],[.13,0,gilt]],16)
  for(let i=0;i<8;i++){
    const g=f.rotate(i*PI/4)
    if(!i)opening(g,0,.236,2.235,.51,2.29,styles[0],true)
    else {
      g.ring(0,1.97,2.228,.45,.45,clay)
      g.ring(0,1.97,2.249,.38,.38,light)
      g.ring(0,1.97,2.273,.397,.065,gilt,8)
      g.facing(0,1.57,2.286,.044,.78,.041,clay)
    }
    const a=g.rotate(PI/8)
    a.rod([0,.41,2.251],[0,3.19,2.114],.097,clay)
    a.chain([[0,3.4,2.14],[0,4.18,1.953],[0,4.83,1.513],[0,5.27,.969],[0,5.51,.339]],.043,gilt)
  }
  const g=f.rotate(-.89),p=d=>[0,5.87+d*.59,.33+d*.807]
  g.spire(0,5.21,0,.165,.531,wood,.13)
  g.rod(p(-.79),p(1.066),.173,brass,.34,10)
  g.rod(p(.9),p(1.183),.399,gilt,.399,10)
  g.rod(p(1.188),p(1.201),.348,sky,0,10)
  g.rod(p(-.849),p(-.574),.201,teal,.201,10)
}

function lodge(f){
  const snow='#e5f6ff',slate='#46577a'
  f.box(0,.017,0,3.94,2.629,2.99,wood)
  for(let j=0;j<9;j++){
    for(const k of directions){
      const h=.211+j*.284
      f.rod([-2.13,h,1.458*k],[2.13,h,1.458*k],.16,j%2?pine:'#9f5d48',.16,6)
      f.rod([1.926*k,h,-1.66],[1.926*k,h,1.66],.16,j%2?pine:'#9f5d48',.16,6)
    }
  }
  for(const k of directions){
    const g=f.rotate(k>0?0:PI)
    g.tri([-1.976,2.598,1.494],[1.976,2.598,1.494],[0,5.62,1.494],slate,[0,0,1])
    g.ring(0,3.445,1.521,.422,.43,gilt)
    g.ring(0,3.445,1.537,.36,.361,light)
    star(g,0,3.445,1.551,.327)
    g.rod([0,5.821,1.922],[2.486,2.058,1.922],.134,wood)
    g.rod([0,5.821,1.922],[-2.486,2.058,1.922],.134,wood)
    for(const s of directions)opening(g,s*1.248,.919,1.672,.313,1.148,styles[3])
    const roofPoint=(x,z,dy)=>[k*x,5.8-1.5*x+dy,z]
    for(let i=0;i<6;i++){
      const a=.409*i,b=a+.409
      f.quad(roofPoint(a,-2,.147),roofPoint(b,-2,.147),roofPoint(b,2,.147),roofPoint(a,2,.147),i%2?snow:'#ceebfd',[k*.83,.551,0])
    }
    f.rod([k*2.446,2.122,-2],[k*2.446,2.122,2],.131,slate)
    for(let i=0;i<16;i++)f.spire(k*2.449,2.082,-1.849+.241*i,.062,-.21-.198*sin(1.724*i),'#89e0ef',.003,5)
    lantern(f,k*.674,2.058,1.824,1.13)
  }
  opening(f,0,.146,1.72,.461,2.085,styles[3],true)
  f.box(-1.43,3.148,-.81,.561,2.168,.531,stone)
  f.box(-1.43,5.311,-.81,.68,.169,.648,slate)
  f.box(-1.43,5.475,-.81,.701,.111,.67,snow)
}

// Six pieces of the old ferry route. Keep a clear space on the front
// of each inlay so the player can stand between the stone and the camera.
function compass(f,trim){
  const at=(i,r,h=.056)=>[r*sin(turn*i/24),h,r*cos(turn*i/24)]
  lathe(f,.009,1.876,[[.032,1.85,stone],[.006,0,'#725960']],24)
  for(let i=0;i<24;i++){
    f.quad(at(i,1.441),at(i+.93,1.441),at(i+.93,1.788),at(i,1.788),i%3?shell:trim,[0,1,0])
    const R=i%6?.94:1.343
    if(i%3===0){
      f.tri(at(i-1,.39),at(i,R),at(i,0),trim,[0,1,0])
      f.tri(at(i+1,.39),at(i,R),at(i,0),gilt,[0,1,0])
    }
  }
}
function tideBell(f){
  for(const k of directions){
    const g=f.at(k*1.128,0)
    lathe(g,.031,.331,[[.31,.286,stone],[.104,.264,gilt],[2.507,.163,wood],[.121,.212,brass]])
    g.rod([0,2.079,0],[-k*.821,2.973,0],.119,wood)
    g.rod([0,2.767,0],[k*.547,2.767,0],.063,pine)
    lantern(g,k*.448,2.422,0,1.29)
    g.jewel(0,3.307,0,.17,.392,gilt,5)
    for(let j=0;j<7;j++){
      const h=.76+.733*sin(j*2.522)**2,a=k*(1.98+.46*cos(j*2.99)),z=.522*j-.863
      f.spire(a,0,z,.042,h,'#4d8447',.022,5)
      f.ring(a,h,z,.234,.225,'#ffd740',10)
      f.ring(a,h,z+.017,.145,.15,'#853a23',8)
      f.jewel(a+k*.079,h*.56,z,.117,.219,'#83bb42')
    }
  }
  f.box(0,2.943,0,3.13,.271,.542,wood)
  f.box(0,3.154,0,3.366,.071,.61,gilt)
  f.ring(0,2.751,0,.262,.078,brass)
  lathe(f,1.14,.85,[[.088,.821,gilt],[.114,.674,brass],[.194,.572,'#269581'],
    [.067,.56,gilt],[.61,.472,'#227271'],[.117,.456,gilt],[.199,.229,brass],[.104,0,gilt]],20)
  f.rod([0,1.424,0],[0,.448,0],.047,wood)
  f.jewel(0,1.052,0,.167,.34,brass)
  f.jewel(0,.413,0,.087,.227,shine)
  star(f,0,1.844,.553,.303)
}
function conch(f){
  lathe(f,.059,1.068,[[.211,.871,stone],[.484,.588,'#2a818d'],[.083,.852,gilt],[.156,.937,shell],[.021,0,'#62d4dc']])
  // A tapering tube swept around a logarithmic spiral with a flared lip.
  const shellPoint=(t,i,s=1)=>{
    const a=t*PI*3.68+.81,R=.113*Math.exp(t*2.242),r=R*s*(.674+Math.max(0,t-.89)*2.42)
    const v=turn*i/12,w=R+r*cos(v)
    return [w*cos(a),2.088+w*sin(a),r*sin(v)+.396*(1-t)]
  }
  for(let i=0;i<12;i++){
    for(let j=0;j<62;j++){
      const A=k=>shellPoint(j/62,i+k),B=k=>shellPoint((j+1)/62,i+k)
      const col=j%5===0?'#ff856a':i>5?'#ea6984':'#ffcd99'
      f.quad(A(0),B(0),B(1),A(1),col)
    }
    f.quad(shellPoint(1,i),shellPoint(1,i+1),shellPoint(1,i+1,.851),shellPoint(1,i,.851),gilt)
    f.quad(shellPoint(1,i,.851),shellPoint(1,i+1,.851),shellPoint(.944,i+1,.439),shellPoint(.944,i,.439),'#943450')
  }
  for(const k of directions){
    for(let i=0;i<4;i++){
      const u=k*(1.227+.203*i),v=.37-.265*i
      f.jewel(u,.346,v,.178,.757,i%2?'#ff9f81':'#ff6471')
      f.jewel(u,.739,v,.075,.161,sky)
    }
  }
}
function dial(f){
  lathe(f,.044,1.13,[[.231,.972,dark],[.082,.799,gilt],[.479,.581,'#555198'],[.163,.872,brass],[.019,0,'#494279']])
  for(const a of [0,.741,1.57]){
    const g=f.rotate(a)
    g.ring(0,2.367,0,1.523,.062,gilt,32)
    for(let j=0;j<12;j++)g.jewel(sin(turn*j/12)*1.483,2.367+cos(turn*j/12)*1.483,0,.068,.133,shine)
  }
  f.ring(0,2.367,.053,.808,.811,[.77,1.198,1.47],24)
  f.ring(.286,2.54,.072,.718,.721,'#534582',24)
  star(f,.393,2.537,.115,.372)
  star(f,.142,2.791,.114,.117)
  f.jewel(0,4.143,0,.113,.586,sky)
}
function sunbird(f){
  for(const k of directions){
    const g=f.at(k*1.861,0)
    lathe(g,0,.539,[[.29,.533,'#a24d3d'],[.224,.397,gilt],[2.351,.294,'#e68c54'],
      [.122,.311,mint],[.278,.518,gilt],[.124,.511,brass]],8)
    lantern(g,0,2.505,.46,1.414)
    g.rod([0,2.51,0],[-k*.89,3.371,0],.125,brass)
    for(let j=0;j<3;j++){
      const x=k*(.558+.44*j),z=.36-.119*j,h=2.641-j*.452
      g.rod([x,0,z],[x,h,z],.047,wood)
      g.plane([[x,h+.297,z],[x-.194,h,z],[x-.191,h-.626,z],[x,h-.795,z],[x+.191,h-.626,z],[x+.194,h,z]],j%2?berry:'#0d767b')
      for(let n=0;n<5;n++){
        const a=n*turn/5,at=(r,d)=>[x+r*sin(a+d),h-.322+r*cos(a+d),z+.008]
        g.tri(at(.145,0),at(.061,-PI/5),at(.061,PI/5),shine,[0,0,1])
        g.tri(at(0,0),at(.061,-PI/5),at(.061,PI/5),gilt,[0,0,1])
      }
    }
    // Folded, paired flight feathers enclose the glowing solar disc.
    for(let j=0;j<7;j++){
      const base=[k*.38,3.694,.021*j],tip=[k*(1.54+j*.264),3.032+.357*j,-.181]
      const u=k*(1.101+j*.182),y=3.443+.21*j
      f.tri(base,[u,y-.249,.256],tip,j%2?'#df432c':'#ee8c37',[.27*k,.297,.916])
      f.tri(base,tip,[u,y+.062,.256],j%2?'#ffc349':'#ffe09f',[-.24*k,.416,.877])
    }
  }
  f.box(0,3.316,0,4.912,.236,.55,'#216a68')
  f.box(0,3.552,0,4.977,.098,.59,gilt)
  f.ring(0,3.762,.236,.811,.167,gilt,24)
  f.ring(0,3.762,.237,.623,.645,shine,24)
  f.jewel(0,2.938,.344,.177,.497,sky)
  for(let i=-3;i<=3;i++)f.jewel(1.069*sin(i*.325),3.76+1.069*cos(i*.325),.161,.09,.376,light)
}
function harp(f){
  const lights=[[.32,1.31,1.146],[.517,1.17,1.422],[1.028,.831,1.392]]
  lathe(f,.057,1.535,[[.197,1.491,'#445a8d'],[.109,1.396,'#9ad1ec'],[.017,0,'#e2edff']])
  const bridge=u=>[u,3.346+.593*sin(u*2.419),-.056+.122*u]
  for(const k of directions){
    const limb=[[k*.46,.332,0],[k*1.175,.764,0],[k*1.584,1.915,0],[k*1.446,2.678,0],bridge(k*1.293)]
    f.chain(limb,.175,'#4278a0',6)
    f.chain(limb.map(([u,y,z])=>[u,y,z+.145]),.054,gilt)
    for(let i=0;i<4;i++){
      const p=[k*(1.682+.191*i),2.299+.443*i,.011]
      f.rod(limb[2],p,.076,'#98f1ff',.028)
      f.jewel(...p,.067,.317,lights[i%3])
    }
  }
  f.chain(Array.from({length:23},(_,i)=>bridge((i-11)*.12)),.116,gilt,5)
  for(let i=-5;i<=5;i++){
    const u=.207*i,[x,y,z]=bridge(u),base=.367+.358*u*u,glow=lights[(i+6)%3]
    f.rod([u,base,0],[x,y,z],.023,glow)
    f.jewel(u,base+.043,0,.083,.166,gilt)
    f.jewel(u,y+.267,z,.078,.594,glow)
  }
}
const monuments={
  relic_harbor:[tideBell,mint],relic_bloom:[null,berry],relic_shoal:[conch,'#ff775b'],
  relic_mist:[dial,'#927ace'],relic_sun:[sunbird,'#e17532'],relic_frost:[harp,'#76cfe9']
}

// From the ferry, colored glass marks the branch paths to each supply.
// A line of smaller lanterns picks up the same color on the far ridge.
const waylights={
  sun:[[-9,14.72],[-13.36,9],[-18.42,5],[-10.96,-14],[-8.41,-20],[9,12.9],[17.42,10.28],[19.73,-4],[16.18,-16.87],[8.75,-20.16]],
  frost:[[-7.03,12.75],[-16.71,6.93],[-12.33,-9.14],[-14.51,-21.95],[-7.86,-21.39],[12.19,16.54],[16.23,3.06],[12.969,-8.721],[7.29,-18.157],[1.079,-24.278]]
}
function traillight(f,zone){
  const frost=zone==='frost',c=frost?'#446598':'#ae5749'
  lathe(f,-.021,.254,[[.265,.21,stone],[.071,.212,gilt],[1.544,.081,c],[.114,.159,brass],[.11,.164,c],[.187,.01,frost?'#e5fffa':gilt]],6)
  f.rod([-.716,1.825,0],[.314,1.825,0],.074,wood)
  f.rod([0,1.463,0],[-.461,1.836,0],.049,brass)
  lantern(f,-.545,1.41,0,1.399)
  f.tri([0,1.117,.022],[.513,1.114,.024],[.374,.479,.227],frost?'#1cc9c6':'#ff8530',[.018,.122,.99])
}

// Each building is a separate batch. A camera passing behind the mill can
// hide its facade without taking neighboring plots and village props with it.
export function harbor(add,zone){
  for(const [i,[x,z,r,kind]] of (buildings[zone]||[]).entries()){
    const style={home:0,hall:3,cafe:1,smith:2,mill:0,barn:1,tower:2,lighthouse:1,stall:3}[kind]??(i%4)
    const c=styles[style],heading=kind==='villa'?Math.atan2(-x,1-z):0
    add(b=>{
      const f=frame(b,x,z,heading),rng=random(72+i*941)
      if(kind==='fountain')fountain(f)
      else if(kind==='observatory')observatory(f)
      else if(kind==='lodge')lodge(f)
      else if(kind==='mill')mill(f,c)
      else if(kind==='tower'||kind==='lighthouse')beacon(f,kind==='tower',c)
      else if(kind==='stall')fishmonger(f,c,rng)
      else cottage(f,r,kind,c,rng)
    },x,z,r,kind==='fountain'?'harbor':'roof')
    if(kind==='mill')add(b=>sails(frame(b,0,0),c),x,z+2.687,4.411,'windmill',5.72)
  }
  for(const {id,x,y,zone:place} of harvestSites){
    if(place!==zone||!monuments[id])continue
    const [build,color]=monuments[id]
    add(b=>{
      const f=frame(b,x,y)
      compass(f,color)
      if(build)build(f.at(0,-1.074))
    },x,y,4,'harbor')
  }
  if(waylights[zone]){
    add(b=>festoon(frame(b,zone==='sun'?0:-.58,17.757),6.267,zone==='sun'?berry:mint),0,17.757,5,'harbor')
    for(const [x,z] of waylights[zone])add(b=>traillight(frame(b,x,z,x<0?PI:0),zone),x,z,2,'harbor')
  }
  if(zone!=='harbor')return
  add(b=>marketStreet(frame(b,0,0)),-4,3,19,'harbor')
  for(const {id,x,y} of [...harvestSites,...trailheads]){
    const prop={well:oldWell,basket:shipping,expedition}[id]
    if(prop)add(b=>prop(frame(b,x,y),random(417)),x,y,3,'harbor')
  }
}
