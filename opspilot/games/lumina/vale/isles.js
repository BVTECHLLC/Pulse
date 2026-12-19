// Honeybell and the outer islands. All meshes use the realm's metre grid.
// Static batches are built once per island. Only the wake, wildlife and foam
// stream per frame, with the boat itself on its own reusable model matrix.
import {C, random, normalize, cross, sub} from './geometry.js'
import {worldMaps as islands, buildings, islandPoints} from './archipelago.js'

const {sin, cos, abs, min, max, PI, floor, hypot}=Math
const tau=2*PI, up=[0,1,0], gold='#e4ad52', flame=[1.34,1.055,.59]
const palettes={
 harbor:{grass:['#498762','#bbce63'],bloom:['#fff8bf','#ff9862','#dea1ff'],leaf:['#26745a','#649c44','#a6c94d'],trim:'#176476',seed:1452},
 bloom:{grass:['#5d9971','#c9d168'],bloom:['#fff4e1','#ff87b6','#ffb4c5'],leaf:['#be507f','#e989a0','#ffcec0'],trim:'#aa4669',seed:9437},
 shoal:{grass:['#5fac8f','#cdda79'],bloom:['#fff0a3','#ff8668','#fff8dc'],leaf:['#1e887c','#45af7b','#c0d963'],trim:'#158f8d',seed:3284},
 mist:{grass:['#3d7c75','#839b9c'],bloom:['#88efff','#d7a6ff','#9eb5ff'],leaf:['#25495a','#227678','#79bfa2'],trim:'#604785',seed:347},
 sun:{grass:['#829641','#efd37b'],bloom:['#f95541','#ffc635','#fff1a5'],leaf:['#195f55','#4d9b53','#aad342'],trim:'#da641f',seed:7193},
 frost:{grass:['#93becf','#e4eff9'],bloom:['#79ffd9','#a795f3','#fff9e6'],leaf:['#344d71','#337d8d','#daedff'],trim:'#425fa6',seed:1638}
}
palettes.willow={...palettes.bloom,seed:7455}
palettes.brass={...palettes.sun,seed:1784}
palettes.dusk={...palettes.mist,seed:3764}
const choose=(r,a)=>a[floor(r()*a.length)]
const clip=x=>min(1,max(0,x))
function tint(c,k){return C(c).map(a=>min(1,a*k))}
function blend(a,b,t){const q=C(b),f=clip(t);return C(a).map((p,i)=>p+(q[i]-p)*f)}
const ellipse=(x,y,z,w,d,a)=>[x+w*cos(a),y,z+d*sin(a)]
function spar(b,p,q,w,col,n=4,w2=w){
 const v=normalize(sub(q,p)),i=normalize(cross(v,abs(v[1])<.95?up:[1,0,0])),j=cross(v,i)
 const at=(o,h,k)=>o.map((s,t)=>s+h*(i[t]*cos(tau*k/n)+j[t]*sin(tau*k/n)))
 for(let k=0;k<n;k++)b.quad(at(p,w,k),at(p,w,k+1),at(q,w2,k+1),at(q,w2,k),col)
}
function lamp(b,x,y,z,s=1){
 b.cone(x,y,z,.105*s,.09*s,'#583546',6,.153*s)
 b.cone(x,y+.09*s,z,.131*s,.297*s,flame,6,.147*s)
 b.cone(x,y+.388*s,z,.186*s,.122*s,'#31545d',6,.063*s)
 b.cone(x,y+.51*s,z,.064*s,.08*s,gold,6,.011*s)
 for(let k=0;k<4;k++)b.box(x+cos(k*PI/2)*.131*s,y+.08*s,z+sin(k*PI/2)*.131*s,.031*s,.32*s,.031*s,'#92633d')
}
function deckCask(b,x,y,z,s=1){
 b.cone(x,y,z,.235*s,.33*s,'#95543a',9,.282*s)
 b.cone(x,y+.33*s,z,.282*s,.33*s,'#aa6540',9,.232*s)
 b.disc(x,y+.661*s,z,.236*s,'#cd9055',9)
 for(const h of [.066,.53])b.cone(x,y+h*s,z,.264*s,.061*s,'#47505b',9,.264*s)
}

// A curved clinker hull with rails, inlaid sails, rigging and running lights.
// The deck's clear forward region is also the hero's travel pose anchor.
export function tideCutter(b,zone){
 const trim=palettes[zone].trim, keel='#3f3543', brass='#ffca66'
 const ribs=[[-2.82,.62,.20],[-2.46,.95,.082],[-1.67,1.14,.043],[-.52,1.2,0],[.73,1.14,.01],[1.48,1.02,.037],[2.18,.75,.08],[2.74,.35,.19],[3.1,.014,.36]]
 const strakes=[[-.55,.39,keel],[-.141,.82,trim],[.002,.942,'#ffe3af'],[.11,.985,trim],[.245,1,brass],[.304,1,keel],[.398,1.032,gold],[.446,1.045,'#a95c3c'],[.46,.9,'#714643']]
 for(const side of [-1,1]){
   for(let i=0;i<ribs.length-1;i++){
     const at=(u,v)=>{
       const [z,w,h]=ribs[u],[y,m]=strakes[v]
       return [w*side*m,y+max(0,h*(.52+y)),z]
     }
     for(let j=0;j<strakes.length-1;j++){
       const v=[at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j)]
       if(side<0)v.reverse()
       b.quad(...v,strakes[j][2])
     }
     const point=(u,k)=>[side*ribs[u][1]*k,.32,ribs[u][0]]
     for(let j=0;j<4;j++)b.quad(point(i,j/4),point(i+1,j/4),point(i+1,(j+1)/4),point(i,(j+1)/4),['#ce935f','#b97c4d','#c58856','#ba704d'][j],up)
     const p=(u,h)=>[side*ribs[u][1]*.973,.413+ribs[u][2]+h,ribs[u][0]]
     if(i!==3&&i!==4){
       spar(b,p(i,.19),p(i+1,.19),.037,brass)
       spar(b,p(i,.01),p(i,.21),.048,'#814437')
     }
   }
   for(const j of [1,5]){
     const [x,y,z]=[side*ribs[j][1],.45+ribs[j][2],ribs[j][0]]
     b.cone(x,y,z,.068,.271,trim,6,.064)
     lamp(b,x,y+.26,z,.68)
   }
   // Bow ornament, with a pair of raised wings.
   for(let k=0;k<3;k++)b.tri([0,.62,3.1],[side*(.15+k*.056),1.27-.085*k,2.72-.09*k],[side*.19,.71,2.81],brass,[side*.6,.6,.4])
   // A stay on each side of the mast. Keep the forward deck clear.
   spar(b,[0,4.79,-.2],[side*1.08,.48,-1.67],.011,'#65433b')
 }
 b.box(0,-.32,-2.82,1.22,.9,.071,trim)
 b.box(0,.566,-2.82,1.3,.08,.147,brass)
 b.box(0,.427,-2.11,1.87,.076,.36,'#875034')
 b.box(0,.32,.37,1.72,.103,.28,'#96553d')
 deckCask(b,.45,.32,-1.26,.91)
 deckCask(b,-.48,.32,-1.54,.78)
 b.box(-.56,.32,-.82,.442,.372,.463,'#cf8650')
 for(const z of [-.95,-.69])b.box(-.56,.684,z,.482,.03,.074,keel)
 b.cone(0,.32,-.2,.109,4.85,'#834835',8,.049)
 for(const y of [.47,.88,1.12,4.61,4.9])b.cone(0,y,-.2,y<2?.132:.081,.071,gold,7,y<2?.132:.081)
 b.sphere(0,5.182,-.2,.084,flame,4,6)
 // Map embroidery to the wind-filled surface so it follows the canvas.
 const sail=(u,v,k=0)=>[.027+.42*sin(.89*PI*u)*sin(PI*v)-(.49-.29*v)*u+.049*sin(u*16)*u*(1-v)+k,
   1.04+3.469*v+.177*u-.11*sin(PI*u),-.21-(2.571-1.79*v)*u-.115*sin(v*PI)*u]
 const normal=(u,v)=>normalize(cross(sub(sail(u+.001,v),sail(u-.001,v)),sub(sail(u,v+.001),sail(u,v-.001))))
 for(let i=0;i<20;i++)for(let j=0;j<24;j++){
   const a=i/20,c=(i+1)/20,d=j/24,e=(j+1)/24
   const col=i===0||i===19||j===0||j===22?trim:j===1||j===23?brass:j<5&&i%4<2?'#d99c51':(i>>2)%2?'#f1deb0':'#fff1ce'
   const n=normal(a,d),m=normal(c,e)
   b.smooth(sail(a,d),sail(c,d),sail(c,e),col,n,normal(c,d),m)
   b.smooth(sail(a,d),sail(c,e),sail(a,e),col,n,m,normal(a,e))
 }
 for(const v of [0,1])spar(b,sail(0,v),sail(1,v),.034,'#a5683c',6)
 for(const side of [-1,1]){
   const compass=(i,r)=>sail(.48+sin(tau*i/32)*r,.46+cos(tau*i/32)*r*.61,side*.019)
   for(let i=0;i<32;i++){
     b.quad(compass(i,.227),compass(i,.246),compass(i+1,.246),compass(i+1,.227),gold,[1,0,0])
     if(i%2)continue
     const ray=(i,v)=>compass(i,v*(i%4?.105:i%8?.176:.325))
     for(let j=0;j<5;j++){
       const l=j/5,q=(j+1)/5
       b.quad(ray(i,l),ray(i,q),ray(i+2,q),ray(i+2,l),i%4?trim:'#409896',[1,0,0])
     }
   }
 }
 // Rudder pennant and mast streamers.
 for(const h of [4.95,4.77]){
   const tip=h>4.9?1.37:.81
   b.quad([0,h,-.2],[0,h+.162,-.2],[.08,h+.15,-.71],[.08,h-.03,-.71],h>4.9?trim:gold)
   b.tri([.08,h+.15,-.71],[.08,h-.03,-.71],[.065,h+.125,-.2-tip],h>4.9?trim:gold)
 }
}
export function voyage(zone,t,sailing=0){
 const f=clip(sailing), k=f*f*(3-2*f)
 return [3.15+6*k*k,-.009+.036*sin(t*1.73)+.038*sin(t*2.8)*sin(PI*f),25.4+17*k,.51*k]
}


// Half-width followed by a polyline in map coordinates. The painted shoulders
// and the placement exclusion masks query the same curves.
const paths={
 harbor:[
   [1.68,[0,-11],[0,21]],[1.35,[-5.1,1],[20,1],[23,1.3],[25,2]],
   [1.05,[-32,-4.5],[-25,-6.9],[-19,-5.8],[-12,-7.3],[-5,-6.4],[0,-7],[12,-6],[23,-6],[28,-5.2]],
   [.95,[-5,-6.4],[-5.4,1],[-6,3.4],[-15,3.2],[-23,6],[-28,6.5]],
   [.83,[-19,-5.8],[-18,1],[-18,4],[-16,9],[-17,17],[-24,18],[-27,18]],
   [.93,[0,15],[-8,15.3],[-17,17]],
   [.94,[0,13.7],[8,14.6],[15,14],[19,14.7],[22,19.7],[24,20]],
   [.77,[8,14.6],[7,20]],[1,[12,-6],[10,1],[10,7],[8,14.6]],
   [.97,[23,-6],[21,1],[20,7],[19,14.7]],
   [.92,[-26,-6.4],[-26,-13.5],[-16,-18],[-7,-19],[3,-24],[13,-22],[18,-21],[31,-16],[28,-5.2],[30,3],[28,11],[21,16]],
   [.86,[-7,-19],[-6,-12],[-5,-6.4]],[.86,[13,-22],[7,-14],[8,-7]],
   [.86,[-28,6.5],[-32,9],[-34,14],[-31,17],[-27,18]]
 ],
 bloom:[[1.25,[0,21],[.48,16],[-1,8],[0,1],[-2,-3],[-8,-4]],
   [.86,[-8,-4],[-13,1],[-12,8],[-6,10],[-1,8]],[.84,[-2,-3],[5,-6],[9,-7],[12,-4],[10,1],[5,6],[-1,8]],
   [.88,[-13,1],[-15,-5],[-13,-12],[-5,-14],[2,-15],[4,-11],[5,-6]]],
 shoal:[[1.25,[0,21],[0,14],[2,10],[.6,6],[4,1],[9,-4]],
   [.8,[.6,6],[-7,3.8],[-11,4],[-9,8],[-3,11],[0,14]],[.78,[6,18],[0,18]],
   [.82,[-11,4],[-15,2],[-15,-6],[-8,-12],[-3,-9],[4,1]]],
 mist:[[1.25,[0,21],[2,13],[-.4,8],[0,3],[-3,-1],[-8,-5]],
   [.8,[-8,-5],[-12,1],[-10,8],[-6,9],[-.4,8],[6,5],[9,4],[13,-3],[11,-9],[4,-9],[-3,-1]],
   [.81,[-3,-1],[-2,-8],[-4,-12],[0,-17],[6,-15],[11,-9]]],
 sun:[
   [1.46,[0,21],[0,14],[-2,9],[0,1],[2,-5],[0,-12],[-2,-18],[0,-25]],
   [.93,[0,14],[-9,13],[-14,10],[-15,3],[-21,0],[-24,-5],[-20,-9],[-15,-10],[-9,-15],[-10,-21],[0,-25]],
   [1.03,[0,14],[10,11],[16,9],[21,3],[20,-3],[16,-7],[19,-12],[17,-18],[9,-22],[0,-25]],
   [.88,[-15,3],[-7,1],[0,1],[9,-2],[16,-7]],[.82,[-15,-10],[-9,-9],[0,-12],[8,-15],[17,-18]],
   [.82,[21,3],[27,-2],[28,-10],[24,-11],[19,-12]]],
 frost:[
   [1.34,[0,21],[-1,16],[0,10],[2,3],[-1,-5],[1,-12],[5,-19],[5,-28]],
   [.96,[0,10],[-8,11],[-15,7],[-14,1],[-10,-5],[-16,-12],[-22,-16],[-16,-22],[-8,-23],[5,-28]],
   [.91,[-1,16],[6,16],[12,15],[18,7],[13,2],[17,-5],[11,-10],[10,-18],[5,-19]],
   [.82,[-14,1],[-7,-1],[2,3],[8,5],[13,2]],[.93,[-16,-12],[-9,-11],[1,-12],[11,-10]],
   [.82,[17,-5],[24,-10],[22,-20],[18,-26],[5,-28]]]
}
for(const id of ["willow","brass","dusk"])paths[id]=[
 [1.82,[0,21],[0,-60]],[1.17,[-45,2],[45,2]],[1.06,[-18,-15],[18,-15]],
 [.93,[-14,-29],[14,-29]],[1.16,[-45,2],[-43,-18],[-33,-39],[-13,-49],[13,-49],[33,-39],[43,-18],[45,2]],
 [.87,[-43,-18],[-18,-15]],[.87,[18,-15],[43,-18]]
]
const trails=Object.fromEntries(Object.entries(paths).map(([name,lines])=>[name,lines.flatMap(([,p,...q],j)=>q.map(([x,z],i)=>{
 const [a,c]=i?q[i-1]:p,h=x-a,d=z-c
 return {a,c,h,d,w:lines[j][0],k:1/(h*h+d*d)}
}))]))
function margin(zone,x,z){
 let m=zone==='harbor'?Math.sqrt(x*x+(z-1)**2)-4.72:100
 for(const {a,c,h,d,w,k} of trails[zone]){
   const u=x-a,v=z-c,t=clip((u*h+v*d)*k),l=u-h*t,s=v-d*t
   m=min(m,Math.sqrt(l*l+s*s)-w)
 }
 return m
}
const onFarm=(zone,x,z)=>zone==='harbor'&&x>=-16.5&&x<=-6.5&&z>=-5.7&&z<=1.85
function plotColor(zone,x,z){
 const p=palettes[zone], mist=zone==='mist',beach=zone==='shoal'
 const pulse=.522+.22*sin(.277*x+.4*z)+.22*cos(.49*x-.18*z)+.079*sin(1.77*z+x)
 let base=blend(...p.grass,pulse)
 if(zone==='sun')base=blend(base,'#f3aa58',clip((abs(x)-13)*.068)+.33*cos(.286*x+.207*z))
 if(zone!=='frost'&&(beach||z>16))base=blend(base,'#efcd90',(beach?.22:.051)*(z-15)+.2*sin(.92*x)+pulse*.4)
 const soil=zone==='frost'?['#6b819f','#8cadd0']:zone==='sun'?['#bf7643','#ffdaa0']:mist?['#998881','#d8b7a0']:['#b58a5d','#ffdc9d']
 const dirt=blend(...soil,.487+.19*cos(x*.6+z*.4))
 let lane=margin(zone,x,z)
 if(onFarm(zone,x,z))lane=min(lane,.58)
 return blend(dirt,base,lane*1.29+.49+.21*sin(1.54*x+1.63*z)+.098*cos(z*2.64+x*.881))
}
function meadow(b,zone,x,z,w,d,r){
 const rows=Math.ceil(d/.908),cols=Math.ceil(w/.908)
 const vertices=[]
 for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
   const u=x+w*i/cols,v=z+d*j/rows
   vertices.push({p:[u,0,v],color:plotColor(zone,u,v)})
 }
 const face=(a,c,e)=>b.paint(a.p,c.p,e.p,a.color,c.color,e.color,up)
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=i*(rows+1)+j,a=vertices[k],c=vertices[k+rows+1],e=vertices[k+1],f=vertices[k+rows+2]
   if((i+j)%2){face(a,e,f);face(a,f,c)}else{face(a,e,c);face(c,e,f)}
 }
 // Scattered paving, visible from above with broken edges and warm highlights.
 for(let j=0;j<d*w*1.92;j++){
   const X=x+w*r(),Z=z+d*r()
   if(zone==='harbor'&&hypot(X,Z-1)<4.86)continue
   if(onFarm(zone,X,Z)||margin(zone,X,Z)>.21)continue
   const u=.048+r()*.211,v=.033+r()*.123,Y=.009+.003*r()
   const p=(a,c)=>[X+u*(a+.16*c),Y,Z+v*c]
   const tone=choose(r,zone==='frost'?['#71b7cd','#97b5db','#dff9ff']:zone==='mist'?['#708090','#9b90a1','#dfcab0']:['#c5986b','#e8c696','#f4d098','#c29972'])
   b.quad(p(-.93,-.74),p(-.77,.71),p(.81,.92),p(1,-.98),tone,up)
 }
}
function plaza(b){
 const r=random(771),n=48,at=(i,u,h=.014)=>ellipse(0,h,1,u,u,i*tau/n)
 b.disc(0,.006,1,4.85,'#957463',n)
 for(let i=0;i<n;i++){
   for(let j=0;j<7;j++){
     const v=1.23+j*.482,k=i+(j%2)*.5
     b.quad(at(k,v),at(k,v+.452),at(k+.963,v+.452),at(k+.963,v),choose(r,['#dcb389','#efc798','#e9bf8a','#d5a782','#eac393']),up)
   }
   for(const w of [1.792,3.05,4.63])b.quad(at(i,w,.017),at(i,w+.051,.017),at(i+1,w+.051,.017),at(i+1,w,.017),gold,up)
   if(i%3===0){
     const k=i%6===0?4.56:3.95,a=at(i,k,.019),l=at(i-.92,2.975,.019),c=at(i+.92,2.975,.019),d=at(i,2.12,.019)
     b.tri(a,l,d,'#5a7971',up);b.tri(a,d,c,'#84a59a',up)
   }
   b.quad(at(i,4.716),at(i,4.942),at(i+.945,4.942),at(i+.945,4.716),i%2?'#b39378':'#e0b788',up)
 }
}

function seedBorder(b){
 const r=random(9173),p=palettes.harbor
 // Leave each gate clear. Broad clusters of color help frame the farm lane.
 for(const [x,z,ax,az] of [[-6.706,1.99,0,1.31],[-6.706,-3.96,0,1.34],[-8.51,3.749,1.37,0],[-14.678,3.749,1.32,0],[-8.48,-5.77,1.35,0],[-14.625,-5.77,1.35,0]]){
   for(let i=0;i<22;i++){
     const d=(i-10.5)/11,u=x+d*ax+(r()-.5)*.42,v=z+d*az+(r()-.5)*.42
     const h=.26+.17*r(),U=cos(i)*.13,V=sin(i)*.13
     for(let j=-1;j<=1;j+=2)b.tri([u,0,v],[u+j*U,h*.79,v+j*V],[u+.122,h*.47,v-.096],i%2?'#8bbc51':'#429154',up)
     daisy(b,u,v,h,.103+.051*r(),p.bloom[(i+floor((z+7)*3))%3])
   }
 }
}

// Layered, slightly offset foliage clumps keep leafy trees organic from
// overhead. Green undersides and gold-tipped volumes share one silhouette.
function cloud(b,x,y,z,w,h,d,color,r,n=5){
 const step=tau/n,phi=r()*tau,peak=[x+.2*w*(r()-.5),y+h,z+.24*d*(r()-.5)]
 const ring=[],rim=[]
 for(let j=0;j<n;j++){
   const a=j*step+phi,u=.81+r()*.25,v=.61+r()*.22
   ring.push(ellipse(x,y-h*(.16+r()*.34),z,u*w,u*d,a))
   rim.push(ellipse(x,y+h*(.31+r()*.36),z,v*w,v*d,a+.41*step))
 }
 const light=tint(color,1.065),shade=tint(color,.752),foot=[x,y-h,z]
 for(let j=0;j<n;j++){
   const k=(j+1)%n
   b.tri(ring[j],rim[j],ring[k],tint(color,.926+r()*.12))
   b.tri(ring[k],rim[j],rim[k],color)
   b.tri(rim[j],peak,rim[k],light)
   b.tri(ring[j],ring[k],foot,shade)
 }
}
function canopy(b,x,y,z,h,p,r,fruit=false){
 const trunk='#764534'
 b.cone(x,y,z,.048*h,.68*h,trunk,6,.021*h)
 for(let j=0;j<5;j++){
   const a=2.405*j+r()*.33,s=h*(.137+r()*.098),u=x+cos(a)*s,v=z+sin(a)*s
   const k=y+h*(.533+j*.074),w=h*(.177+r()*.062)
   if(j<3)spar(b,[x,y+.28*h,z],[u,k,v],.031*h,trunk,4,.014*h)
   cloud(b,u,k,v,w,h*(.137+r()*.062),w*.98,j<2?p[0]:p[1],r)
   if(j===0||j===2||j===3){
     const e=u+cos(a)*.083*h,f=v+sin(a)*.083*h
     cloud(b,e,k+.057*h,f,w*.727,.093*h,w*.72,j<2?p[1]:p[2],r,4)
   }
   for(let i=0;i<5;i++){
     const t=a+(r()-.5)*2.31,U=u+cos(t)*w*.86,V=v+sin(t)*w*.86,H=k+h*(r()-.34)*.23
     b.tri([U-.043,H,V],[U+.06,H+.012,V+.034],[U+.01,H+.14,V-.014],p[2],up)
     if(fruit&&i%3===0)b.sphere(U,H-.106,V,fruit===true?.079:.132,fruit===true?'#eb4545':fruit,3,5)
   }
 }
 cloud(b,x,y+.88*h,z,.228*h,.161*h,.21*h,p[2],r,6)
}
function pine(b,x,y,z,h,p){
 b.cone(x,y,z,h*.051,h*.77,'#644041',5,.017*h)
 for(let j=0;j<4;j++){
   const v=y+h*(.19+j*.153),width=h*(.235-.033*j),n=14
   const pt=i=>ellipse(x,v+(i%2)*.067*h,z,width*(i%2?.751:1),width*(i%2?.751:1),i*tau/n+j)
   for(let i=0;i<n;i++)b.tri(pt(i),[x,v+h*.38,z],pt(i+1),p[j===3?2:j?1:0])
 }
}
function silverFir(b,x,y,z,h,p){
 // Broken skirts of needles beneath a second, smaller snowy cone.
 b.cone(x,y,z,h*.055,h*.73,'#5d485c',6,.018*h)
 for(let j=0;j<4;j++){
   const Y=y+h*(.17+j*.161),R=h*(.263-j*.041),tip=[x,Y+h*.36,z]
   const point=(i,s)=>ellipse(x,Y+h*(.36*(1-s)+(i%2)*.063*s),z,
     R*(i%2?.77:1)*s,R*(i%2?.77:1)*s,i*PI/6+j)
   for(let i=0;i<12;i++){
     const k=point(i,.731),q=point(i+1,.731)
     b.quad(point(i,1),k,q,point(i+1,1),p[j>1?1:0])
     b.tri(k,tip,q,i%2?p[2]:'#b7d7e9')
   }
 }
}
function succulent(b,x,z,h){
 const jade='#3a8d66',crown='#81b550'
 b.cone(x,0,z,h*.138,h*.9,jade,7,h*.127)
 b.cone(x,h*.9,z,h*.127,h*.111,crown,7)
 for(const k of [-1,1]){
   const y=h*(k<0?.27:.49),u=x+k*h*.28
   spar(b,[x,y,z],[u,y+h*.11,z],.085*h,jade,5)
   b.cone(u,y+.05*h,z,.084*h,.267*h,jade,6,.084*h)
   b.cone(u,y+.317*h,z,.084*h,.071*h,crown,6)
   daisy(b,u,z,y+.402*h,.084*h,k<0?'#ff604c':'#ffbc32',false)
 }
}
function palm(b,x,y,z,h,p,r){
 const tip=[x+h*.146,y+h*.86,z-h*.08],mid=[x,y+h*.4,z]
 spar(b,[x,y,z],mid,.055*h,'#89604a',6,.041*h)
 spar(b,mid,tip,.041*h,'#9d714f',6,.031*h)
 for(let j=0;j<10;j++){
   const a=2.398*j,w=h*(.287+.21*r()),rise=h*(.066+r()*.19)
   const at=(u,v)=>[tip[0]+w*(cos(a)*u+sin(a)*v),tip[1]+4*rise*u*(1-u)-u*h*.104-w*abs(v)*.48,tip[2]+w*(sin(a)*u-cos(a)*v)]
   for(let k=0;k<5;k++)for(const side of [-1,1]){
     const u=k/5,v=u+.19
     b.quad(at(u,0),at(v,0),at(v+.021,.139*side*sin(v*PI)),at(u+.09,.23*side*sin(u*PI)),p[(j%2)+(side>0?1:0)],up)
   }
 }
}
function daisy(b,x,z,h,w,col,stem=true){
 if(stem)b.tri([x-.013,-.01,z],[x+.015,-.01,z],[x,h,z],'#498149',up)
 for(let i=0;i<5;i++){
   const a=i*tau/5
   b.tri([x,h,z],ellipse(x,h+w*.24,z,w,w,a-.505),ellipse(x,h+w*.46,z,w,w,a+.504),col,up)
 }
 b.tri([x-.036,h+.012,z],[x+.037,h+.015,z-.025],[x,h+.068,z+.041],'#fbc850',up)
}
function undergrowth(b,zone,x,z,w,d,r){
 const p=palettes[zone]
 for(let j=0;j<w*d*1.84;j++){
   const X=x+w*r(),Z=z+d*r(),patch=sin(.73*X-.37*Z)+cos(Z*1.32+.64*X)
   if(onFarm(zone,X,Z)||patch<-.96||margin(zone,X,Z)<.067+r()*.26||Z>19.62||(zone==='shoal'&&Z>14))continue
   const col=blend(...p.grass,.24+r()*.74),h=.047+r()*.184+.048*patch
   for(let k=0;k<3;k++){
     const a=k*2.347+r()*.537,u=cos(a)*h*.26,v=sin(a)*h*.26
     b.tri([X-u,-.01,Z-v],[X+u,-.01,Z+v],[X+2*v,h*(.58+r()*.531),Z-2*u],col,up)
   }
   if(patch>.81&&r()<.48)daisy(b,X,Z,h*1.43,.061+r()*.078,p.bloom[patch>1.47?0:X>0?1:2])
 }
}


function dock(b,zone){
 const r=random(667),stripe=palettes[zone].trim
 b.box(0,-.135,25,3.31,.084,8.61,'#603d40')
 for(let j=0;j<29;j++){
   const z=20.846+j*.294
   b.box(0,-.071,z,3.41+.052*r(),.09,.286,choose(r,['#be8058','#c28959','#b27652','#d99d66']))
   for(const k of [-1,1]){
     b.disc(k*1.363,.023,z,.03,'#79564d',5)
     const w=.13+.62*r(),x=k*.71*r(),d=z+.07-.14*r()
     b.tri([x-w,.021,d],[x+w,.021,d+.012],[x,.021,d+.047],'#aa6f4d',up)
   }
 }
 for(const k of [-1,1]){
   b.box(k*1.43,-.288,25,.32,.17,8.51,'#69423e')
   for(let i=0;i<5;i++){
     const x=k*1.603,z=21.26+i*1.96
     b.cone(x,-.621,z,.167,1.062,'#7d5041',8,.128)
     b.disc(x,.444,z,.128,'#cc8550',8)
     for(let q=0;q<3;q++)b.cone(x,.214+.049*q,z,.146,.044,q===1?stripe:'#f3be6a',8,.146)
     if(!i){
       b.cone(x,.441,z,.104,1.534,stripe,7,.093)
       b.cone(x,1.858,z,.129,.146,gold,7,.132)
       lamp(b,x,2,z,1.28)
       b.quad([x,1.951,z],[x,1.196,z],[x+.446*k,1.062,z],[x+.446*k,1.951,z],stripe,[0,0,1])
       b.tri([x+.061*k,1.804,z+.01],[x+.39*k,1.804,z+.01],[x+.228*k,1.333,z+.01],gold,[0,0,1])
     }
     if(i<4&&(k===-1||!i)){
       const rope=a=>[x,.261-.36*a*(1-a),z+1.96*a]
       for(let j=0;j<5;j++)spar(b,rope(j/5),rope((j+1)/5),.027,'#cb985a')
     }
   }
 }
 for(const k of [-1,1])for(let j=0;j<6;j++){
   const x=k*(2.28+j*1.04)
   b.box(x,-.595,21.19,1.015,.607,.411,choose(r,['#b08573','#ac8170','#b88e77']))
   b.box(x,.012,21.19,1.02,.033,.439,'#e4bf95')
 }
 deckCask(b,-2.54,.013,20.5)
 deckCask(b,-3.17,.013,20.73,.79)
 b.box(2.54,.012,20.65,.81,.724,.66,'#a86b40')
 for(const h of [.04,.629])b.box(2.54,h,20.65,.84,.09,.699,'#78413c')
}
function perimeter(zone){
 const [l,t,q]=islands[zone].bounds,src=[],r=random(palettes[zone].seed)
 for(const [x,z,w,d] of [[l,t,q-l,0],[q,t,0,21-t],[q,21,l-q,0],[l,21,0,t-21]]){
   const n=abs(w+d)
   for(let i=0;i<n;i++){
     const X=x+i*w/n,Z=z+i*d/n,ax=X/q,az=(2*Z-t-21)/(21-t)
     const pier=clip((abs(X)-8)*.5)+clip(21-Z),k=.33+min(1,pier)*(.45+r()*.714+.42*cos(.7*X+.4*Z))
     const lift=Z<0?(r()*.83+.61)*max(0,az*az-.26):0
     src.push([[X,0,Z],[X+ax*k*.5,lift-.053,Z+az*k*.5],[X+ax*k,-.178,Z+az*k],[X+ax*(k+.53),-.716,Z+az*(k+.53)]])
   }
 }
 return src
}
function shore(b,zone){
 const pts=perimeter(zone),r=random(palettes[zone].seed),pal=palettes[zone]
 for(let i=0;i<pts.length;i++){
   const a=pts[i],c=pts[(i+1)%pts.length],[x,,z]=a[0]
   for(let j=0;j<3;j++){
     const base=zone==='frost'?['#ddf9ff','#85bdde','#4f6da7']:z>7||zone==='shoal'||zone==='sun'?['#eed4a1','#f8dbaf','#ccad92']:['#669654','#867c74','#635b66']
     b.quad(a[j],a[j+1],c[j+1],c[j],tint(base[j],.92+.121*r()),up)
   }
   if(z>=21&&abs(x)<9.5)continue
   const [u,,v]=a[2]
   if(i%2===0||z<7){
     const s=z<7?.58+r()*.96:.134+r()*.52
     cloud(b,u,-.093,v,s,s*(.612+r()*.74),s*.81,choose(r,['#657786','#8c8883','#a69a86']),r)
   }
   if(z<0&&i%3===2){
     const h=1.88+2.44*r()
     if(zone==='shoal'||zone==='sun')palm(b,u,-.28,v,h,pal.leaf,r)
     else if(zone==='frost')silverFir(b,u,-.19,v,h,pal.leaf)
     else pine(b,u,-.19,v,h,pal.leaf)
   }
 }
 // Receding coastal shelves around the pier sit just above the water plane.
 for(let i=0;i<84;i++){
   const j=(i*5)%pts.length,p=pts[j][2],q=pts[(j+1)%pts.length][2]
   if(abs(p[0])<9&&p[2]>21)continue
   const w=.04+r()*.159
   b.quad(p,q,[q[0],-.17,q[2]+w],[p[0],-.17,p[2]+w],'#82e1d5',up)
 }
}

function horizon(b,zone){
 const r=random(palettes[zone].seed+100),[,top,w]=islands[zone].bounds
 // Wind-cut basalt islands and velvety distant ridges. Leave a sea lane to
 // the south and a low horizon on the west to frame the ferry.
 for(let j=0;j<23;j++){
   const a=j*2.3999
   let x=(w+9+r()*18)*cos(a),z=-6+(w+13+r()*17)*sin(a)
   if(z>14&&abs(x)<24)continue
   const s=z>8?3+3*r():5+r()*9,h=s*(.83+r()*1.27)
   // A circular horizon can cut through the northern corners of a wide
   // rectangular island. Move the whole cluster past its nearest shore.
   const clearance=s*1.45+3
   if(abs(x)<w+clearance&&z>top-clearance&&z<21+clearance){
     if(abs(x)-w>max(top-z,z-21))x=Math.sign(x)*(w+clearance)
     else z=top-z>z-21?top-clearance:21+clearance
   }
   if(zone==='sun'){
     const cap=h*.72
     b.cone(x,-.67,z,s,cap,'#ab6044',8,s*.58)
     b.cone(x,cap-.67,z,s*.58,.22*h,'#e49759',8,s*.44)
     b.cone(x,cap+.22*h-.67,z,s*.45,.05*h,'#ffc47c',8,s*.46)
     b.disc(x,cap+.27*h-.67,z,s*.46,'#e9af5e',8)
     continue
   }
   cloud(b,x,-.66,z,s,h,s,choose(r,['#547788','#57697b','#548583']),r,8)
   for(let i=-2;i<=2;i++){
     const u=x+i*s*.34,v=z+.63*s,y=1+r()*.27*h
     cloud(b,u,0,v,.41*s,y,.42*s,'#59767e',r,6)
     pine(b,u,y*.73,v,2.1+r()*4.25,['#305260','#356864','#739978'])
   }
   if(zone==='frost'||(z<-11&&h>14)){
     for(let k=-2;k<=2;k++){
       const v=1-.165*abs(k),u=x+s*k*.32
       cloud(b,u,h*.58*v,z,.423*s,h*.437*v,.404*s,'#8998ac',r,8)
       cloud(b,u,h*.856*v,z,.213*s,h*.173*v,.218*s,'#ffecd7',r,8)
     }
   }
 }

}
function grove(b,zone,x,z,w,d,r,used){
 if(['willow','brass','dusk'].includes(zone))return
 const p=palettes[zone]
 for(let j=0;j<w*d/26;j++){
   const X=x+r()*w,Z=z+r()*d
   if(onFarm(zone,X,Z)||margin(zone,X,Z)<1.31||Z>19.33)continue
   if(zone==='harbor'&&X>-20&&X<6&&Z>-8&&Z<5)continue
   if(zone==='sun'&&abs(X)<2.95&&Z< -16)continue
   if(buildings[zone].some(([u,v,s])=>hypot(X-u,Z-v)<s+1.76)||
     islandPoints.some(a=>a.zone===zone&&hypot(X-a.x,Z-a.y)<(a.id.startsWith('relic_')?4.28:2.72)))continue
   if(used.some(([u,v])=>hypot(X-u,Z-v)<3.42))continue
   used.push([X,Z])
   const h=2.099+1.58*r(),spring=zone==='bloom'||(zone==='harbor'&&r()<.22)
   if(zone==='frost')silverFir(b,X,0,Z,h*1.24,p.leaf)
   else if(zone==='sun'&&abs(X)>18&&r()<.7)succulent(b,X,Z,h*.61)
   else if(zone==='sun'&&r()<.5)palm(b,X,0,Z,h,p.leaf,r)
   else if(zone==='mist')pine(b,X,0,Z,h,p.leaf)
   else if(zone==='shoal')palm(b,X,0,Z,h,p.leaf,r)
   else canopy(b,X,0,Z,h,spring?palettes.bloom.leaf:p.leaf,r)
   for(let i=0;i<3;i++){
     const u=X+.67*cos(i*2.4),v=Z+.67*sin(i*2.4),s=.18+.29*r()
     cloud(b,u,s*.46,v,s,s*.79,s*.734,zone==='frost'?i?'#e2f2ff':'#76a4b6':i?p.leaf[i-1]:'#a69c86',r,4)
   }
 }
}
export function islandBatches(add,zone){
 const [left,top,right]=islands[zone].bounds,used=[]
 add(b=>horizon(b,zone),0,0,0,'far')
 add(b=>shore(b,zone),0,0,right*1.6,'chunk')
 add(b=>dock(b,zone),0,25,9,'chunk')
 if(zone==='harbor'){
   add(plaza,0,1,5,'chunk')
   add(seedBorder,-11.5,-1,8,'grass')
 }
 for(let x=left;x<right;x+=11)for(let z=top;z<21;z+=11){
   const w=min(11,right-x),d=min(11,21-z),u=x+w/2,v=z+d/2
   const seed=palettes[zone].seed*1117+z*157+x*557
   add(b=>{meadow(b,zone,x,z,w,d,random(seed));grove(b,zone,x,z,w,d,random(seed+117),used)},u,v,10,'chunk')
   add(b=>undergrowth(b,zone,x,z,w,d,random(seed+313)),u,v,8,'grass')
 }
 for(const a of islandPoints)if(a.zone===zone&&a.kind==='gather'&&!['well','basket'].includes(a.id)){
   // The other keepsakes are architectural and assembled with the houses.
   if(a.id.startsWith('relic_')&&a.id!=='relic_bloom')continue
   add(b=>resource(b,a),a.x,a.y,5,'chunk')
 }
}
export function isles(b,zone){islandBatches(build=>build(b),zone)}

function wishingTree(b,x,z,r){
 const root=[x,0,z-1.8],hip=[x-.24,1.63,z-1.67],heart=[x+.21,2.64,z-1.94],bark='#643846'
 spar(b,root,hip,.53,bark,9,.35)
 spar(b,hip,heart,.36,bark,9,.213)
 for(let j=0;j<8;j++){
   const a=j*2.401,tx=cos(a),tz=sin(a),w=2.36+r()*.89
   spar(b,[x,.49,z-1.79],[x+1.64*tx,.021,z-1.8+1.64*tz],.257,bark,5,.025)
   const elbow=[x+tx*1.26,2.28+j*.179,z-1.8+tz*1.26],tip=[x+w*tx,3.22+.225*j,z-1.8+w*tz]
   spar(b,heart,elbow,.214,bark,5,.136)
   spar(b,elbow,tip,.138,bark,5,.073)
   const [u,h,v]=tip
   cloud(b,u,h,v,1.67,1.044,1.69,'#ce527e',r,8)
   cloud(b,u,h+.563,v,1.48,.946,1.57,'#ff9cb4',r,7)
   cloud(b,u-.124,h+.969,v-.163,.971,.747,1.06,'#ffcfcc',r,7)
   for(let i=0;i<4;i++){
     const U=u+.31*(i-1.5),V=v+.32*r(),Y=h-1.17-r()*1.56
     spar(b,[U,h,V],[U,Y,V],.014,gold,3)
     if(i===2)lamp(b,U,Y-.286,V,.62)
     else{
       b.quad([U-.09,Y,V],[U+.09,Y,V],[U+.12,Y-.45,V+.153],[U-.05,Y-.45,V+.147],i?'#ff4e67':'#ffebbb',[0,0,1])
       b.sphere(U,Y-.067,V+.033,.037,flame,3,5)
     }
   }
 }
 cloud(b,x,4.8,z-1.67,2.49,1.62,2.32,'#ffa8b6',r,10)
 for(let i=0;i<86;i++){
   const u=x+3.83*cos(i*2.4)*r(),v=z-1.2+4.28*sin(i*2.4)*r()
   b.tri([u-.092,.036,v],[u+.074,.032,v+.077],[u,.053,v+.109],i%2?'#ff9db2':'#fff3e1',up)
 }
}

function tropics(b,x,z,r,cacao){
 const leaf=cacao?['#105d46','#229455','#a1ca47']:['#326835','#569e47','#abcf54']
 for(let j=-1;j<=1;j++){
   const u=x+j*2.28,v=z-1.124-(1-abs(j))*1.591,h=3.35+.41*r()
   canopy(b,u,.01,v,h,leaf,r,cacao?false:'#ffab24')
   if(cacao)for(let i=0;i<8;i++){
     // Cacao pods grow directly on the trunk, just below the lower branches.
     const X=u+.194*cos(i*2.4),Z=v+.194*sin(i*2.4),Y=.25+.202*i
     const clay=i%3?'#b63c34':'#e47d33'
     b.cone(X,Y,Z,.01,.248,clay,7,.116)
     b.cone(X,Y+.248,Z,.116,.193,clay,7,.033)
     b.cone(X,Y+.441,Z,.033,.067,'#4f6839',5,.021)
   }
   for(let i=0;i<13;i++){
     const a=i*2.4,d=.538+r(),X=u+cos(a)*d,Z=v+sin(a)*d
     if(i%2)daisy(b,X,Z,.133+.312*r(),.153,cacao?'#ff633e':'#fff6cb')
     else if(!cacao)b.sphere(X,.114,Z,.119,'#ff9828',3,5)
   }
 }
 // Shallow slatted picking basket in front of the grove.
 const X=x-.851,Z=z+.381
 for(let i=0;i<6;i++){
   const w=.251+.021*i
   b.cone(X,i*.067,Z,w,.067,i%2?'#d59e61':'#9d653b',10,w+.018)
 }
 b.disc(X,.395,Z,.351,'#694638')
 for(let i=0;i<7;i++)b.sphere(X+cos(i*2.4)*.223,.481-.067*r(),Z+sin(i*2.4)*.223,.115,cacao?'#cd5834':'#ffbb1e',3,6)
}

function glacier(b,x,z,r){
 // Faceted falling ice, with a ring of fractured floes around the spring.
 const v=z-1.61
 b.disc(x,.028,v,2.36,'#94dcfc',28)
 b.disc(x,.034,v,2.11,'#47cad8',26)
 b.disc(x,.036,v,1.64,'#288ab8',23)
 b.disc(x,.038,v,1.28,'#326094',21)
 for(let i=0;i<21;i++){
   const a=i*tau/21,u=x+cos(a)*2.23,w=v+sin(a)*2.23
   const h=.331+max(0,-sin(a))*(1.6+2.35*r()),l=.43+.183*r()
   b.cone(u,.004,w,l,.714*h,i%2?'#7298d1':'#66c5e8',6,l*.74)
   b.cone(u,.714*h,w,l*.74,.289*h,i%2?'#ebffff':'#b6f8ff',6)
   if(i%3===0)cloud(b,x+cos(a)*1.563,.057,v+sin(a)*1.563,.56,.124,.382,'#c3f3ff',r)
 }
 for(let i=0;i<32;i++){
   const u=x+r()*2.9-1.45,w=v+r()*2.79-1.23
   b.tri([u-.16,.046,w],[u+.18,.046,w+.011],[u,.046,w+.036],'#a2f8fb',up)
 }
}
function resource(b,{x,y:z,id,zone}){
 const r=random(palettes[zone].seed+87),p=palettes[zone]
 if(id==='relic_bloom')wishingTree(b,x,z,r)
 else if(id==='citrus'||id==='cacao')tropics(b,x,z,r,id==='cacao')
 else if(id==='ice')glacier(b,x,z,r)
 else if(id==='fir'){
   for(const j of [-1,0,1]){
     const u=x+2.02*j,v=z-1.3-1.63*(1-abs(j)),h=j===0?5.95:3.82
     silverFir(b,u,.013,v,h,p.leaf)
     for(let i=0;i<24;i++){
       const a=i*.689,y=.2+.027*i,R=h*.283*(1-y),X=u+R*cos(a),Z=v+R*sin(a)
       b.sphere(X,y*h,Z,.063,i%3?[.61,1.37,1.44]:flame,3,5)
     }
   }
   for(let i=0;i<8;i++){
     const u=x+.67*cos(i*2.4),v=z+.476*sin(i*2.4)
     b.cone(u,.022,v,.124,.219,i%2?'#914d3e':'#bb8063',6,.06)
   }
 }else if(id==='orchard'){
   for(const j of [-1,0,1])canopy(b,x+2*j,.01,z-1.2-1.32*abs(j),3+.36*j,palettes.harbor.leaf,r,true)
   for(let j=0;j<8;j++)b.sphere(x-1.8+3.6*r(),.092,z+r(),.085,'#df4c43',3,5)
 }else if(id==='honey'){
   for(const k of [-1,1]){
     const u=x+.791*k,v=z-.513+.29*k
     for(const d of [-1,1])b.box(u+.305*d,0,v,.14,.464,.364,'#765044')
     b.box(u,.45,v,1.04,.11,.946,'#8d5240')
     for(let i=0;i<8;i++){
       const radius=.436-.345*(i/7)**3
       b.cone(u,.549+i*.107,v,radius,.111,i%2?'#ffc451':'#ec9837',12,radius-.031)
     }
     b.box(u,.621,v+.426,.146,.205,.057,'#472a31')
   }
   for(let i=0;i<24;i++){
     const a=tau*i/24
     daisy(b,x+1.5*cos(a),z+1.1*sin(a),.23+r()*.18,.161,i%3?'#fff4ba':'#fc9b4f')
   }
 }else if(id==='wild'){
   for(let i=0;i<9;i++){
     const u=x-1+r()*2,v=z-.71+r()*.63
     cloud(b,u,.357,v,.53,.39,.45,p.leaf[i%2],r)
     for(let k=0;k<6;k++){
       const a=k*2.4
       b.sphere(u+cos(a)*.33,.51+r()*.19,v+sin(a)*.33,.069,k%3?'#ff375e':'#8c2b7a',3,5)
     }
   }
 }else if(id==='pond'||id==='fishery'){
   const far=id==='fishery',q=far?22.04:21.47
   if(far)for(let i=0;i<17;i++)b.box(x,-.144,z+.226*i,2.72,.157,.212,i%3?'#b77e4e':'#a36742')
   for(const k of [-1,1]){
     const u=x+1.14*k,v=q-.75
     b.cone(u,-.42,v,.105,.92,'#6a4941',7,.087)
     b.cone(u,.452,v,.125,.114,gold,7,.121)
     b.disc(u,.568,v,.121,'#eccb8d',7)
     const tip=[u+1.05*k,1.54,q+1.45]
     spar(b,[u,.34,v-.23],[u+.51*k,1.21,q+.41],.028,'#835638',6,.02)
     spar(b,[u+.51*k,1.21,q+.41],tip,.021,'#413654',6,.011)
     spar(b,tip,[tip[0],-.13,tip[2]],.006,'#ffe9ae',3)
     b.sphere(tip[0],-.125,tip[2],.067,'#ff6045',3,6)
   }
   deckCask(b,x-.91,.021,z-.32,.86)
   b.cone(x-.32,.011,z-.33,.154,.34,'#6d9893',9,.198)
   b.disc(x-.32,.351,z-.33,.171,'#6cd0d5',9)
 }else if(id==='coral'){
   b.disc(x,.02,z,1.67,'#6fcbc6',23)
   b.disc(x,.023,z,1.31,'#2795a5',19)
   for(let i=0;i<15;i++){
     const u=x+cos(i*tau/15)*1.49,v=z+sin(i*tau/15)*1.49
     cloud(b,u,.087,v,.53,.224,.455,i%2?'#c7af8a':'#7f8b82',r)
   }
   for(let j=0;j<8;j++){
     const u=x+cos(j*tau/8),v=z+.87*sin(j*tau/8),c=choose(r,['#f66669','#ff8b62','#ffd490','#ff8792'])
     const h=.437+.551*r()
     spar(b,[u,0,v],[u,h,v],.072,c,5,.034)
     for(const k of [-1,1]){
       const d=v+.145*r()
       spar(b,[u,h*.352,v],[u+.22*k,h*.544,d],.044,c)
       spar(b,[u+.22*k,h*.544,d],[u+.28*k,h*(.741+.237*r()),d],.044,c,4,.024)
     }
   }
 }else if(id==='crystal'){
   for(let i=0;i<12;i++){
     const u=x+cos(i*2.4)*i*.119,v=z+sin(i*2.4)*i*.119,h=i===0?1.965:.363+1.02*r()
     cloud(b,u,.11,v,.45,.294,.482,'#575a78',r)
     b.cone(u,.135,v,.191,h*.74,i%3?'#714dba':'#4f9ddb',5,.16)
     b.cone(u,.135+h*.74,v,.16,h*.26,i%2?[.52,1.39,1.41]:[1.16,.85,1.5],5,.004)
   }
 }else if(id==='mushroom'){
   for(let i=0;i<13;i++){
     const u=x+cos(i*tau/13)*1.54,v=z+sin(i*tau/13)*1.35,s=.22+r()*.524
     b.cone(u,0,v,s*.139,s*.71,'#f7dfdc',6,s*.111)
     b.cone(u,.65*s,v,.434*s,s*.27,i%3?'#8446a2':'#5681af',9,.32*s)
     b.cone(u,.92*s,v,s*.329,s*.121,i%3?'#d388fb':[.43,1.063,1.28],9,.004)
     b.sphere(u,s*1.02,v,s*.079,[.72,1.24,1.12],3,5)
   }
 }
}

// The wake follows the same transform as the hull. Individual foam ribbons
// scatter and trail off under sail, leaving only little ripples while tied up.
const keepsakes=Object.fromEntries(islandPoints.filter(p=>p.id.startsWith('relic_')).map(p=>[p.zone,p]))
function markerLights(b,zone,t,hero){
 const site=keepsakes[zone]
 if(!site||hero&&hypot(hero.x-site.x,hero.y-site.y)>25)return
 const {x,y:z,id}=site,lit=hero?.farm?.relics?.[id]
 // Pale moths guide the traveler. Discovering the page leaves a permanent
 // constellation among the branches, harp strings and gilded instruments.
 for(let i=0;i<(lit?18:7);i++){
   const a=t*.57+i*2.39,u=x+cos(a)*(1.46+.33*sin(i)),v=z-1.09+sin(a)*1.36
   const h=1.861+.693*sin(a*1.99)+.829*sin(i+1.49*t),R=.041+.021*cos(i*3.51+t*3.14)
   const glow=lit?i%2?flame:[1.63,1.31,.62]:[.74,1.28,1.46]
   b.quad([u-R,h,v],[u,h+R*1.93,v],[u+R,h,v],[u,h-R*1.93,v],glow,up)
   b.quad([u,h,v-R],[u,h+R*1.93,v],[u,h,v+R],[u,h-R*1.93,v],glow,up)
 }
 if(zone==='sun'){
   for(let j=0;j<3;j++){
     const a=t*.73+j*2.093,u=x+4.57*cos(a),v=z+2.544*sin(a),h=4.781+.67*sin(t+j)
     const point=(U,Y,V)=>[u+cos(a)*U-sin(a)*V,h+Y,v+sin(a)*U+cos(a)*V]
     for(const k of [-1,1]){
       const P=point(0,0,.275),Q=point(.248*k,.147,-.117),W=point(.553*k,.305*cos(t*7.4+j),-.29)
       b.tri(P,Q,point(0,0,-.31),'#e94724',up)
       b.tri(P,Q,W,flame,up)
       b.tri(point(.057*k,.01,0),point(-.063*k,.01,-.17),point(.155*k,.147,-.81),'#ff752d',up)
     }
   }
 }else if(zone==='frost'||zone==='bloom'){
   const frost=zone==='frost'
   for(let i=0;i<42;i++){
     const f=(i*.618+t*(frost?.137:.217))%1,a=t*.71+i*7.061,R=.042+.032*cos(i)
     const u=x+5.779*sin(i*2.639)+.616*cos(a),v=z-1.342+4.137*cos(i*3.329)+.553*sin(a)
     const h=.013+5.408*(1-f)
     b.tri([u-R,h,v],[u+.01,h+R*cos(a),v+.082],[u+R,h+.026,v+.013],frost?'#edffff':'#ff8eac',up)
   }
 }
}
export function islandDetails(b,zone,t,sailing=0,hero){
 markerLights(b,zone,t,hero)
 if(zone==='bloom'&&(!hero||hypot(hero.x+12,hero.y-8)<19))for(let i=0;i<8;i++){
   const u=-12+1.35*cos(i+t*1.94),v=8+.84*sin(i*2.4+t*2.16),h=1.3+.16*cos(t*3+i)
   b.tri([u-.061,h,v],[u+.061,h,v],[u,h+.09,v+.027],flame,up)
   b.tri([u,h,v-.082],[u,h,v+.082],[u,h+.029,v],'#463333',up)
 }
 // Avoid rebuilding wake geometry each frame while exploring the interior.
 if(hero&&!sailing&&hypot(hero.x,hero.y-25)>38)return
 const [x,y,z,a]=voyage(zone,t,sailing),s=sin(PI*clip(sailing))
 const local=(u,v,h)=>[x+u*cos(a)+v*sin(a),h,z+v*cos(a)-u*sin(a)]
 for(const k of [-1,1])for(let j=0;j<28;j++){
   const f=(t*(.23+.8*s)+j*.618034)%1,v=2.376-(5.697+6*s)*f
   const m=min(1,.57+f*(1.74+3*s)),u=k*m*(1.19+.27*cos(j*2.614)+s*f*1.47)
   const w=k*(.014+.063*(.37+s)*sin(PI*f)),d=.23+.21*sin(j*2.411),Y=-.164+.007*sin(t*3+j)
   b.tri(local(u,v,Y),local(u+w,v-d,Y),local(u+k*.072,v-2*d,Y),j%3?'#9be6d8':'#feffec',up)
   if(s>.1&&j%2===0){
     const h=(j%5)*.11*s*sin(PI*f)-.15
     b.tri(local(u,v,h),local(u+w,v,h),local(u,v-.076,h+.074*s),'#dbffff',up)
   }
 }
 if(s>.01)for(const k of [-1,1])for(let band=0;band<3;band++){
   const point=(i,d)=>{
     const f=i/20,v=1.79-f*(4.21+4.67*s)
     const w=.066+.141*sin(f*PI)+.051*sin(3.9*i+band+t*5)
     const u=.974+.31*band+f*f*(1.87*s+.31)+.16*sin(i*.49-t*3.3+band)
     return local(k*(u+d*w*s),v,-.164+.005*band)
   }
   for(let j=0;j<20;j++){
     if(sin(j*1.519+band*3.254-t*6)<-.25-.31*s)continue
     b.quad(point(j,0),point(j,1),point(j+1,1),point(j+1,0),band===1?[.87,1.21,1.18]:'#9eeedd',up)
   }
 }
 // Terns bank over the quay, each on its own wingbeat.
 for(let i=0;i<8;i++){
   const q=t*.17+i*2.11,U=sin(q)*14,V=26+cos(q)*5+i*.76,H=4.28+.32*i+.74*sin(q*1.44)
   for(const k of [-1,1]){
     const rise=.138*sin(t*4.64+i*1.61)+.125*cos(q)*k
     const root=[U,H,V],elbow=[U+.045,H+.1+rise*.37,V+.151*k],tip=[U-.06,H+rise,V+.367*k],back=[U-.147,H,V+.11*k]
     b.tri(root,elbow,back,'#fff8de',up);b.tri(back,elbow,tip,'#e6ecf4',up)
   }
 }
}
