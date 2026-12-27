// Adapted from Pulse opspilot/games/lumina/vale/winter.js for the Three.js scene compiler.

const {PI,cos,sin}=Math, turn=PI*2
const honey=[1.65,1.19,.41],mint=[.32,1.52,1.15],red=[.32,.71,1.49],rose=[.84,.71,1.68]
const bulbs=[honey,red,honey,mint,honey,rose],cream='#ffedce',pine='#113956',scarlet='#3a53a1',gold='#ffcf73'

function star(f,x,y,z,r){
 const rim=i=>[x+sin(PI*i/5)*(i%2?.43:1)*r,y+cos(PI*i/5)*(i%2?.43:1)*r,z]
 for(const k of [-1,1])for(let i=0;i<10;i++){
   f.tri(rim(i),rim(i+1),[x,y,z+k*.36*r],i%2?honey:[1.31,.74,.15])
 }
}
function bow(f,x,y,z,s){
 for(const d of [-1,1]){
   f.tri([x,y,z],[x+.92*s*d,y+.53*s,z],[x+.84*s*d,y-.28*s,z+.03],scarlet,[0,0,1])
   f.quad([x,y,z],[x+.2*s*d,y,z],[x+.57*s*d,y-.93*s,z+.02],[x+.22*s*d,y-.78*s,z+.02],scarlet,[0,0,1])
 }
 f.jewel(x,y,z+.014,s*.25,s*.48,gold)
}
function wreath(f,x,y,z,r){
 f.ring(x,y,z,r,r*.34,pine,16)
 for(let i=0;i<18;i++){
   const u=x+.85*r*sin(i*turn/18),v=y+.85*r*cos(i*turn/18)
   f.jewel(u,v,z+.013,.24*r,.51*r,i%2?'#218161':'#146456',4)
   if(i%3===0)f.jewel(u,v,z+.2*r,.118*r,.24*r,i%2?honey:red,4)
 }
 // The last minute of the year, repeated on the town clocks.
 for(let i=0;i<12;i++){
   const a=i*turn/12
   f.jewel(x+.63*r*sin(a),y+.63*r*cos(a),z+.1*r,r*.044,r*.085,honey,4)
 }
 f.rod([x,y,z+.09*r],[x-r*.075,y+r*.56,z+.09*r],r*.042,cream)
 f.rod([x,y,z+.09*r],[x-r*.24,y+r*.32,z+.09*r],r*.051,gold)
 f.jewel(x,y,z+.13*r,r*.089,r*.18,honey,5)
 star(f,x,y+.85*r,z+.22*r,r*.36)
}
function garland(f,w,h,z,drop,n){
 const p=i=>[w*(i/n*2-1),h-drop*sin(PI*i/n),z]
 for(let i=0;i<n;i++){
   f.rod(p(i),p(i+1),.026,pine)
   const [x,y]=p(i+.5)
   f.rod([x,y,z],[x,y-.108,z],.016,'#ac8344')
   f.jewel(x,y-.15,z,.063,.155,bulbs[i%6],4)
 }
}
export function eaves(f,w,h,d){
 for(const k of [-1,1])garland(f.at(k*w*.5,0),w*.5,h-.039,d,.22,9)
 wreath(f,0,1.43,d-.423,.315)
}
function present(f,x,z,w,c,ribbon){
 f.box(x,0,z,w,.74*w,w,c)
 f.box(x,.655*w,z,1.06*w,.165*w,1.06*w,c)
 f.box(x,.01,z,.137*w,.828*w,1.076*w,ribbon)
 f.box(x,.01,z,1.076*w,.828*w,.137*w,ribbon)
 for(const k of [-1,1]){
   f.ring(x+k*.115*w,.911*w,z,.126*w,.052*w,ribbon,7)
 }
}
function evergreen(f,h){
 f.spire(0,-.075,0,.063*h,h*.63,'#6a423e',.033*h)
 const colors=[pine,'#11635b','#1e795e','#268061','#329073']
 for(let k=0;k<5;k++){
   const y=h*(.147+k*.142),r=h*(.267-.042*k),rise=.289*h,a=k*.67
   // Scalloped branch skirts with a snow cap that dips between boughs.
   function tip(i,t=1){
     const q=i*turn/24+a,odd=i%2
     return [sin(q)*r*(odd?.81:1)*t,y+rise*(1-t)+h*.045*odd*t,cos(q)*r*(odd?.81:1)*t]
   }
   for(let i=0;i<24;i++){
     const A=tip(i,.78+.068*sin(i*2.8)),B=tip(i+1,.78+.068*sin((i+1)*2.8))
     f.quad(tip(i),tip(i+1),B,A,colors[k])
     f.tri(A,B,[0,y+rise,0],i%2?'#ceebfa':'#eef9ff')
     f.tri(tip(i+1),tip(i),[0,y,0],pine)
     if(i%2===0){
       const [x,Y,z]=tip(i)
       f.jewel(x,Y-h*.005,z,h*.014,h*.034,bulbs[(i/2+k)%6],5)
     }
   }
   const swag=i=>{
     const q=i*turn/32+a, R=r*.906
     return [R*sin(q),y+h*(.046-.016*cos(4*q)),R*cos(q)]
   }
   for(let i=0;i<32;i++)f.rod(swag(i),swag(i+1),.006*h,gold)
 }
 star(f,0,1.045*h,0,.096*h)
 star(f.rotate(PI*.5),0,1.045*h,0,.096*h)
 for(let i=0;i<7;i++){
   const u=f.rotate(turn*i/7)
   u.spire(0,0,.192*h,.036*h,.095*h,i%2?mint:honey,.032*h,7)
   u.spire(0,.095*h,.192*h,.044*h,.039*h,scarlet,.005*h,7)
 }
}
function snowman(f){
 const white='#effaff',ink='#261f38'
 // Lathed, stacked snowballs.
 for(const [y,r] of [[.42,.5],[1.02,.365],[1.555,.296]])for(let i=0;i<7;i++){
   const a=i*PI/7,b=(i+1)*PI/7
   f.spire(0,y-r*cos(a),0,r*sin(a),r*(cos(a)-cos(b)),white,r*sin(b),10)
 }
 f.spire(0,1.271,0,.302,.124,scarlet,.296,12)
 f.box(.16,1.013,.306,.132,.34,.078,scarlet)
 f.box(.16,1.056,.306,.135,.042,.081,gold)
 f.spire(0,1.769,0,.368,.059,ink,.36,12)
 f.spire(0,1.827,0,.229,.314,ink,.244,10)
 f.spire(0,1.835,0,.236,.071,scarlet,.24,10)
 f.spire(0,2.141,0,.246,.041,white,0,10)
 for(const k of [-1,1]){
   f.jewel(k*.102,1.603,.268,.038,.078,ink)
   f.rod([k*.328,1.105,0],[k*.745,1.404,0],.051,'#66424a',.029)
   f.rod([k*.56,1.254,0],[k*.638,1.497,0],.029,'#66424a',.015)
 }
 for(let i=0;i<3;i++)f.jewel(0,.844+i*.166,.363,.038,.078,ink)
 for(let i=-2;i<=2;i++)f.jewel(i*.044,1.43+.009*i*i,.259,.017,.032,ink,4)
 f.rod([0,1.548,.264],[.027,1.525,.508],.057,'#ff893f',.003,6)
}
function canopy(f,w){
 for(const k of [-1,1]){
   for(let i=0;i<20;i++)f.spire(k*w,i*.178,0,.082,.18,i%2?scarlet:cream,.082,7)
   star(f,k*w,3.705,0,.245)
 }
 garland(f,w,3.536,0,.403,16)
 wreath(f,0,3.13,0,.367)
}

export {star,wreath,garland,present,evergreen,snowman,canopy}
