import {houses,plots} from '../map.js'
import {scenery} from '../landmarks.js'
import {lantern,market,pavilion,windowLight,skiff,pot} from './honeybell/village.js'
import {styles,cottage,mill,sails,beacon,fountain,fishmonger,oldWell,festoon,orchardFence,observatory,lodge,opening,shingle,awning} from './honeybell/harbor.js'
import {wreath,garland,evergreen,snowman,canopy,star} from './honeybell/winter.js'
import {crystals,cobble,rosette,shadow} from './detail.js'
import {lamp} from './coast.js'

const {PI,sin,cos,hypot,abs}=Math, turn=PI*2
const gold='#e3ac54',cedar='#7c3c36',pinewood='#5c3e41',ink='#353245',snow='#e6fcff',jade='#158478'
const glow=[1.4,.79,.22],azure=[.38,1.42,1.61]
function manor(f,rng){
  // Asymmetric slate watchtower and a heavy sandstone loggia.
  const c=styles[2]
  f.box(0,-.03,0,5.8,4.95,4.72,'#aa988c')
  for(let j=0;j<12;j++){
    const x=-2.88+.25*(j%2)
    for(let k=0;k<7;k++){
      const u=x+.838*k
      if(u>2.54)continue
      f.box(u,j*.403,2.398,.821,.391,.115,['#d2b9a1','#cfb69d','#dcc8a8','#cbb395'][Math.floor(rng()*4)])
    }
  }
  for(const s of [-1,1]){
    f.box(0,2.45,s*2.385,6.03,.224,.41,pinewood)
    for(const x of [-1.76,0,1.76])windowLight(f,x,3.04,s*2.49,.43,1.32,glow)
    opening(f,1.86*s,.79,2.54,.414,1.394,c)
    f.box(2.785*s,.05,0,.381,4.82,4.913,'#806676')
    for(let i=-1;i<=1;i++)windowLight(f.rotate(s*PI*.5),i*1.33,1.31,3,.371,2.03,glow)
  }
  shingle(f,3.35,2.727,4.834,2.104,c,rng)
  for(const s of [-1,1]){
    const t=f.at(s*2.37,s>0?-1.64:1.66),h=s>0?5.594:6.53
    for(let i=0;i<8;i++){
      t.spire(0,h*i/8,0,1.065,h/8+.007,i%3===0?'#ac938d':'#d7c6a9',1.064,9)
    }
    for(let j=0;j<6;j++)windowLight(t.rotate(turn*j/6),0,h-1.66,1.023,.22,1.16,glow)
    t.spire(0,h,0,1.171,.232,gold,1.32,9)
    t.spire(0,h+.232,0,1.32,2.22,c[1],.27,9)
    t.spire(0,h+2.45,0,.34,1.021,gold,.019)
    t.tri([0,h+3.24,0],[0,h+2.763,0],[1.292,h+3.159,.12],'#e34b54')
  }
  opening(f,0,.18,2.534,.59,2.23,c,true)
  for(const s of [-1,1]){
    f.spire(s*.932,0,2.79,.135,2.539,pinewood,.117,6)
    lantern(f,s*.932,2.11,2.978,1.23)
  }
  f.box(0,2.479,2.811,2.31,.196,1.062,cedar)
  garland(f,1.144,2.54,3.4,.091,8)
  star(f,0,4.477,2.593,.352)
}
function forge(f){
  // Forgemaster's fortified hexagonal foundry, bronze shield and two furnaces.
  const slate='#41435a',grey='#82717a'
  f.box(0,0,0,5.86,2.83,4.81,slate)
  f.box(0,2.83,0,6.26,.376,5.17,grey)
  f.box(0,3.215,0,6.17,.101,5.13,gold)
  for(const s of [-1,1]){
    for(let j=-3;j<=3;j++)f.box(j*.916,3.31,s*2.38,.606,.667,.442,slate)
    for(let j=-2;j<=2;j++)f.box(s*2.823,3.31,j*.95,.443,.663,.591,slate)
    const g=f.at(1.99*s,1.72)
    const h=s>0?5.46:4.81
    g.spire(0,.033,0,1.053,h*.68,grey,.84,8)
    g.spire(0,h*.68,0,.692,h*.32,slate,.429,8)
    g.spire(0,h,0,.598,.344,grey,.611,8)
    g.spire(0,h+.344,0,.511,.011,[1.63,.38,.07],.011,8)
    for(let i=0;i<5;i++)g.spire(0,i*.8+.27,0,1.093-i*.067,.137,slate,1.091-i*.067,8)
    for(let i=-1;i<=1;i++)g.box(.203*i,1.09,1.025,.117,.854,.08,glow)
    f.box(s*.789,0,2.521,.227,2.614,.32,gold)
  }
  opening(f,0,.133,2.537,.663,2.291,styles[1],true)
  f.ring(0,3.644,2.831,.772,.78,gold,8)
  f.ring(0,3.644,2.852,.628,.66,'#aa4039',8)
  for(const s of [-1,1]){
    f.rod([s*.322,3.285,2.938],[-s*.276,3.957,2.938],.062,snow)
    f.rod([-s*.105,4.119,2.956],[-s*.463,3.813,2.956],.124,snow)
  }
}
function crystalMarket(f,rng){
  // Concealed stockroom at the back, radial crystal finials and silk awnings.
  f.box(0,0,-.636,5.33,2.9,3.49,'#efd2b7')
  f.box(0,2.779,-.15,5.92,.313,4.384,'#47708f')
  for(const s of [-1,1]){
    f.box(s*2.51,.08,1.858,.222,2.831,.224,cedar)
    f.box(s*1.724,.03,1.92,1.51,.896,.95,ink)
    f.box(s*1.724,.926,1.92,1.581,.121,.992,gold)
    opening(f,1.66*s,1.09,1.224,.44,1.24,styles[0])
    for(let i=-1;i<=1;i++){
      const x=1.736*s+.435*i
      f.jewel(x,1.478,1.987,.248,.591+.22*rng(),i===0?glow:s>0?azure:[1.4,.42,.59])
    }
  }
  opening(f,0,.14,1.129,.55,2.249,styles[0],true)
  awning(f,2.953,3.08,1.911,styles[2])
  for(let i=0;i<5;i++)f.spire(0,3.089+i*.412,0,3.55-i*.62,.462,i%2?'#794db5':'#ae73c9',2.934-i*.62,8)
  f.ring(0,5.863,0,.881,.096,gold,20)
  f.jewel(0,5.863,0,.334,1.264,azure)
}
function facades(w){
  const {part,f,rng,put}=w
  for(const h of houses){
    const {x,z,id}=h
    if(id==='home')part(id,x,z,g=>cottage(g,3.72,'home',styles[0],rng))
    if(id==='manor')part(id,x,z,g=>manor(g,rng))
    if(id==='inn')part(id,x,z,g=>{
      cottage(g,4.42,'hall',styles[1],rng)
      awning(g,2.39,2.655,2.979,styles[1])
      for(const s of [-1,1])g.jewel(s*2.908,3.19,3.164,.159,.461,glow)
    })
    if(id==='library')part(id,x,z,g=>{
      observatory(g)
      for(let j=0;j<8;j++){
        const t=g.rotate(j*PI*.25+.4)
        t.jewel(0,3.48,2.181,.14,.83,azure)
      }
      g.ring(0,5.961,0,1.268,.036,gold,32)
    },1.26,1.293,1.26)
    if(id==='forge')part(id,x,z,forge)
    if(id==='market')part(id,x,z,g=>crystalMarket(g,rng))
    if(id==='chalet')part(id,x,z,g=>{
      lodge(g)
      wreath(g,0,1.513,1.856,.301)
      for(const s of [-1,1]){
        for(let i=0;i<10;i++)g.jewel(s*(i+.5)*.235,5.627-.352*i,2.069,.078,.182,[glow,azure,[1.53,.24,.37]][i%3])
        g.box(s*1.652,0,2.005,.146,1.623,.151,'#795138')
        g.jewel(s*1.652,1.685,2,.159,.343,glow)
      }
    },1.476,1.323,1.458)
    const d=z+h.d*.5
    f.box(x,.018,d+.147,1.973,.123,.437,'#b69779')
    f.box(x,.043,d+.194,1.576,.11,.342,id==='forge'?ink:'#bd4056')
    for(const s of [-1,1])pot(f,x+s*1.472,d+.361,.019,rng)
    if(id==='chalet'){
      put('nutcracker',x-2.77,d+.33,1.59)
      put('present-b-rectangle',x+2.676,d+.512,.791)
    }
    if(id==='forge'){
      put('Anvil_Log',x-2,d+.701,.89)
      put('Whetstone',x+2.51,d+.66,1.35,0,-.6)
    }
    if(id==='library')put('BookStand',x+2.42,d+.091,1.491)
    if(id==='home')put('Chest_Wood',x-2.27,d+.17,.68,0,.44)
  }
}
const walks=[
 [0,-3.7,3.87,32.8],[10.5,14.9,3.25,6.4],[-11,5.49,2.18,8.3],[.19,6.47,3.211,31.8],
 [9.81,-2.3,3.11,16.9],[17.34,-7.16,2.01,4.12],[18,7,3.572,2.56],[-18.72,7.02,3,2.84],
 [-3.34,-1.66,2.09,3],[-15.33,7.89,7.8,2.136],[11,13.94,2.66,3.05],[-2.72,17.57,7.92,2.3],
 [13.95,-5.11,10.78,2.28],[-5.69,-5.75,12.32,2.18],[-10.8,-6.98,2.11,1.75],[5.987,-1.9,11.38,2.713],
 [0,8.4,3.37,23],[-5.76,8.042,12.29,2.48],[8.41,6.47,19.479,2.36],[-18.17,13.32,2.09,8.98]
]
const street=(x,z)=>hypot(x,z+2)<4.84||walks.some(([u,v,w,d])=>abs(u-x)<w/2&&abs(v-z)<d/2)
function pavement(w){
  const {b,rng,f}=w
  // One staggered paving pass across intersections prevents z-fighting.
  const stone=['#d3b491','#e0bf9f','#cfa987','#dbba91','#cfad94','#dec7aa','#d7b896']
  for(let j=0;j<73;j++)for(let k=0;k<52;k++){
    const x=-20.82+k*.81+.41*(j%2),z=-18.61+j*.527
    if(!street(x,z)||z>19.9||z<-12.1||hypot(x,z+2)<3.156)continue
    if(houses.some(h=>abs(h.x-x)<h.w*.5&&abs(h.z-z)<h.d*.47))continue
    cobble(b,rng,x,z,.78,.515,stone[Math.floor(rng()*stone.length)],.023+rng()*.008)
  }
  for(let k=0;k<4;k++){
    const r=1.39+k*.476,R=r+.47,n=21+k*5
    const pt=(j,l)=>[l*sin(turn*j/n),.047,l*cos(turn*j/n)-2]
    for(let j=0;j<n;j++){
      f.quad(pt(j,r),pt(j,R),pt(j+.968,R),pt(j+.968,r),k===3?'#a76f53':stone[j%6],[0,1,0])
    }
  }
  b.disc(0,.029,-2,3.368,'#b68b65',42)
  b.disc(0,.052,4.71,1.937,'#8b7065',28)
  rosette(f,1.913,['#237776','#65c6ad','#ffdf94'],4.71,.057)
  w.flush(b,'Honeybell paving',false)
}
function garden({f,b,put,part,rng,extras}){
  for(const {x,z} of plots){
    f.box(x,-.01,z,1.86,.071,1.86,'#784337')
    f.box(x,.062,z,1.759,.026,1.759,'#985939')
    for(let i=-2;i<=2;i++)f.box(x+i*.32,.083,z,.249,.021,1.622,i%2?'#a86b47':'#aa6a41')
    for(const s of [-1,1]){
      f.box(x+s*.919,.056,z,.063,.064,1.9,'#bd8653')
      f.box(x,.061,z+.917*s,1.832,.071,.067,'#cc8c54')
    }
  }
  for(const x of [-11.167,-5.837]){
    for(const z of [-5.35,1.336])orchardFence(f.at(x,z),2.81)
  }
  for(const x of [-12.89,-4.621])for(const z of [-4.168,.251])orchardFence(f.at(x,z,PI/2),2.131)
  put('FarmCrate_Apple',-13.81,.582,.67,0,.31)
  put('FarmCrate_Carrot',-13.6,-4.28,.671,0,-.45)
  put('haybale',-14.961,.91,1.034,0,-.3)
  for(let j=0;j<3;j++){
    const x=-12.21+j*2.962
    const mesh=part('Garden distinction',x,-5.331,g=>{
      g.spire(0,0,0,.054,2.31,pinewood,.048)
      g.tri([0,2.23,0],[0,1.6,0],[.91,2.09,0],['#d73f57','#008c90','#6d58bb'][j])
      star(g,.243,1.986,.026,.147)
      g.jewel(0,2.382,0,.08,.209,glow)
    })
    mesh.visible=false
    extras.push({mesh,visible:p=>(p.town||0)>j})
  }
}
function tree(w,key,x,z){
  const {b,f,rng,put}=w
  const fruit=key==='oak'||key==='apple',pink=key==='pink'||key==='cherry'
  const h=fruit?3.86:pink?4.37:4.589
  const g=f.at(x,z)
  g.rod([0,0,0],[.18,h*.571,-.11],.252,'#81483d',.138,7)
  for(let j=0;j<7;j++){
    const a=turn*j/6,off=j===6?0:h*.202,u=off*sin(a),v=off*cos(a),y=j===6?h*.83:h*(.601+.119*rng())
    const color=(pink?['#ed84a4','#ff9eb3','#ffaca7','#f085a2']:fruit?['#7fa953','#8ab341','#a6c747','#74b549']:['#4c964f','#7fba45','#93c155','#59a857'])[j%4]
    const r=h*(.212+.07*rng())
    g.rod([.069,1.1,0],[u,y,v],.125,'#693b3c',.042)
    b.sphere(x+u,y,z+v,r,color,4,7)
    if(j!==6)for(let k=0;k<3;k++){
      const angle=a+k*.359,px=x+u+.808*r*sin(angle),pz=z+v+.808*r*cos(angle)
      b.sphere(px,y-r*.55,pz,fruit?.141:.095,pink?'#fff3ce':fruit?(j%2?'#e94135':'#ffb62e'):'#f7b858',3,5)
    }
  }
}
function settlement(w){
  const {b,f,part,rng,put,anim}=w
  for(const [id,x,z] of scenery.harbor){
    const g=f.at(x,z)
    shadow(b,x,z,id==='solstice'?1.788:.984)
    switch(id){
      case 'millrace':break
      case 'fountain':fountain(g);break
      case 'well':oldWell(g,rng);break
      case 'solstice':part(id,x,z,k=>evergreen(k,5.71));break
      case 'mill':{
        part(id,x,z,k=>mill(k,styles[0]))
        const rotor=part('Sails',x,z+2.766,k=>sails(k,styles[0]),1,1,1,5.72)
        anim.push(t=>rotor.rotation.z=t*.39)
        break
      }
      case 'beacon':part(id,x,z,k=>beacon(k,false,styles[1]));break
      case 'gazebo':pavilion(b,x,0,z,0,2.57,1,true);break
      case 'booth':fishmonger(g,styles[0],rng);break
      case 'market':market(b,x,z,0);break
      case 'fish-stall':
        put('market_stall_round_yellow',x,z,3.22)
        put('basket_tomatoes',x+1.173,z+1.21,.52)
        break
      case 'bench':put('Bench',x,z,1.051,0,.156,2.294);break
      case 'pine':put('Pine_4',x,z,5.182);break
      case 'spruce':put('Pine_1',x,z,4.771);break
      case 'evergreen':put('CommonTree_1',x,z,4.667);break
      case 'wind-tree':put('TwistedTree_2',x,z,4.29);break
      case 'rock':
        put('Rock_Medium_1',x,z,.927)
        crystals(g,1.391,2.892);break
      default:tree(w,id,x,z)
    }
  }
  for(const [x,z,h] of [[-18.4,12,.87],[-16.98,12,.96],[-15.95,11.26,.72]]){
    put('Bush_Common_Flowers',x,z,h)
    for(let j=-3;j<=3;j++)b.sphere(x+j*.163,h*.681+.174*sin(j),z+.38,.094,j%3?'#e33752':'#92307a',3,5)
  }
  for(const [x,z] of [[-2.68,1.79],[2.68,1.79],[-2.64,11.718],[2.64,11.718],[-15.813,5.4],[14.829,7.9],[-15.49,-10],[6.17,-9],[-5.53,15.007],[13.883,15.822],[11.79,1.564],[-2.964,-9.627],[2.964,-9.627]]){
    lamp(f.at(x,z,x>0?PI:0))
    const k=x>0?1:-1
    pot(f,x+k*.43,z+.04,.019,rng)
  }
  festoon(f.at(0,-7.274),8.382,jade)
  festoon(f.at(0,12.147),7.611,'#d9465f')
  canopy(f.at(0,18.896),2.798)
  snowman(f.at(-3.477,-3.513,.713))
  put('present-a-cube',4.09,-2.368,.693,0,.453)
  put('sled',-3.43,17.26,.823,0,.55)
  put('reindeer',4.72,18.2,1.914,0,-.724)
  put('Stall_Cart_Empty',15.918,10.97,2.17,0,-.754)
  put('Barrel_Apples',6.314,9.063,1.11)
  put('Barrel',6.655,8.062,.894)
  put('Crate_Wooden',6.731,10.217,.842)
  for(const s of [-1,1]){
    const g=f.at(s*3.771,3.448,-s*.493)
    g.box(0,.022,0,1.962,.364,.69,cedar)
    g.box(0,.344,0,2.078,.097,.772,'#d28250')
    g.box(0,.44,0,1.846,.014,.602,pinewood)
    for(let j=-7;j<=7;j++){
      const u=j*.12,h=.545+rng()*.147,v=rng()*.418-.209
      g.jewel(u,h,v,.196,.392,j%3?'#60a14d':'#81bd4a')
      g.jewel(u,h+.184,v,.134,.218,['#ffe0d9','#f65062','#ffb947','#ffd897'][Math.abs(j)%4])
    }
  }
  put('Stool',-16.77,.17,.695)
  put('pumpkin',-15.64,-4.219,.683)
  put('Flower_3_Group',3.43,-2.794,.538)
  put('Mushroom_Common',-20.581,-6.84,.573)
  put('Fern_1',-4.682,-4.361,.514)
  put('Grass_Common_Short',-4.121,-4.958,.533)
  skiff(b)
}
function meadow(w){
  const {fine,rng}=w
  for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
    const X=i*15.81,Z=k*13.61
    fine(X,Z,(f,b)=>{
      for(let j=0;j<242;j++){
        const x=(rng()-.5)*15.8,z=(rng()-.5)*13.59,u=x+X,v=z+Z
        if(v>19.87||street(u,v)||v>-13.62&&v<-9.92&&u<-13.3||v<1.3&&v>-5.3&&u>-13&&u<-4)continue
        if(houses.some(h=>abs(h.x-u)<h.w/2&&abs(h.z-v)<h.d/2))continue
        const p=f.at(x,z,rng()*6)
        const col=['#4f9850','#5fb345','#8bbb52','#b7d660','#4d9e5d'][j%5]
        for(let n=-1;n<=1;n++)p.tri([n*.053-.071,-.011,0],[n*.053+.073,0,.132],[n*.156,.131+rng()*.181,.093],col,[.18,.835,.515])
        if(j%5===0){
          const h=.192+rng()*.182
          p.jewel(0,h,0,.113,.106,['#fa6e54','#fff3c8','#ffcf49','#c65bd8','#fff2df'][j%7%5],5)
          p.jewel(0,h+.064,0,.044,.059,'#ffbc3d',4)
          p.rod([0,0,0],[0,h,0],.016,'#3b8956')
        }
      }
    },28)
  }
}
function millrace(w){
  const {f,part,anim,put}=w
  const x=-17.675,z=-11.764,g=f.at(x,z)
  // The channel shares the collision map's banks. A flush plank span keeps
  // the movement plane continuous between the timber yard and the mill.
  g.box(-1.317,.012,0,10.484,.021,2.31,'#2b969b')
  for(const s of [-1,1]){
    for(let j=-6;j<4;j++){
      if(j===-1||j===0)continue
      g.box(j+.5,.026,s*1.206,.989,.213,.281,j%2?'#ac9782':'#d7bda1')
    }
    g.box(1.377*s,.014,0,.177,.112,3.448,pinewood)
    for(let j=-1;j<=1;j++){
      g.spire(1.377*s,.013,j*1.643,.124,1.04,cedar,.124,6)
      g.spire(1.377*s,1.053,j*1.643,.172,.113,gold,.034,6)
    }
    for(let j=-3;j<3;j++){
      const p=t=>[1.377*s,.943-.197*(t/3)**2,t*.552]
      g.rod(p(j),p(j+1),.081,cedar)
    }
    lantern(g,s*1.377,1.452,0,1.315)
  }
  for(let i=-5;i<=5;i++)g.box(0,.031,i*.31,2.742,.034,.301,i%3?'#ba774b':'#d68b54')
  const ripples=part('Millstream',x,z,k=>{
    for(let j=0;j<32;j++){
      const u=4*sin(1.753*j)-1.271,v=cos(j*.686)
      k.box(u,.034,v,.23+.071*sin(j),.003,.041,j%2?azure:'#61c0b4')
    }
  },1,1,1,0,0,false)
  anim.push(t=>ripples.position.x=x+.486*sin(t*1.14))
  put('Rock_Medium_2',x-4.087,z+.896,.671)
  put('Bush_Common',x+2.893,z-1.298,1.024)
  put('Fern_1',x+2.381,z+1.136,.492)
}
export function village(w){
  pavement(w)
  // The capital continues north and east beyond the original village.
  garden(w)
  millrace(w)
  facades(w)
  settlement(w)
  meadow(w)
}
