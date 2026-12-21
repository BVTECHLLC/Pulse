// Realm of Lumina • local-space meshes baked into the Signal renderer's pose cache.
// Coordinates are metres, +Y up and +Z forward. No animation changes collision.
import {C} from './geometry.js';
import {carry} from './wardrobe.js';
const {sin,cos,PI,hypot}=Math, turn=2*PI;
const gold='#efb451',sun='#ffe59b',leather='#4c2931',ink='#162139',bronze='#975135';
const moon=[1.04,1.61,1.38], lamp=[1.77,1.32,.48];
const dyes=[
  ['#bf2540','#f14b42','#6f1831'],
  ['#2756bb','#609fef','#233463'],
  ['#157d6d','#42ceb1','#104454'],
  ['#813caf','#c17dee','#432667'],
  ['#e56a20','#ffb739','#8c351e']
];
const sides=[-1,1];
// Small emissive facets stay legible in the rear camera and in the portrait.
const skinTones=['#ffd6b1','#e79d76','#ad6549','#6f3c32'];
const locks=[
 ['#ffc754','#b85623','#fff2a1'],['#492b41','#231933','#ac5b74'],
 ['#dfeaff','#7a75ac','#fffcef'],['#da4169','#76194e','#ff97a1'],
 ['#2dc1ae','#155582','#99ffda']
];
const accents=[
 [[1.64,1.14,.34],'#f78037','#fff2bc'],
 [[1.28,.72,1.9],'#763cc5','#ffe5fe'],
 [[.41,1.4,.87],'#208c7a','#c3ff9b'],
 [[.47,1.28,1.93],'#4586fb','#b6feff']
];
const pearl='#f6f2d7', purple='#37315c', cyan=[.38,1.29,1.66];
const units=new Map(),pigments=new Map();
function tint(c){
  if(Array.isArray(c))return c;
  if(!pigments.has(c))pigments.set(c,C(c));
  return pigments.get(c);
}
// Rings in a span are parallel, so each quad's triangles share one normal.
function flat(a,b,c){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  const p=c[0]-a[0],q=c[1]-a[1],r=c[2]-a[2];
  const i=y*r-z*q,j=z*p-x*r,k=x*q-y*p;
  const n=1/(Math.sqrt(i*i+j*j+k*k)||1);
  return [i*n,j*n,k*n];
}
function circle(n){
  if(!units.has(n))units.set(n,Array.from({length:n},(_,i)=>[cos(i*turn/n),sin(i*turn/n)]));
  return units.get(n);
}

// A dimensional kite with a raised spine. Both faces have a rim for
// silhouette readability while turning or when viewed from behind.
function facet(b,a,z,r,c,gleam,depth=.055){
  const dx=z[0]-a[0],dy=z[1]-a[1],d=hypot(dx,dy)||1;
  const mid=[a[0]+dx*.397,a[1]+dy*.397,a[2]+(z[2]-a[2])*.397];
  const l=[mid[0]-r*dy/d,mid[1]+r*dx/d,mid[2]];
  const h=[mid[0]+r*dy/d,mid[1]-r*dx/d,mid[2]];
  for(const k of sides){
    const u=[mid[0],mid[1],mid[2]+depth*k];
    b.tri(a,l,u,c,[0,-.2,k]);b.tri(a,u,h,c,[.6,-.3,k]);
    b.tri(l,z,u,gleam,[.65,.48,k]);b.tri(u,z,h,c,[-.5,.45,k]);
  }
}

function star(b,x,y,z,r,c,side=1){
  const a=[x,y,z+side*r*.18],n=[0,0,side];
  for(let i=0;i<8;i++){
    const pt=j=>[x+(j%2?.28:.81)*r*cos(j*PI/4),y+(j%2?.28:1)*r*sin(j*PI/4),z];
    b.tri(a,pt(i),pt(i+1),c,n);
  }
}

function crescent(b,x,y,z,r,c,k=1){
  // The inner arc shares its endpoints with the outer, leaving a hollow moon.
  const pt=(i,inner)=>{
    const a=PI*.3+1.4*PI*i/12;
    return [x+k*r*(cos(a)+(inner?.56:0)*sin(i*PI/12)),y+r*sin(a),z];
  };
  for(let i=0;i<12;i++)b.quad(pt(i,false),pt(i,true),pt(i+1,true),pt(i+1,false),c,[0,0,k]);
}

function regalia(b,h,t,hero,hair,dye,cut=0){
  const [base,shade,shine]=hair,[cloth,fold,dark]=dye,[spark,gem,pale]=accents[hero];
  if(hero===0){
    // A coronet with rising winglets, mirrored feather rows and a sun gem.
    profile(b,0,h,0,16,[
      [.139,.392,.419,0],[.161,.414,.429,0,bronze],[.193,.42,.43,0,gold],
      [.219,.404,.414,0,sun],[.254,.37,.392,0,gold],[.295,.311,.321,0,bronze]
    ]);
    for(const k of sides){
      for(let i=0;i<3;i++){
        const a=[k*(.316+.021*i),h+.162-.051*i,-.031];
        const tip=[k*(.497+.078*i),h+.557-.129*i+.019*cos(t+i),-.145-i*.033];
        facet(b,a,tip,.067,i===1?gold:pearl,i===1?spark:pale);
      }
      for(const n of sides){
        span(b,[0,h+.109,.425*n],[.308*k,h+.227,.288*n],.022,.026,gold,5);
        span(b,[0,h+.267,.404*n],[.297*k,h+.272,.27*n],.021,.018,sun,4);
        jewel(b,.228*k,h+.222,.354*n,.028,spark);
      }
      jewel(b,k*.394,h+.136,.082,.084,bronze);
      jewel(b,k*.404,h+.139,.124,.057,spark);
      jewel(b,k*.377,h-.109,.098,.047,sun);
      span(b,[k*.356,h+.071,.102],[k*.377,h-.071,.098],.009,.014,gold,4);
    }
    facet(b,[0,h+.111,.42],[0,h+.449,.344],.118,gold,pale);
    facet(b,[0,h+.145,.473],[0,h+.372,.403],.068,gem,spark);
    star(b,0,h+.259,.493,.045,pearl);
    span(b,[.093,h+.307,-.051],[-.102,h+.455,-.081],.049,0,shine,5);
  }else if(hero===1){
    // A curved silk brim with a velvet cone and a small moon pendant.
    const lift=sin(t)*.018;
    const ring=(i,r,e)=>[r*cos(i*turn/20),h+e+sin(i*turn/20*2+.48)*r*r*.113,
       r*.899*sin(i*turn/20)-.08];
    for(let j=0;j<20;j++){
      const band=(r0,h0,r1,h1,c)=>b.quad(ring(j,r0,h0),ring(j,r1,h1),ring(j+1,r1,h1),ring(j+1,r0,h0),c);
      band(.205,.177,.683,.215,dark);band(.683,.215,.704,.242,gold);
      band(.704,.242,.625,.243,sun);band(.625,.243,.325,.337,cloth);
      if(j%3===1)jewel(b,...ring(j,.673,.176),.029,spark);
    }
    profile(b,0,h,0,12,[
      [.29,.432,.369,-.058],[.361,.403,.364,-.061,gold],[.447,.343,.318,-.088,purple],
      [.47,.346,.319,-.092,gold],[.59,.259,.228,-.162,cloth],
      [.682,.17,.163,-.257,fold],[.726,.107,.12,-.345,cloth]
    ]);
    const cap=[.256,h+.661+lift,-.542];
    span(b,[0,h+.695,-.31],cap,.133,.023,cloth,8);
    jewel(b,...cap,.051,sun);
    jewel(b,.275,h+.538+lift,-.546,.043,spark);
    crescent(b,0,h+.43,.304,.135,sun);
    star(b,.06,h+.425,.31,.061,spark);
    for(const k of sides){
      const x=k*.34;
      if(!cut)for(let i=0;i<4;i++){
        const u=x+k*.03*sin(i*.86+t);
        orb(b,u,h-.131*i,.11-.033*i,.084,.117,.086,i%2?base:shade);
        if(i===3)jewel(b,u,h-.131*i-.105,.082,.051,spark);
      }
      star(b,k*.226,h+.406,.177,.052,spark);
    }
  }else if(hero===2){
    // Fox ears with inset velvet and separate tufts.
    for(const k of sides){
      const tip=[k*(.417+.019*sin(t)),h+.618+.017*k*cos(t),-.122];
      const baseEar=[k*.236,h+.214,-.094];
      span(b,baseEar,tip,.168,0,shade,8);
      const inset=[tip[0]*.961,tip[1]-.071,tip[2]+.061];
      b.tri([k*.166,h+.264,.046],[k*.377,h+.193,.029],inset,base,[0,.54,.86]);
      b.tri([k*.235,h+.239,.062],[k*.338,h+.221,.053],[k*.382,h+.486,-.024],'#ff9b78',[0,.58,.83]);
      facet(b,[k*.352,h+.123,-.04],[k*.547,h+.306,-.212],.062,base,shine);
      facet(b,[k*.317,h+.098,.111],[k*.583,h+.216,.068],.048,gem,pale);
      jewel(b,k*.37,h+.123,.113,.046,spark);
    }
    for(let j=-1;j<=1;j++)facet(b,[j*.091,h+.166,.363],[j*.219,h+.339-.045*Math.abs(j),.187],.047,gem,pale);
    jewel(b,0,h+.183,.38,.038,spark);
  }else{
    // Twin comet buns with ring bands and enamel stars.
    for(const k of sides){
      const x=k*.313,z=-.197;
      orb(b,x,h+.275,z,.187,.183,.186,base,8);
      span(b,[x-.091*k,h+.209,z],[x-.058*k,h+.242,z],.193,.193,gold,10);
      for(let i=0;i<3;i++){
        const a=[x+k*.044,h+.195,z-.13];
        const q=[x+k*(.064+.07*i)+.041*sin(t+i),h-.156-i*.041,z-.216];
        span(b,a,q,.053,0,i===1?spark:shine);
      }
      star(b,x+.103*k,h+.274,-.018,.11,sun);
      star(b,x+.081*k,h+.249,-.391,.097,sun,-1);
      jewel(b,x+.104*k,h+.273,-.008,.034,spark);
      jewel(b,x+.082*k,h+.25,-.412,.031,spark);
      span(b,[k*.274,h+.129,.302],[0,h+.121,.41],.012,.009,gold,4);
    }
    star(b,0,h+.134,.421,.072,spark);
    jewel(b,0,h+.133,.43,.019,pearl);
  }
}

function mantleSigil(b,y,t,run,hero,dye){
  const [cloth,fold,dark]=dye,[spark,gem,pale]=accents[hero];
  const z=-.397-.107*run-.019*sin(t);
  if(hero===0){
    // A split solar crest, designed for the chase camera.
    for(const k of sides){
      for(let i=0;i<3;i++){
        const a=[k*(.044+i*.023),y+1.005-.051*i,z];
        const end=[k*(.344-.019*i),y+1.184-.12*i,z+.041];
        facet(b,a,end,.036,gold,i===0?spark:pale,.021);
      }
      span(b,[0,y+.998,z],[k*.256,y+1.24,-.267],.018,.021,gold,4);
    }
    jewel(b,0,y+.98,z,.122,dark);
    jewel(b,0,y+.98,z-.039,.105,gold);
    jewel(b,0,y+.98,z-.119,.072,spark);
    star(b,0,y+.978,z-.19,.051,pearl,-1);
  }else if(hero===1){
    crescent(b,0,y+.996,z-.081,.149,sun,-1);
    star(b,-.071,y+.986,z-.088,.073,spark,-1);
    for(let i=0;i<6;i++){
      const x=.266*cos(i*turn/6);
      star(b,x,y+.952+.163*sin(i*turn/6),z-.061,.029,i%2?pearl:spark,-1);
    }
  }else if(hero===2){
    satchel(b,y,run,t);
    // Orient the tip away from the feet during a stride.
    const q=[.164,y+.699,-.243],u=[.31+.079*sin(t),y+.525,-.681-run*.154];
    const v=[.46+.091*sin(t),y+.724+.083*cos(t),-.921-run*.144];
    const end=[.479+.145*sin(t),y+1.033+.052*cos(t),-1.009-run*.116];
    span(b,q,u,.072,.146,dark,7);
    span(b,u,v,.147,.201,fold,7);
    span(b,v,end,.201,0,pearl,7);
    for(const k of sides)facet(b,[v[0]+k*.099,v[1]-.062,v[2]],[v[0]+k*.206,v[1]+.119,v[2]-.034],.062,pearl,pale);
  }else{
    // Hind and fore wings use different sweep amplitudes.
    for(const k of sides){
      const flap=.145*sin(t)+.071*run;
      for(let i=0;i<4;i++){
        const base=[k*(.097+.016*i),y+1.067-.051*i,z+.021];
        const tip=[k*(.704+.232*sin(i*1.12)),y+1.678-.319*i,-.622-flap-.06*i];
        const reach=(s,j=0)=>base.map((v,a)=>v+(tip[a]-v)*s+(a===2?j:0));
        facet(b,base,tip,.106,i%2?gem:purple,i%2?spark:'#8e7bf9',.041);
        facet(b,reach(.572,-.057),reach(.995,-.021),.044,'#84ecff',spark,.013);
        span(b,base,tip,.015,.006,gold,4);
        star(b,...reach(.487,-.07),.047,sun,-1);
      }
    }
    jewel(b,0,y+1.049,z,.111,gold);
    jewel(b,0,y+1.049,z-.063,.085,spark);
  }
  // Contrasting epaulettes and front trim frame the casting hand.
  for(const k of sides){
    const x=k*.291;
    const shell=hero===0?gold:hero===1?purple:hero===2?leather:gem;
    profile(b,x,y,0,8,[
      [1.096,.145,.16,0],[1.133,.157,.163,0,gold],[1.203,.141,.157,0,shell],[1.261,0,0,0,pale]
    ]);
    jewel(b,x,y+1.155,.161,.033,spark);
    span(b,[k*.138,y+1.184,.185],[k*.056,y+.957,.164],.015,.009,gold,4);
    span(b,[k*.074,y+.868,.161],[k*.159,y+.648,.182],.018,.027,hero===1?pale:gold,4);
    if(hero===1){
      b.quad([x*.538,y+.891,.097],[x*.89,y+.847,.078],[x*1.411,y+.384,-.23],[x*.754,y+.524,.087],cloth);
      jewel(b,x*1.411,y+.384,-.23,.038,spark);
    }
  }
  jewel(b,0,y+1.061,.184,.056,gold);
  jewel(b,0,y+1.061,.206,.039,spark);
  star(b,0,y+.773,.225,.06,pale);
}

// Tapered spans with the rings orthogonal to the axis. Apexes use triangle fans.
function span(b,a,z,r,s,color,n=6){
  const x=z[0]-a[0],y=z[1]-a[1],w=z[2]-a[2],d=hypot(x,y,w),h=hypot(x,y);
  if(d<.00001)return;
  const u=h?[y/h,-x/h,0]:[1,0,0],v=[-w*u[1]/d,w*u[0]/d,(x*u[1]-y*u[0])/d];
  color=tint(color);
  const pts=circle(n);
  const pt=(p,k,i)=>{
    const [c,s]=pts[i%n];
    return [p[0]+k*(u[0]*c+v[0]*s),p[1]+k*(u[1]*c+v[1]*s),p[2]+k*(u[2]*c+v[2]*s)];
  };
  let lo=pt(a,r,0),hi=pt(z,s,0);
  for(let i=1;i<=n;i++){
    const l=pt(a,r,i),k=pt(z,s,i);
    if(r&&s)b.quad(lo,l,k,hi,color,flat(lo,l,k));
    else if(r)b.tri(lo,l,z,color,flat(lo,l,z));
    else b.tri(a,k,hi,color,flat(a,k,hi));
    lo=l;hi=k;
  }
}

// Sections are [height, width radius, depth radius, forward offset, shade].
function profile(b,x,y,z,n,sections){
  let prior;
  const cs=circle(n);
  for(const [h,w,d,q,color] of sections){
    const ring=cs.map(([u,v])=>[x+w*u,y+h,z+q+d*v]);
    if(prior){
      const c=tint(color);
      // Tangents along the profile smooth the round silhouette without
      // sanding away the distinct changes in slope at a cuff or a brim.
      const smooth=n>=8&&b.smooth;
      const normals=smooth&&cs.map(([u,v],j)=>{
        const X=ring[j][0]-prior[j][0],Y=ring[j][1]-prior[j][1],Z=ring[j][2]-prior[j][2];
        const tx=(w||prior[0][0]-x)*v,tz=(d||prior[0][0]-x)*u;
        const nx=Y*tz,ny=-Z*tx-X*tz,nz=Y*tx;
        const m=1/(hypot(nx,ny,nz)||1);
        return [nx*m,ny*m,nz*m];
      });
      for(let j=0;j<n;j++){
        const k=(j+1)%n;
        if(smooth){
          if(prior[0][0]!==x)b.smooth(prior[j],ring[j],prior[k],c,normals[j],normals[j],normals[k]);
          if(w)b.smooth(prior[k],ring[j],ring[k],c,normals[k],normals[j],normals[k]);
        }
        else if(!w)b.tri(prior[j],ring[j],prior[k],c,flat(prior[j],ring[j],prior[k]));
        else if(prior[0][0]===x)b.tri(prior[j],ring[j],ring[k],c,flat(prior[j],ring[j],ring[k]));
        else b.quad(prior[j],ring[j],ring[k],prior[k],c,flat(prior[j],ring[j],ring[k]));
      }
    }
    prior=ring;
  }
}

function orb(b,x,y,z,w,h,d,c,n=6){
  if(n>=8){
    profile(b,x,y,z,n,[
      [-h,0,0,0],[-.815*h,.61*w,.61*d,0,c],[-.42*h,.926*w,.926*d,0,c],
      [0,w,d,0,c],[.42*h,.926*w,.926*d,0,c],[.815*h,.61*w,.61*d,0,c],[h,0,0,0,c]
    ]);
    return;
  }
  profile(b,x,y,z,n,[
    [-h,0,0,0],[-.38*h,w,d,0,c],[.38*h,w,d,0,c],[h,0,0,0,c]
  ]);
}
function jewel(b,x,y,z,r,c){
  span(b,[x,y-r*1.55,z],[x,y,z],0,r,c,5);
  span(b,[x,y,z],[x,y+1.55*r,z],r,0,c,5);
}

function mantle(b,y,run,t,dye,hero=0,job=null){
  const [cloth,fold,shade]=dye;
  const [silk,accent,glow,trim]=vocations[job]||[fold,fold,accents[hero][0],sun];
  // The same curved surface drives the stitched hem and the star at its centre.
  const hem=(u,v,o=0)=>[
    u*(.276+.178*v)+.066*v*v*sin(t+.7),
    y+1.24-(hero===1?.867:hero===2?.557:.71)*v-.14*v*(1-Math.abs(u))+.038*v*sin(t+2*u),
    -.188-.132*v-.048*cos(u*6)-(.22*run+.1)*v*v-.05*v*sin(t+3*u)-o
  ];
  const cols=[-1,-.93,-.61,-.36,0,.36,.61,.93,1];
  const lines=[0,.42,.82,.89,.94,1];
  for(let j=0;j<lines.length-1;j++)for(let i=0;i<cols.length-1;i++){
    const u=cols[i],w=cols[i+1],v=lines[j],q=lines[j+1];
    let color=[gold,cloth,shade,cloth,cloth,shade,cloth,gold][i];
    if(j===3)color=gold;
    if(j===4)color=job===null?shade:silk;
    b.quad(hem(u,v),hem(w,v),hem(w,q),hem(u,q),color);
  }
  const p=(x,v)=>hem(x,v,.036);
  // A split comet motif that stays visible below the satchel.
  for(const k of sides){
    const a=p(.79*k,.57),z=p(0,.865);
    b.quad(a,p(.36*k,.735),z,p(.38*k,.67),gold,[0,0,-1]);
    b.tri(p(.73*k,.52),p(.51*k,.55),p(.46*k,.625),sun,[0,0,-1]);
  }
  jewel(b,...hem(0,.725,.049),.038,job===null?moon:glow);
  // Tapered, curling scarf, split end.
  function ribbon(s,k){
    return [s*(.69+.24*sin(.61*t)+run*.16),1.26+y+.084*k-.18*s+.12*sin(t-7*s)*s,
      -.202-s*(.61+run*.25)-.075*k*s];
  }
  for(let i=0;i<8;i++){
    const s=i/8,q=(i+1)/8;
    const fill=i===6?trim:i===5?glow:accent;
    b.quad(ribbon(s,1),ribbon(q,1),ribbon(q,-1),ribbon(s,-1),fill,[0,.65,-.76]);
    if(job!==null){
      const inset=(u,v)=>{const p=ribbon(u,v);p[2]-=.004;return p};
      b.quad(inset(s,-1),inset(q,-1),inset(q,-.55),inset(s,-.55),silk,[0,.65,-.76]);
    }
  }
  b.tri(ribbon(1,1),ribbon(1.2,1),ribbon(1,0),accent);
  b.tri(ribbon(1,0),ribbon(1.2,-1),ribbon(1,-1),silk);
}

// Paired half-planes give a feather a ridge and separate the vanes.
function plume(b,x,y,z,dx,h,d,c,light){
  const along=(v,w=0)=>[x+dx*v-h*w,y+v*h+w*dx+.046*sin(v*PI),z+v*d+.02*cos(v*PI)];
  for(let i=0;i<5;i++){
    const u=.2*i,v=u+.2;
    for(const k of sides){
      const tip=along(v,.19*k*sin(v*PI)),a=along(u,.19*k*sin(u*PI));
      const m=along(u),n=along(v);m[2]+=.03;n[2]+=.03;
      b.quad(m,n,tip,a,k===1?c:light,[0,.5,.86]);
    }
  }
  span(b,[x,y,z],along(.83),.012,.005,sun,4);
}

// Stylized eyes are layered toward the front of the face to preserve their
// expression even when the character is small against a busy background.
function eyes(b,x,y,z,r,t,iris='#155464',anger=false){
  const blink=cos(t-.81)>.9994;
  const dot=(x,y,z,w,h,c,n=10)=>{
    const pts=circle(n),center=[x,y,z+r*.061],color=tint(c);
    const p=i=>{
      const dx=w*r*pts[i%n][1];
      return [x+dx,y+h*r*pts[i%n][0],z-.31*dx*Math.sign(x)];
    };
    let prev=p(0);
    for(let i=1;i<=n;i++){
      const next=p(i);
      b.tri(center,next,prev,color,[0,0,1]);
      prev=next;
    }
  };
  for(const k of sides){
    const u=k*x;
    if(blink){
      span(b,[u-.85*r,y,z],[u+.85*r,y,z],.22*r,.17*r,ink,5);
    }else{
      dot(u,y,z+.22*r,1.09,1.287,'#fff5da',14);
      dot(u,y+.04*r,z+.315*r,.885,1.244,'#1a142c',14);
      dot(u,y-.495*r,z+.409*r,.697,.57,iris);
      dot(u,y-.26*r,z+.516*r,.483,.55,'#1f172d');
      dot(u-.284*r,y+.48*r,z+.594*r,.31,.33,[1.4,1.41,1.46],8);
      dot(u+.31*r,y-.661*r,z+.55*r,.125,.138,[1.4,1.41,1.46],6);
      span(b,[u-k*.412*r,y+1.15*r,z+.326*r],[u+k*1.16*r,y+1.04*r,z+.226*r],.212*r,.057*r,ink,4);
    }
    if(anger)span(b,[u-.83*r*k,y+.74*r,z+.47*r],[u+1.22*r*k,y+1.69*r,z+.276*r],.27*r,.072*r,ink,4);
  }
}

function satchel(b,y,run,t){
  const z=-.37-.058*run-.013*sin(t);
  // Rolled indigo blanket, leather loops and brass fasteners.
  b.box(0,y+.799,z,.393,.326,.214,leather);
  b.box(0,y+.813,z-.106,.346,.31,.072,'#a55231');
  b.box(0,y+.981,z-.142,.393,.126,.052,'#cc7641');
  span(b,[-.294,y+1.139,z],[.294,y+1.139,z],.091,.091,'#338c99',10);
  for(const a of sides){
    b.box(.122*a,y+.847,z-.181,.044,.285,.033,leather);
    b.box(.122*a,y+.898,z-.199,.052,.058,.014,gold);
    span(b,[.1*a,y+1.139,z],[.148*a,y+1.139,z],.097,.097,leather,10);
    orb(b,.289*a,y+1.139,z,.02,.091,.09,'#73cebb');
    orb(b,.308*a,y+1.139,z,.014,.043,.047,'#204058');
  }
  jewel(b,0,y+.998,z-.164,.058,gold);
  jewel(b,0,y+.998,z-.2,.032,moon);
}

// New details use the same material palette and pose builder as legacy heroes.
const irises=[null,'#24dec0','#bf76f9','#ffac40','#69c7ff','#ff73aa','#ae643f'];
function hairStyle(b,h,t,cut,[base,shade,shine],[cloth,fold],cat=false){
  if(!cut)return;
  // A curved lock with a single tapered highlight running along the ridge.
  const lock=(points,radii,c,side=1)=>{
    let prior;
    // Use a common section at every bend. That keeps the ribbon closed
    // as the hair sways, including in the side view of the turntable.
    for(let i=0;i<points.length;i++){
      const a=points[i],q=points[Math.max(0,i-1)],p=points[Math.min(points.length-1,i+1)],r=radii[i];
      const dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2],d=hypot(dx,dy,dz)||1;
      const nx=dx/d,ny=dy/d,nz=dz/d,length=hypot(ny,nz)||1;
      const uy=nz/length,uz=-ny/length;
      const ring=circle(8).map(([u,v])=>[a[0]-r*v*length,a[1]+r*(u*uy-v*nx*uz),a[2]+r*(u*uz+v*nx*uy)]);
      if(prior)for(let j=0;j<8;j++){
        const k=(j+1)%8,shade=j===(side===1?0:4)?shine:c;
        if(r)b.quad(prior[j],prior[k],ring[k],ring[j],shade);
        else b.tri(prior[j],prior[k],a,shade);
      }
      prior=ring;
    }
  };
  for(const k of sides){
    if(!cat){
      const p=[.223*k,h+.245,.146],q=[.314*k,h+.072,.204];
      if(cut===1){
        // Complementary curls. Framing locks trail over the mantle and
        // separate from the back layer, so the waves read in profile.
        lock([p,q,[.327*k,h-.19,.212],[.237*k,h-.387,.32],[.326*k,h-.512,.335],[.377*k,h-.472,.316]],
          [.111,.099,.077,.067,.038,0],base);
        for(let j=0;j<4;j++){
          const a=.19+j*.39,x=k*.345*cos(a),z=-.086-.244*sin(a),y=h-.535-.201*sin(a),s=.045*sin(t+j);
          lock([[x*.87,h+.17,z],[x,h-.113,z-.04],[x*1.28,h-.32,z-.088],[x*1.09+s,y,z-.203],[x*1.42+s,y-.104,z-.129]],
            [.094,.128,.117,.091,0],j===1?shade:base,-1)
        }
      }else if(cut===2){
        const root=[k*.327,h-.056,.111];
        lock([p,q,root],[.094,.095,.08],base);
        for(let i=0;i<7;i++){
          const x=k*(.331+.019*sin(i+t)+.022*(i%2)),r=.096-.006*i;
          orb(b,x,h-.083-.067*i,.151+.022*i,r,r*1.22,r,i%2?base:shade,7);
          span(b,[x-.047*k,h-.05-.067*i,.215+.02*i],[x+.047*k,h-.099-.067*i,.245+.019*i],.013,.006,i%2?shine:base,4);
        }
        jewel(b,k*.345,h-.535,.302,.052,gold);
        lock([[k*.345,h-.548,.302],[k*.385,h-.691,.298]],[.062,0],base);
      }else if(cut!==5){
        lock([p,q,[k*.26,h-.212,.218]],[.091,.077,0],base);
      }else{
        lock([p,[k*.321,h+.087,.204],[k*.317,h+.009,.17]],[.087,.067,0],base)
      }
    }
    if(cut===4){
      const x=k*(cat?.424:.345),y=h+.254,z=-.135;
      orb(b,x,y,z,.177,.19,.171,base,9);
      for(let j=0;j<8;j++){
        const a=j*PI/4;
        orb(b,x+.15*cos(a),y+.15*sin(a),z,.046,.054,.059,j%2?shade:shine)
      }
      for(const n of sides){
        const s=z+n*.168;
        jewel(b,x,y,s,.048,gold);
        for(let j=0;j<5;j++){
          const a=j*turn/5;orb(b,x+.071*cos(a),y+.071*sin(a),s,.043,.043,.027,pearl);
        }
      }
    }
  }
  if(cut===3){
    const tip=.117*sin(t);
    lock([[0,h+.266,-.207],[0,h+.374,-.442],[-.049,h+.224,-.623],[tip,h-.161,-.694],[.11+tip,h-.422,-.623],[.176+tip,h-.31,-.57]],
      [.138,.139,.165,.124,.084,0],base,-1);
    for(const k of sides){
      facet(b,[0,h+.343,-.399],[.271*k,h+.467,-.517],.087,cloth,fold,.109)
      jewel(b,.123*k,h+.356,-.344,.039,gold)
    }
  }
  if(cat){
    for(const k of sides){
      if(cut===1)lock([[.356*k,h+.029,.06],[.389*k,h-.163,.138],[.314*k,h-.464,.278]],[.107,.081,0],base);
      if(cut===2)for(let j=0;j<5;j++)orb(b,.391*k,h-.055-.077*j,.124+.026*j,.068,.081,.066,j===4?gold:j%2?base:shade);
      if(cut===5)facet(b,[.294*k,h+.009,.21],[.534*k,h+.089,.13],.057,base,shine);
    }
    return;
  }
  if(cut!==1){
    // Back layers curl down to the collar and cover the nape.
    for(let i=0;i<10;i++){
      const angle=(i+.5)*PI/10,x=.329*cos(angle),z=-.061-.31*sin(angle);
      lock([[x*.65,h+.287,z*.61],[x,h+.105,z],[x*.98,h-.089,z*1.032],
        [x*.83+.041,h-(cut===5?.16:.247),z*.942]],[.068,.081,.063,0],i%4===0?shade:base,-1);
    }
  }
  // Soft crescent of swept bangs. The eye sockets remain clear at every angle.
  for(let j=-2;j<3;j++){
    const x=j*.101,edge=Math.abs(j),length=cut===5?.109:.209;
    lock([[x*.68,h+.32,.111],[x,h+.229,.277-edge*.039],[x+.062,h+.119,.35-edge*.039],
      [x+.116,h+.242-length+.014*edge,.393-edge*.046]],[.077,.093,.06,0],j===1?shine:base)
  }
}

function headdress(b,h,t,adorn,cat=false){
  if(adorn<2)return;
  h+=cat?.087:0;
  if(adorn===2){
    for(let i=0;i<16;i++){
      const a=i*PI/8;
      const center=[.409*cos(a),h+.201+.018*sin(a*4),.413*sin(a)];
      const tip=[.436*cos(a+.463),h+.262+.025*cos(a*3),.433*sin(a+.463)];
      facet(b,center,tip,.061,'#106350','#47c284',.061);
      if(i%2)orb(b,...center,.043,.043,.043,'#ce1647')
      else jewel(b,...center,.039,gold)
    }
    for(const k of sides)orb(b,.042*k,h+.204,.429,.056,.051,.052,'#ee2f4f',8);
    orb(b,0,h+.264,.412,.049,.049,.051,'#ff6072',8);
  }else if(adorn===3){
    // Crimson knitted stocking cap with a curved tip, ermine and golden piping.
    profile(b,0,h,0,18,[[.121,.351,.385,0],[.162,.462,.46,0,pearl],[.269,.44,.445,-.018,pearl],
      [.28,.423,.43,-.016,gold],[.414,.336,.335,-.056,'#d1193b'],[.548,.198,.195,-.092,'#f43b4a'],[.618,0,0,-.155,'#f84c53']])
    for(let i=0;i<20;i++)orb(b,.406*cos(i*PI/10),h+.192,.412*sin(i*PI/10),.077,.08,.069,pearl);
    span(b,[0,h+.496,-.098],[.183,h+.554,-.101],.129,.097,'#d1193b',9);
    span(b,[.183,h+.554,-.101],[.399,h+.37,-.077],.097,.035,'#eb2444',9);
    orb(b,.414,h+.337+.023*sin(t),-.076,.112,.12,.116,pearl,10);
    star(b,0,h+.371,.376,.107,sun)
  }else if(adorn===4){
    const p=a=>[.451*cos(a),h+.547+.069*sin(a)+.023*cos(t),.416*sin(a)];
    for(let i=0;i<24;i++){
      const a=i*PI/12;
      span(b,p(a),p(a+PI/12),.018,.018,lamp,5);
      if(i%6===0)star(b,...p(a),.089,sun)
    }
  }else if(adorn===5){
    for(const k of sides){
      function horn(u,v,r,s,c=bronze){
        const p=([x,y,z])=>[k*x,h+y,z];
        span(b,p(u),p(v),r,s,c,7);
      }
      const a=[.276,.237,-.075],q=[.479,.424,-.065],z=[.562,.568,-.108];
      horn(a,q,.067,.052);horn(q,z,.052,.038);horn(z,[.543,.735,-.067],.039,0,gold);
      horn(q,[.406,.661,.006],.043,0,gold);horn(z,[.69,.672,-.088],.033,0,sun);
      span(b,[k*.568,h+.567,-.061],[k*.612,h+.396,-.025],.009,.008,sun,4);
      orb(b,k*.612,h+.361,-.025,.061,.076,.061,'#db2152',8);
      star(b,k*.612,h+.367,.044,.032,sun)
    }
  }
}

function facialDetail(b,h,mark,hair,cat=false){
  const [base,shadow,shine]=hair;
  const z=cat?.486:.451,w=cat?.159:.128,y=cat?h+.018:h-.02;
  for(const k of sides){
    if(mark===1){
      for(const [x,dy,d] of [[.155,-.097,.354],[.202,-.114,.328],[.223,-.087,.316],[.184,-.079,.342]])
        orb(b,k*x,h+dy,cat?.431:d,.012,.01,.009,shadow,5)
    }else if(mark===2){
      if(k===1)crescent(b,.198,h-.101,cat?.43:.347,.044,sun);
      else star(b,-.181,h-.106,cat?.433:.354,.039,sun);
    }else if(mark===3){
      for(let i=0;i<3;i++)span(b,[k*(.16+i*.024),h-.121,cat?.432:.356-.011*i],[k*(.178+i*.024),h-.09,cat?.433:.358-.011*i],.008,.005,'#fd617e',4)
    }else if(mark===4){
      const r=w*.866,pt=a=>[k*(w+r*cos(a)),y+r*sin(a),z-.039*cos(a)];
      for(let i=0;i<16;i++)span(b,pt(i*PI/8),pt((i+1)*PI/8),.01,.01,i<8?gold:sun,5);
      span(b,[0,y+.019,z+.046],pt(PI),.011,.009,gold,4)
      span(b,pt(0),[k*.357,y+.04,.081],.009,.01,gold,5)
    }else if(mark===5){
      const p=[k*.224,h-.076,cat?.331:.23],q=[k*.123,h-.223,cat?.353:.294];
      span(b,p,q,.056,.096,shadow);
      span(b,q,[0,h-.412,.292],.097,.014,base);
      span(b,[k*.169,h-.216,.348],[k*.051,h-.335,.331],.024,0,shine)
    }
  }
}

function face(b,y,t,style,form=0,tone=0,hue=0,dye=dyes[0],look={}){
  const {cut=0,iris=0,mark=0,build=0,adorn=0}=look;
  const rural=style==='farmer',sage=style==='orra',scout=style==='ranger',smith=style==='smith',hero=style==='hero'||rural;
  const skin=sage?'#c1815e':scout?'#a96047':smith?'#db9160':skinTones[tone]||skinTones[0];
  const hair=sage?['#fff6e9','#b7c9ce','#fffefa']:scout?['#4c2a55','#312345','#9c4d6a']:
      smith?['#b94225','#672631','#fa903a']:locks[hue]||locks[0];
  const [base,shadow,shine]=hair;
  const cheek=sage?'#ad5944':scout?'#cc6758':hero?['#ff8f8d','#d76261','#a24045','#923947'][tone]||'#fc8574':'#fc8574';
  const h=1.582+y;
  profile(b,0,h,.069,16,[
   [-.277,0,0,.068],[-.226,.199,.169,.094,skin],[-.14,.288,.236,.054,skin],
   [.017,.325,.298,.011,skin],[.165,.296,.254,.005,skin],[.245,0,0,0,skin]
  ]);
  eyes(b,.128,h-.02,.348,hero?.071:.063,t,scout?'#e09b3c':hero?irises[iris]||['#199aac','#a675fa','#41ac58','#5eaaff'][form]:'#288c8c',smith);
  // Flushed cheeks and the upturned mouth.
  for(const k of sides){
    orb(b,.196*k,h-.106,.292,.047,.024,.022,cheek);
    if(hero){
      if(!mark){
        star(b,.209*k,h-.101,.316,.014,sun);
        star(b,.173*k,h-.114,.32,.008,pearl);
      }
      if(build===1){
        span(b,[k*.169,h+.031,.37],[k*.236,h+.083,.331],.012,0,ink,5);
        span(b,[k*.179,h+.015,.37],[k*.233,h+.042,.339],.011,0,ink,5);
        span(b,[k*.337,h-.086,.13],[k*.35,h-.237,.172],.009,.01,gold,4);
        jewel(b,k*.35,h-.243,.177,.034,sun);
        jewel(b,k*.35,h-.245,.192,.023,accents[form][0]);
      }
      span(b,[.071*k,h+.097,.345],[.185*k,h+.105,.324],.014,.006,shadow,4);
    }
    span(b,[0,h-.163,.359],[k*.048,h-.141,.356],.009,.007,hero&&tone>1?'#51182b':'#792446',4);
    orb(b,k*.307,h-.04,.06,.059,.072,.04,skin);
  }
  if(hero)facialDetail(b,h,mark,hair);
  // Crown of hair with a descending fringe and tapered locks around the back.
  profile(b,0,h,-.042,14,[
   [-.228,0,0,0],[-.143,.344,.29,-.056,shadow],[.104,.394,.347,-.024,base],
   [.254,.337,.294,0,base],[.321,.224,.214,0,base],[.372,0,0,0,shine]
  ]);
  if(cut){
    hairStyle(b,h,t,cut,hair,dye);
  }else for(let i=0;i<=10;i++){
    const a=i*PI/10;
    const q=[.302*cos(a),h+.16,-.069-.272*sin(a)];
    const u=[.341*cos(a),h+.044*sin(i*2)-.003,-.07-.311*sin(a)];
    const p=[.35*cos(a+.169),h-.221-(hero&&form===1?.128:0)-.027*sin(4*i+t),-.08-.357*sin(a+.145)];
    span(b,q,u,.091,.081,i%3?base:shine,5);
    span(b,u,p,.084,0,i%3?base:shadow,5);
    if(hero&&i%3!==0){
      const q=[u[0]*1.085,u[1]+.137,u[2]*1.146];
      span(b,q,[p[0],p[1]+.052,p[2]-.023],.013,0,shine,4);
    }
  }
  if(!smith&&!cut){
    for(let i=-2;i<3;i++){
      const a=i*.108;
      const u=[a,h+.221,.252-Math.abs(a)*.33];
      const v=[a-.018,h+.166,.32-.34*Math.abs(a)];
      const end=[a-(i<0?.09:-.031),h+.091-.091*(i===0)-.025*(i===2),.387-Math.abs(a)*.36];
      span(b,u,v,.112,.086,i===1?shine:base);
      span(b,v,end,.09,0,i===1?shine:base);
    }
    for(const k of sides){
      span(b,[.279*k,h+.151,.151],[k*.329,h-.074,.17],.101,.069,base);
      span(b,[k*.329,h-.07,.17],[k*.265,h-.236,.184],.073,0,shine);
    }
  }
  if(adorn)headdress(b,h,t,adorn);
  else if(rural&&form===0)strawHat(b,h,t,dye);
  else if(hero)regalia(b,h,t,form,hair,dye,cut);
  if(sage){
    orb(b,0,h+.269,-.238,.196,.189,.18,base,9);
    for(const k of sides){
      for(let j=0;j<4;j++)orb(b,k*(.33+.024*sin(j*3.16+t)),h-.07-.093*j,.17,.068,.089,.074,j%2?base:shadow);
      jewel(b,.323*k,h-.41,.19,.049,gold);
      span(b,[0,h+.178,.377],[k*.293,h+.215,.224],.024,.019,gold);
      plume(b,k*.237,h+.203,.207,.17*k,.213,-.055,'#d89b41',sun);
      span(b,[k*.149,h+.149,.307],[k*.244,h+.106,.289],.019,.008,base,4);
    }
    jewel(b,0,h+.173,.398,.073,gold);
    jewel(b,0,h+.173,.436,.051,moon);
  }
}

export {span,profile,orb,jewel,eyes,plume};

// Class equipment shares the existing pose cache. Animated props use the
// actual hand and shoulder positions for each stride, cast and greeting.
const vocations=[
  ['#392163','#9e50f0',[1.19,.56,1.62],'#f1bffd'],
  ['#243159','#cf7636',[1.45,.78,.24],'#ffe59b'],
  ['#211f41','#b02745',[1.35,.19,.27],'#ffb194'],
  ['#12544f','#009e81',[.24,1.28,.71],'#ceffbf']
];
function tabard(b,y,t,run,job) {
  const [dark,mid,gem,trim]=vocations[job];
  const edge=(u,s,h=0)=>[
    (.079+.074*s)*u+s*s*(.029*sin(t)+.055*run*sin(t*2)),
    y+.884-(job===2?.25:job===1?.28:.414)*s+.079*s*Math.abs(u),
    .206+.063*s+.129*run*s+.027*sin(t)*s+h
  ];
  for(const k of sides){
    b.quad(edge(k,0),edge(k,1),edge(0,1),edge(0,0),k<0?dark:mid,[0,0,1]);
    b.quad(edge(k,0,.004),edge(k,1,.006),edge(.845*k,1,.009),edge(.845*k,0,.01),gold,[0,0,1]);
    b.quad(edge(k,1,.007),edge(0,1,.012),edge(0,.929,.012),edge(k,.929,.007),trim,[0,0,1]);
    const x=k*.294;
    if(job===1){
      // Gilded blue enamel plates with a swept rim.
      profile(b,x,1.121+y,0,8,[
        [-.071,.171,.186,0],[0,.202,.213,0,gold],[.083,.188,.211,0,dark],
        [.103,.182,.206,0,sun],[.169,.119,.158,0,mid],[.193,0,0,0,gold]
      ]);
      jewel(b,x,1.168+y,.223,.037,gem);
      facet(b,[.351*k,1.091+y,0],[.585*k,1.341+y,-.131],.079,gold,sun);
      facet(b,[.339*k,1.07+y,-.121],[.51*k,1.229+y,-.249],.065,mid,gold);
    }else if(job===2){
      for(let i=0;i<2;i++){
        const h=y+1.077-i*.079;
        facet(b,[x,h,.013],[k*(.613-.044*i),h+.149,-.184],.085,dark,i?gem:mid,.132);
      }
    }else if(job===3){
      for(let i=0;i<3;i++){
        const z=.127-i*.128;
        facet(b,[x,y+1.085,z],[k*(.51+.034*i),1.231+y-i*.027,z-.033],.069,i===1?mid:trim,i===1?gem:pearl);
      }
    }
  }
  star(b,...edge(0,.626,.022),job===2?.044:.061,gem);
  jewel(b,0,y+.875,.229,.031,gem);
}

function astrolabe(b,hand,t,cast) {
  const [dark,mid,gem,trim]=vocations[0];
  const [u,v,w]=hand,x=u-.2,y=v+.412+.048*sin(t),z=w+.014;
  span(b,[u,v+.031,w],[u,v+.109,w],.044,.114,dark);
  span(b,[u,v+.108,w],[u,v+.151,w],.113,.118,gold);
  // A suspended amethyst with two intersecting orbital bands.
  const r=cast?.178:.119;
  span(b,[x,y-r*1.64,z],[x,y,z],0,r,mid,7);
  span(b,[x,y,z],[x,y+r*1.5,z],r,0,gem,7);
  star(b,x,y,z+r,.053,trim);
  for(const k of sides){
    const phase=k*.61+.19*sin(t),s=sin(phase),c=cos(phase);
    const pt=(a,width)=>{
      const j=.243*cos(a),q=width*sin(a);
      return [x+j*c-q*s,y+j*s+q*c,z+.171*sin(a)];
    };
    for(let i=0;i<16;i++){
      const a=i*turn/16,l=(i+1)*turn/16;
      b.quad(pt(a,.114),pt(a,.093),pt(l,.093),pt(l,.114),k<0?gold:trim,[0,.2,1]);
    }
    jewel(b,...pt(k*t,.103),.037,gem);
    star(b,x+.272*k,y+.176*k,z,.05,trim);
  }
}

function grimoire(b,hand,t) {
  const [x,v,z]=hand,y=v+.078+.039*sin(t+.33);
  // Raised page edges, a plum binding and an ivory ribbon bookmark.
  for(const k of sides){
    const page=(u,w,h)=>[x+.226*k*u,y+u*.117-w*.115+h,z+.144*w];
    const leaf=(size,h,c)=>b.quad(page(0,-size,h),page(size,-size,h),page(size,size,h),page(0,size,h),c,[0,.74,.61]);
    leaf(1.08,0,purple);leaf(1,.02,sun);leaf(.97,.033,pearl);
    b.quad(page(0,1,.02),page(1,1,.02),page(1,1,0),page(0,1,0),gold);
    b.quad(page(1,-1,.021),page(1,1,.021),page(1,1,0),page(1,-1,0),sun);
    for(let j=0;j<4;j++){
      const p=j*.335-.55;
      if(k>0&&j<2)continue;
      b.quad(page(.16,p,.037),page(j===3?.62:.86,p,.037),page(j===3?.62:.86,p+.065,.037),page(.16,p+.065,.037),purple);
    }
    if(k>0){
      const rune=(u,w)=>page(u,w,.041);
      for(const m of sides){
        b.tri(rune(.48,-.845),rune(.48+m*.117,-.391),rune(.48+m*.323,-.391),purple);
        b.tri(rune(.48,.086),rune(.48+m*.117,-.391),rune(.48+m*.323,-.391),purple);
      }
    }
  }
  b.quad([x,y-.076,z+.154],[x+.047,y-.056,z+.154],[x+.061,y-.247,z+.17],[x+.029,y-.28,z+.17],'#d74e68');
}

// A bowed, riveted sun crest. Edges are nested inside the same local frame,
// giving the shield a readable outline even from the chase camera.
function aegis(b,hand,t,cast) {
  const [base,amber,glow,pale]=vocations[1];
  const [u,v,w]=hand,x=u-.077,y=v+.052,z=w+.123;
  const a=cast?-.042:-.446+.052*sin(t),c=cos(a),s=sin(a);
  const pos=(i,j,d)=>[x+i*c+d*s,y+j,z+d*c-i*s];
  const shape=[[0,.451],[.185,.34],[.347,.303],[.34,.085],[.273,-.149],[0,-.424],[-.273,-.149],[-.34,.085],[-.347,.303],[-.185,.34]];
  const p=(i,r,h)=>pos(shape[i%10][0]*r,shape[i%10][1]*r,h);
  for(let i=0;i<10;i++){
    const rim=(r,h,q,g,col)=>b.quad(p(i,r,h),p(i+1,r,h),p(i+1,q,g),p(i,q,g),col);
    rim(1,-.085,1,0,bronze);
    rim(1,0,.925,.039,pale);
    rim(.925,.039,.8,.047,gold);
    rim(.8,.047,.743,.062,amber);
    b.tri(p(i,.743,.062),p(i+1,.743,.062),pos(0,0,.123),i%2?base:'#344987');
    b.tri(p(i,1,-.085),p(i+1,1,-.085),pos(0,0,-.028),base,[0,0,-1]);
    if(i%2===0)jewel(b,...p(i,.877,.05),.017,glow);
  }
  for(const k of sides){
    for(let j=0;j<3;j++){
      const root=pos(.043*k,.017-j*.046,.135);
      const end=pos((.232-.023*j)*k,.21-.089*j,.112);
      facet(b,root,end,.034,gold,j?amber:pale,.016);
    }
  }
  facet(b,pos(0,-.261,.104),pos(0,.309,.104),.116,amber,gold);
  facet(b,pos(0,-.128,.165),pos(0,.211,.165),.072,gold,glow);
  star(b,...pos(0,.019,.23),.066,pearl);
}

function shadowPlumes(b,hand,t,k,cast) {
  const [x,y,z]=hand,[base,red,hot,pale]=vocations[2];
  const sweep=cast?.26+.074*cos(t):-.21+.056*sin(t);
  const skew=k<0?1:-1;
  const p=(i,j,d)=>[x+k*(i-j*sweep),y+j+i*sweep,z+d];
  facet(b,p(0,.18,.041),p(.088,-.102,.087),.086,base,red,.085);
  jewel(b,...p(.039,.051,.144),.052,hot);
  for(let n=0;n<2;n++){
    const a=p(.031-n*.015,.065-.068*n,.039),q=p(.316-.056*n,.004-.155*n,.132+n*.021);
    const u=p(.32-.052*n,.205-.226*n,.16);
    const tip=p(.596-.074*n,.389-.267*n+skew*.021,.074);
    const edge=p(.283-.05*n,.085-.185*n,.192);
    b.tri(a,q,edge,red);b.tri(a,edge,u,base);
    b.tri(q,tip,edge,hot);b.tri(u,edge,tip,red);
    b.tri(a,q,u,red,[0,0,-1]);b.tri(q,tip,u,hot,[0,0,-1]);
    facet(b,edge,tip,.025,pale,hot,.013);
    facet(b,a,q,.042,red,hot,.026);
  }
}

function bloomstaff(b,hand,t,cast) {
  const [dark,green,glow,pale]=vocations[3];
  const [u,v,w]=hand;
  const lean=-.314+.044*sin(t),tip=cast?.71:-.112;
  const stem=(h,q=0)=>[u+lean*h+q,v+h,w+tip*h];
  span(b,stem(-.72),stem(.66),.029,.048,dark,7);
  span(b,stem(-.748),stem(-.657),.016,.043,gold);
  span(b,stem(.133),stem(.571),.041,.055,gold);
  for(const k of sides){
    span(b,stem(.43),stem(.67,k*.166),.039,.029,green,5);
    span(b,stem(.67,k*.166),stem(.843,k*.196),.032,0,gold,5);
    facet(b,stem(.38),stem(.561,k*.263),.067,green,glow);
  }
  const [x,y,z]=stem(.883);
  const length=cast?.304:.238+.029*sin(t);
  for(let i=0;i<6;i++){
    const a=i*turn/6+PI*.5;
    facet(b,[x,y,z],[x+length*cos(a),y+length*sin(a),z+.064],.081,i%2?pearl:pale,i%2?glow:pearl,.042);
  }
  jewel(b,x,y,z+.084,.117,green);
  jewel(b,x,y,z+.154,.078,glow);
  star(b,x,y,z+.228,.062,pearl);
}

function sprite(b,hand,t) {
  const [u,v,w]=hand,x=u+.105,y=v+.287+.074*sin(t),z=w+.031;
  const [,green,glow,pale]=vocations[3];
  const flap=.124*cos(t);
  for(const k of sides){
    facet(b,[x,y,z],[x+.162*k,y+.145,z+flap],.063,green,glow,.03);
    facet(b,[x,y,z],[x+.114*k,y-.096,z+flap],.047,green,pale,.021);
  }
  jewel(b,x,y,z+.052,.039,lamp);
  star(b,x+.135,y+.194,z,.036,pale);
}

// The four travellers leave their weapons behind on the quiet islands.
// Woven straw, a stitched bib and a basket with a curved willow handle
// follow the same hands and stride poses as the adventuring kit.
function strawHat(b,h,t,dye){
  const [cloth,fold]=dye;
  profile(b,0,h,0,28,[
    [.155,.237,.25,-.022],[.131,.528,.506,-.021,'#996040'],
    [.138,.567,.545,-.021,'#baa05e'],[.154,.578,.552,-.021,'#ffe099'],
    [.163,.56,.552,-.02,'#ffd990'],[.179,.44,.443,-.02,'#edba71'],
    [.184,.394,.395,-.02,'#ce8958'],[.217,.407,.403,-.021,cloth],
    [.276,.393,.396,-.027,fold],[.285,.389,.385,-.028,'#f7cd81'],
    [.379,.324,.341,-.047,'#cf914c'],[.433,.219,.215,-.062,'#efb970'],
    [.442,0,0,-.073,'#ffdca1']
  ]);
  for(let j=0;j<9;j++){
    const a=j*turn/9;
    orb(b,.325+cos(a)*.074,h+.261+sin(a)*.076,.279,.035,.044,.032,j%2?pearl:'#fff2b4');
  }
  orb(b,.325,h+.261,.294,.052,.053,.037,'#df8a42',8);
  for(const k of sides)plume(b,.32,h+.23,.266,k*.09,.146+.027*sin(t),-.057,'#438a58','#badb70');
  for(let i=0;i<10;i++)star(b,.43*cos(i*turn/10),h+.237,.41*sin(i*turn/10)-.022,.026,sun,i<5?1:-1);
}
function wicker(b,[x,y,z],job,t){
  z+=.012;
  const pt=i=>[x+.226*cos(i),y+.043-.2*(1-sin(i)),z];
  for(let i=0;i<10;i++)span(b,pt(PI*i/10),pt(PI*(i+1)/10),.016,.016,'#915537');
  profile(b,x,y,z,14,[
    [-.364,0,0,0],[-.35,.187,.156,0,'#69383b'],[-.321,.219,.179,0,'#a76037'],
    [-.278,.231,.184,0,'#e69a57'],[-.258,.235,.186,0,'#f2c47a'],
    [-.219,.241,.193,0,'#bf723e'],[-.207,.244,.196,0,'#f6b86a'],
    [-.15,.244,.2,0,'#c78042'],[-.134,.253,.208,0,sun],
    [-.114,.252,.206,0,'#deb16c'],[-.111,0,0,0,'#75423c']
  ]);
  for(let i=0;i<10;i++){
    const a=turn*i/10;
    span(b,[x+.208*cos(a),y-.331,z+.173*sin(a)],[x+.248*cos(a),y-.128,z+.205*sin(a)],.012,.014,'#a76037',4);
  }
  for(let i=0;i<3;i++){
    const a=turn*i/3+.64;
    const p=[x+.13*cos(a),y-.107,z+.119*sin(a)];
    orb(b,...p,.084,.086,.089,['#c982f1','#f98045','#d9385d','#5fb079'][job],8);
    span(b,[p[0],p[1]+.066,p[2]],[p[0]-.028,p[1]+.114,p[2]],.017,.011,leather,4);
    plume(b,p[0],p[1]+.077,p[2],.08,.042,.02,'#4d8638','#bfde5d');
  }
}
function workwear(b,y,t,run,dye,hero,job,build){
  const [cloth,fold,dark]=dye;
  const [silk,accent,gem,trim]=vocations[job];
  // Rolled collar and brass snaps. The bearer keeps a class brooch.
  profile(b,0,y,0,16,[
    [.623,.241,.184,0],[.66,.252,.202,0,dark],[.846,.197,.166,0,cloth],
    [.93,.185,.161,0,leather],[1.117,.248,.196,0,'#f9e0b2'],
    [1.244,.245,.142,0,'#f8edc8'],[1.358,.101,.098,.024,'#e6ba9f']
  ]);
  profile(b,0,y,0,14,[
    [1.185,.212,.174,.013],[1.224,.267,.21,.018,accent],
    [1.264,.26,.215,.018,fold],[1.302,.24,.207,.021,cloth],[1.319,.164,.164,.021,accent]
  ]);
  jewel(b,0,y+1.228,.24,.046,gold);
  jewel(b,0,y+1.227,.252,.032,gem);
  for(const k of sides){
    span(b,[.093*k,y+.944,.167],[.177*k,y+1.205,.118],.032,.034,'#704039');
    span(b,[.177*k,y+1.205,.118],[.167*k,y+1.24,-.319],.034,.027,leather);
    orb(b,k*.116,y+1.016,.176,.022,.022,.014,sun);
    span(b,[.156*k,y+.635,.143],[.158*k,y+.828,.133],.009,.009,fold,4);
  }
  b.box(0,y+.859,.165,.114,.082,.022,gold);
  b.box(0,y+.876,.182,.069,.049,.016,leather);
  if(build!==1){
    b.box(-.084,y+.682,.188,.144,.113,.031,dark);
    b.box(-.084,y+.768,.211,.151,.031,.013,fold);
    star(b,-.085,y+.738,.225,.033,trim);
  }
  satchel(b,y,run*.2,t);
  // The twin ends trail behind a walking character.
  for(const k of sides){
    const point=(i,s)=>[k*i*.32+s*.051,y+1.286-i*.22+.042*sin(t-6*i),-.157-i*(.533+run*.15)-s*.017];
    for(let j=0;j<6;j++)b.quad(point(j/6,-1),point(j/6,1),point((j+1)/6,1),point((j+1)/6,-1),j===4?trim:k===1?accent:cloth,[0,.58,-.81]);
  }
}
function tailoring(b,y,t,run,dye,job,build){
  if(!build)return;
  const [cloth,fold,shade]=dye,[,accent,gem,trim]=vocations[job];
  if(build===1){
    // Fluted skirt with a raised scalloped hem. Keep the stride visible.
    const pleat=(a,v)=>{
      const d=1+.052*cos(10*a),r=.193+.162*v;
      return [r*d*cos(a),y+.886-.339*v+.016*v*sin(2*t+3*a)+.026*v*cos(5*a),
        r*d*sin(a)+run*v*.03];
    };
    for(let i=0;i<30;i++){
      const a=turn*i/30,c=turn*(i+1)/30;
      for(const [u,v,col] of [[0,.72,i%3===1?shade:cloth],[.72,.84,fold],[.84,.89,gold],[.89,1,accent]]){
        b.quad(pleat(a,u),pleat(c,u),pleat(c,v),pleat(a,v),col,[cos(a),.4,sin(a)]);
      }
      if(i%6===0)jewel(b,...pleat(a,.76),.021,trim);
    }
    for(const k of sides){
      const x=k*.155;
      facet(b,[0,y+1.211,.298],[x,y+1.29,.32],.079,fold,accent);
      facet(b,[.039*k,y+1.195,.284],[x,y+1.04,.228],.04,cloth,fold);
    }
    jewel(b,0,y+1.221,.315,.048,gold);
    jewel(b,0,y+1.221,.345,.037,gem)
  }else if(build===2){
    for(const k of sides){
      profile(b,k*.287,y,0,8,[[1.074,.139,.154,0],[1.122,.173,.192,0,gold],
        [1.199,.167,.187,0,cloth],[1.238,.135,.165,0,fold],[1.274,.061,.1,0,accent],[1.286,0,0,0,trim]]);
      star(b,k*.31,y+1.174,.193,.064,sun);
      jewel(b,k*.31,y+1.174,.209,.023,gem)
    }
  }else if(build===3){
    for(const k of sides){
      facet(b,[k*.063,y+1.156,.282],[k*.251,y+1.249,.294],.047,gold,trim);
      jewel(b,k*.21,y+1.221,.325,.027,gem);
    }
  }
}

// Bake silhouette changes into each cached pose once, leaving the feet and
// held props attached at all stride phases. Physics is independent of body.
function reshape(b,first,build){
  if(!build||!b.data)return;
  const [width,height,depth]=[[1,1,1],[.92,1.036,.965],[1.15,1.046,1.046],[.907,.889,.934]][build]||[1,1,1]
  for(let i=first;i<b.data.length;i+=9){
    b.data[i]*=width;b.data[i+1]*=height;b.data[i+2]*=depth;
    b.data[i+3]/=width;b.data[i+4]/=height;b.data[i+5]/=depth;
  }
}

const liveGear={'Dawn saber':1,'Night sword':6,'Knife':4,'Reef knife':4,'Gale bow':5,'Bomb':7};

export function actor(b,palette=0,phase=0,pose='idle',npc=false,hero=0,skin=0,hair=0,job=0,rural=false,weapon,gem,cat=false,look={}){
  const first=b.data?.length||0,build=look.build||0,gear=weapon?liveGear[weapon]:look.kit;
  if(!Number.isInteger(hero)||hero<0||hero>3)hero=0;
  if(!Number.isInteger(job)||job<0||job>3)job=0;
  const dye=npc?['#1f696e','#64dbbb','#263258']:dyes[palette]||dyes[0];
  const [cloth,fold,shade]=dye,run=+(pose==='walk'),cast=pose==='attack',wave=pose==='wave';
  const t=phase,y=run?.045*(1+cos(2*t)):.013*sin(t);
  const [silk,accent,glowTint,trim]=vocations[job];
  if(npc){
    profile(b,0,y,0,12,[
      [.015,.39,.32,0],[.07,.405,.34,0,shade],[.102,.39,.33,0,gold],
      [.37,.32,.25,0,cloth],[.413,.33,.26,0,fold],[.45,.33,.26,0,gold],
      [.87,.217,.17,0,shade]
    ]);
    b.tri([-.123,y+.84,.201],[0,y+.19,.357],[.123,y+.84,.201],sun);
    jewel(b,0,y+.5,.288,.051,moon);
  }
  for(const side of sides){
    const s=side*run*sin(t),lift=run*Math.max(0,-side*cos(t));
    if(!npc){
      // Knee leads during recovery, heel lifts on the back half of the stride.
      const x=.125*side;
      const seated=b.saddle===true;
      const foot=seated?[side*.42,.241,.052]:[x,.104+.158*lift,.269*s];
      const knee=seated?[side*.379,.537,.256]:[x,.403+y+.095*lift,.041+.114*s+.172*lift];
      span(b,[x*.81,.81+y,0],knee,.111,.087,ink);
      span(b,knee,foot,.106,.083,silk);
      span(b,knee,[knee[0],knee[1]-.076,knee[2]],.116,.117,accent);
      span(b,knee,[knee[0],knee[1]-.027,knee[2]],.12,.12,gold);
      profile(b,foot[0],foot[1],foot[2],8,[
        [-.102,.108,.17,.042],[-.064,.109,.176,.042,ink],[-.043,.109,.17,.042,gold],
        [.037,.107,.167,.038,silk],[.091,.079,.088,.003,leather]
      ]);
      b.box(foot[0],foot[1]-.009,foot[2]+.157,.129,.047,.062,leather);
      b.box(foot[0],foot[1]-.004,foot[2]+.187,.036,.04,.019,trim);
    }
    let elbow=[.307*side,1+y,-s*.142],hand=[.334*side,.776+y,.106-.293*s];
    if((cast||npc)&&side<0){
      elbow=[-.352,1+y,.212];
      if(npc)hand=[-.456,.979+y,.247];
    }
    if(rural){
      elbow=[.324*side,1.004+y,-s*.093];
      hand=side<0?[-.548,.849+y,.182-.199*s]:[.347,.791+y,.124-.277*s];
    }else if(!npc){
      if(side<0){
        const flex=cast?.062*sin(t):0;
        if(job===0)hand=[-.482,.92+y+flex,.173+(cast?.43:-.175*s)];
        if(job===1)hand=[-.408,.793+y+flex,.192+(cast?.411:-.085*s)];
        if(job===2)hand=[-.39,.811+y+flex,.161+(cast?.47:-.29*s)];
        if(job===3)hand=[-.513,.831+y+flex,.202+(cast?.32:-.155*s)];
      }else if(job===0||job===3){
        hand=[.519,.924+y+.012*sin(t),.291-.126*s];
        elbow=[.373,1+y,.026];
      }else if(job===2){
        hand=[.39,.816+y,.161-.29*s];
      }
    }
    if(wave&&side>0){
      elbow=[.466,1.289+y,.08];hand=[.532+.171*sin(t),1.564+y,.145];
    }
    const shoulder=[.214*side,1.19+y,0];
    const firstArm=b.limb?b.data.length/9:0;
    span(b,shoulder,elbow,.112,.089,rural?'#f6dbb1':cloth);
    orb(b,...shoulder,.113,.11,.135,rural?'#f6e8c4':shade,8);
    orb(b,...elbow,.088,.101,.091,rural?fold:shade);
    span(b,elbow,hand,.097,.07,npc?leather:rural?skinTones[skin]||skinTones[0]:silk);
    span(b,hand,elbow.map((v,i)=>.68*hand[i]+v*.32),.073,.092,gold);
    orb(b,...hand,.082,.096,.079,npc?'#ac6746':rural?'#934c39':ink,8);
    const firstProp=b.limb?b.data.length/9:0;
    if(gear&&!npc&&side<0){
      carry(b,gear,hand,t,cast);
      if(gem)jewel(b,hand[0]-.068,hand[1],hand[2]+.054,.052,
        gem==='Storm ruby'?[1.5,.25,.31]:gem==='Prism heart'?[1.52,.55,1.7]:gem==='Dawn opal'?lamp:cyan);
    }else if(weapon&&!npc&&side<0){
      const [u,v,w]=hand,light=gem==='Storm ruby'?[1.5,.25,.31]:gem==='Prism heart'?[1.52,.55,1.7]:gem==='Dawn opal'?lamp:cyan
      if(weapon==='Rocket'){
        span(b,[u,v+.02,w-.57],[u,v+.07,w+.85],.137,.132,ink,10)
        span(b,[u,v+.07,w+.82],[u,v+.07,w+1.16],.13,.01,'#ec6458',8)
        span(b,[u,v+.02,w-.57],[u,v+.02,w-.74],.15,.21,gold)
      }else if(weapon==='Dynamite'){
        orb(b,u,v+.16,w,.19,.23,.19,'#ec5748')
        span(b,[u,v+.3,w],[u+.08,v+.5,w],.022,.014,gold)
      }else if(weapon==='Harvest scythe'){
        span(b,[u,v-.6,w],[u,v+1.03,w],.043,.048,bronze)
        span(b,[u,v+1,w],[u,v+.89,w+.54],.14,.09,light)
        span(b,[u,v+.89,w+.54],[u,v+.52,w+.87],.09,.008,light)
      }else{
        const long=weapon==='Eclipse glaive',base=[u,v+.24,w+.22]
        span(b,[u,v-(long?.49:.12),w-(long?.44:.11)],base,.035,.045,bronze)
        span(b,[u-.18,base[1],base[2]],[u+.18,base[1],base[2]],.04,.04,gold)
        span(b,base,[u,v+(long?1.32:.63),w+(long?1.2:.58)],long?.14:.09,.005,light)
      }
      jewel(b,u-.07,v,w,.085,light)
    }else if(rural){
      if(side<0)wicker(b,hand,job,t);
      else orb(b,hand[0]-.064,hand[1],hand[2]+.031,.04,.048,.051,'#bd7547');
    }else if(!npc){
      if(side<0){
        if(job===0)astrolabe(b,hand,t,cast);
        if(job===1)aegis(b,hand,t,cast);
        if(job===3)bloomstaff(b,hand,t,cast);
      }else if(!wave){
        if(job===0)grimoire(b,hand,t);
        if(job===3)sprite(b,hand,t);
      }
      if(job===2&&!(wave&&side>0))shadowPlumes(b,hand,t,side,cast);
    }else if(side<0){
      const [u,v,w]=hand;
      span(b,[u,.035,w],[u,1.85,w],.033,.043,bronze);
      for(const a of sides){
        span(b,[u,1.43,w],[u+a*.157,1.678,w],.041,.024,gold);
        span(b,[u+a*.157,1.678,w],[u,1.86,w],.024,.018,sun);
      }
      jewel(b,u,1.65+.034*sin(t),w+.017,.103,moon);
      jewel(b,u,1.9,w,.045,lamp);
    }
    // The harbor renderer can animate a palm and stow just its carried prop.
    if(b.limb)b.limb(side,firstArm,firstProp,b.data.length/9,shoulder,hand);
  }
  if(cat&&!npc){
    const felt=locks[hair]||locks[0],fur=look.cut?felt[1]:'#39284e',cream=look.cut?skinTones[skin]||'#ffdcc1':'#ffdcc1'
    orb(b,0,y+1.61,.02,.443,.408,.405,fur,14)
    for(const k of sides){
      b.cone(.26*k,y+1.83,.03,.217,.427,fur,6,.01)
      b.cone(.26*k,y+1.89,.14,.129,.27,'#f18caa',5,.006)
      orb(b,k*.161,y+1.635,.372,.101,.116,.05,ink,9)
      orb(b,k*.161,y+1.63,.394,.088,.103,.047,irises[look.iris]||(k===1?cyan:lamp),9)
      orb(b,k*.161,y+1.63,.433,.041,.082,.019,ink,8)
      orb(b,k*.161-.023,y+1.676,.453,.025,.026,.008,pearl)
      orb(b,k*.161+.028,y+1.588,.451,.009,.009,.007,pearl)
      orb(b,k*.075,y+1.48,.41,.105,.08,.058,cream,9)
      facet(b,[.339*k,y+1.552,.104],[.501*k,y+1.519,.091],.082,fur,fur)
      facet(b,[.282*k,y+1.485,.126],[.446*k,y+1.41,.144],.075,fur,fur)
      jewel(b,.411*k,y+1.869,.153,.034,gold)
      span(b,[.344*k,y+1.894,.109],[.41*k,y+1.882,.151],.012,.009,gold,4)
      span(b,[0,y+1.46,.472],[k*.043,y+1.453,.468],.008,.008,ink,4)
      span(b,[k*.043,y+1.453,.468],[k*.076,y+1.47,.468],.008,.004,ink,4)
      for(let i=0;i<3;i++)span(b,[k*.124,y+1.48,.435],[k*.46,y+1.44+i*.055,.411],.008,.005,cream,4)
    }
    hairStyle(b,y+1.61,t,look.cut,felt,dye,true);
    facialDetail(b,y+1.61,look.mark,felt,true);
    headdress(b,y+1.61,t,look.adorn||0,true);
    orb(b,0,y+1.535,.473,.042,.032,.026,'#f18caa')
    span(b,[0,y+1.525,.477],[0,y+1.46,.472],.008,.006,ink,5);
    crescent(b,0,y+1.812,.398,.068,sun);
    star(b,.027,y+1.811,.399,.036,pearl);
    span(b,[0,y+.71,-.14],[.43,y+.43,-.52],.081,.091,fur)
    span(b,[.43,y+.43,-.52],[.55+.12*sin(t),y+.99,-.61],.091,.072,fur)
    orb(b,.55+.12*sin(t),y+.99,-.61,.091,.132,.088,cream)
  }
  if(rural){
    workwear(b,y,t,run,dye,hero,job,build);
    if(!cat)face(b,y,t,'farmer',hero,skin,hair,dye,look);
    tailoring(b,y,t,run,dye,job,build);
    reshape(b,first,build);
    return;
  }
  profile(b,0,y,0,10,[
    [.643,.25,.215,0],[.69,.251,.21,0,gold],[.887,.186,.15,0,shade],
    [.97,.193,.157,0,leather],[1.164,.269,.194,0,npc?'#f2e9d3':cloth],
    [1.27,.214,.14,0,shade]
  ]);
  b.box(0,y+.887,.157,.111,.079,.039,gold);
  orb(b,.171,y+.785,.134,.106,.112,.069,bronze);
  mantle(b,y,run,t,dye,hero,npc?null:job);
  if(!cat)face(b,y,t,npc?'orra':'hero',hero,skin,hair,dye,look);
  if(!npc)mantleSigil(b,y,t,run,hero,dye);
  if(!npc)tabard(b,y,t,run,job);
  profile(b,0,y,0,12,[
    [1.146,.264,.216,.033],[1.209,.321,.282,0,npc?fold:accent],[1.239,.326,.281,0,gold],
    [1.314,.288,.284,0,npc?fold:accent],[1.346,.237,.232,0,cloth]
  ]);
  jewel(b,0,1.213+y,.291,.057,npc?moon:glowTint);
  tailoring(b,y,t,run,dye,job,build);
  reshape(b,first,build);
}

const deep='#0c3444',pine='#146164',wave='#269b91',aqua='#4be5ba',foam='#c6ffdb';
function crown(b,side,y,z,t,windup){
  // A palm of individually forked tines; gold roots fade towards starlight.
  const p=(x,h,w)=>[x*side,h+y,w+z];
  const ember=windup?[1.95,.45,.18]:lamp;
  const root=p(.16,.195,-.055),fork=p(.357,.48,-.288),
    elbow=p(.849,.648,-.54),crest=p(1.24,.986,-.734),
    last=p(1.36,1.275,-.66);
  span(b,root,fork,.099,.106,bronze,7);
  span(b,fork,elbow,.112,.091,gold,7);
  span(b,elbow,crest,.096,.069,gold,7);
  span(b,crest,last,.077,.041,sun);
  span(b,last,p(1.27,1.575,-.5),.047,0,ember);
  const branches=[
    [fork,p(.323,.753,.081),p(.139,.897,.25),.064],
    [fork,p(.461,.837,-.32),p(.334,1.209,-.23),.079],
    [elbow,p(.739,1.042,-.54),p(.836,1.515,-.389),.079],
    [elbow,p(1.069,.744,-.113),p(1.197,1.099,.073),.059],
    [crest,p(1.519,1.126,-.827),p(1.741,1.423,-.782),.058],
    [last,p(1.619,1.541,-.79),p(1.636,1.74,-.73),.042]
  ];
  for(const [a,k,q,r] of branches){
    span(b,a,k,r,r*.61,gold,5);
    span(b,k,q,r*.66,0,ember,5);
  }
  span(b,p(.739,1.042,-.54),p(.545,1.268,-.604),.041,0,sun);
  span(b,p(1.519,1.126,-.827),p(1.606,1.385,-.99),.034,0,sun);
  for(const [j,a] of [fork,elbow,crest].entries()){
    orb(b,...a,.087,.087,.087,sun,5);
    if(j===0)continue;
    const q=[a[0]+.034*sin(t*2+j),a[1]-.228-.035*j,a[2]+.034*cos(t*2+j)];
    span(b,a,q,.009,.009,gold,3);
    jewel(b,...q,.061,windup?ember:moon);
  }
  for(let i=0;i<6;i++){
    const f=i/6*turn;
    jewel(b,...p(.887+.76*sin(f+t),1.22+.41*cos(f*3+t),.2*cos(f+t)),.015+.011*(1+sin(t+f*4)),ember);
  }
}

export function stag(b,phase=0,windup=false){
  const t=phase,heave=.039*sin(t),surge=windup?.053*sin(t*3):0;
  const head=2.82+heave+surge-(windup?.413:0);
  const nose=1.118+.034*cos(t)+(windup?.244:0);
  const fire=windup?[1.94,.43,.241]:moon;
  const pelt=windup?'#234365':pine;
  const h=1.63+heave*.6;
  // Barrel and haunches. Stifle, hock, fetlock and hoof are separate spans.
  orb(b,0,h,0,.452,.584,1.057,pelt,12);
  orb(b,0,h,-.659,.469,.576,.594,pine,10);
  for(const s of sides){
    for(const fore of [true,false]){
      const a=s*(fore?.285:.31),z=fore?.642:-.666;
      const top=[a*.82,h,z],knee=[a,1.086+heave*.5,z+(fore?-.052:.19)];
      const heel=[a*.99,.709,z+(fore?.048:-.177)];
      const foot=[a*1.127,.237,z+(fore?.023:-.142)+s*(fore?.131:.107)];
      const hoof=[foot[0],.083,foot[2]+.061];
      orb(b,a*.84,h-.06,z,.248,.549,.379,pelt,8);
      span(b,top,knee,.215,.148,pelt,7);
      span(b,knee,heel,.161,.077,deep);
      orb(b,...heel,.092,.107,.098,wave);
      span(b,heel,foot,.078,.056,deep);
      span(b,heel,heel.map((m,i)=>m+(foot[i]-m)*.126),.087,.079,gold);
      span(b,foot,hoof,.066,.093,bronze);
      orb(b,...foot,.077,.063,.077,fire);
      profile(b,hoof[0],0,hoof[2],8,[
        [.002,.104,.154,.021],[.068,.101,.148,.018,gold],[.153,.069,.084,-.041,deep]
      ]);
      for(let k=0;k<3;k++){
        const x=a*.9+s*.231;
        jewel(b,x,h+.134-k*.097,z-.081+k*.074,k===1?.054:.031,fire);
      }
    }
    // Tapered mantle of drifting fronds around the neck.
    for(let i=0;i<6;i++){
      const spread=.065*cos(i*.7+t);
      const u=[s*(.249+.056*sin(i*.67)),h+.41+i*.117,.524+i*.052];
      const m=[s*(.446+.021*i),u[1]-.182,u[2]-.195+spread];
      const q=[s*(.465-.016*i),u[1]-.488+spread,u[2]-.482+spread];
      span(b,u,m,.056,.13,i%2?wave:pine,5);
      span(b,m,q,.138,0,i%2?aqua:wave,5);
    }
    span(b,[s*.36,h+.24,-.372],[s*.516,h+.458,-.936],.101,0,wave);
    span(b,[s*.429,h+.041,-.337],[s*.551,h+.082,-.801],.112,0,aqua);
  }
  span(b,[0,h+.227,-.961],[.097*sin(t),h+.584,-1.549],.196,0,foam);
  span(b,[0,h+.293,-.954],[.105*sin(t),h+.629,-1.61],.156,0,wave);
  // Breastplate and streaming beard.
  span(b,[0,h+.154,.671],[0,head-.052,nose-.098],.493,.267,pelt,10);
  orb(b,0,h+.134,.739,.476,.677,.467,pine,10);
  for(let i=-3;i<4;i++){
    const x=i*.114,z=1.142-.145*Math.abs(i)/3;
    const k=[x,h+.198,z];
    const q=[x*1.12,h-.103,z+.05];
    const a=[x*1.44,h-.63+.105*Math.abs(i),z-.127+.083*cos(t+2*i)];
    span(b,k,q,.094,.125,i%2?aqua:wave,5);
    span(b,q,a,.126,0,i%2?wave:aqua,5);
  }
  for(const s of sides){
    span(b,[s*.378,h+.53,.703],[s*.288,h+.326,1.082],.064,.055,gold);
    span(b,[s*.288,h+.326,1.082],[0,h+.104,1.277],.056,.043,sun);
  }
  jewel(b,0,h+.091,1.266,.203,bronze);
  jewel(b,0,h+.091,1.339,.155,gold);
  jewel(b,0,h+.091,1.418,.108,fire);
  // Head silhouette has mobile ears, gilded cheek tufts, an elongated snout
  // and dark nose. All head ornaments move with the wind-up.
  orb(b,0,head,nose,.308,.349,.352,wave,10);
  span(b,[0,head-.038,nose+.14],[0,head-.304,nose+.493],.244,.133,foam,8);
  orb(b,0,head-.299,nose+.479,.151,.105,.108,deep);
  for(const s of sides){
    const tip=[s*.753,head+.356+.085*sin(t+s),nose-.071];
    const base=[s*.187,head+.087,nose-.044],inner=[s*.425,head+.136,nose+.026];
    span(b,base,inner,.049,.128,pine);
    span(b,inner,tip,.129,0,wave);
    b.tri([s*.293,head+.112,nose+.106],[s*.465,head+.23,nose+.12],
        [s*.662,tip[1]-.079,nose+.027],sun,[0,0,1]);
    span(b,[s*.208,head+.131,nose+.147],[s*.447,head+.242,nose+.117],.097,0,foam);
    span(b,[s*.229,head-.014,nose+.087],[s*.41,head-.289,nose+.063],.122,0,aqua);
    span(b,[s*.226,head+.031,nose+.236],[s*.091,head-.202,nose+.396],.039,.012,gold);
    orb(b,s*.204,head+.009,nose+.229,.1,.088,.074,deep);
    orb(b,s*.221,head+.019,nose+.29,.065,.046,.044,fire);
    crown(b,s,head,nose,t,windup);
  }
  jewel(b,0,head+.212,nose+.227,.142,gold);
  jewel(b,0,head+.218,nose+.307,.09,fire);
  jewel(b,0,head+.635+.07*cos(t),nose,.116,fire);
}

// Round-handed villagers. Their landmarks are a traveling stall, a brazier
// and a board of commissions, so each one carries a different trade emblem.
export function npc(b,kind,phase=0){
  if(kind==='tide'||kind==='scout'||kind==='sage')return expedition(b,kind,phase);
  const t=phase,y=.021*sin(t),rabbit=kind==='shop',smith=kind==='forge';
  const width=smith?.384:.289;
  const cloth=rabbit?'#3687ae':smith?'#8e3226':'#268269';
  const trim=rabbit?'#ffe2a4':smith?'#603441':'#b6de6a';
  const fur='#fff3dc',coral='#f68382';
  for(const k of sides){
    const x=width*.55*k;
    span(b,[x,.132,0],[x,.687+y,0],.119,.141,ink);
    span(b,[x,.13,0],[x,.364,0],.132,.153,rabbit?fur:leather);
    span(b,[x,.331,0],[x,.365,0],.15,.154,gold);
    orb(b,x,.124,.062,.14,.123,.207,rabbit?fur:bronze);
    const arm=[k*(width+.046),.87+y,.049];
    const palm=[k*(width+.085),.939+y+.04*sin(t+k),.302];
    span(b,[k*width*.83,1.163+y,0],arm,smith?.154:.118,.098,cloth);
    orb(b,...arm,.109,.134,.138,trim);
    span(b,arm,palm,.1,.08,leather);
    orb(b,...palm,.105,.1,.108,rabbit?fur:bronze);
    if(rabbit){
      const a=palm[0],h=palm[1];
      if(k===1){
        span(b,[a,h+.02,.297],[a-.043,h+.276,.26],.022,.084,'#fb6b2f');
        for(let j=-1;j<=1;j++)span(b,[a-.043,h+.225,.26],[a-.033+.082*j,h+.415,.268],.044,0,j?'#95d743':'#389e5c');
      }else{
        orb(b,a,h+.19,.302,.137,.169,.12,'#e46850');
        span(b,[a,h+.32,.303],[a,h+.392,.302],.056,.064,gold);
        jewel(b,a,h+.2,.417,.056,lamp);
      }
    }
  }
  profile(b,0,y,0,12,[
   [.441,width+.087,.314,0],[.51,width+.081,.313,0,gold],
   [.776,width,.231,0,cloth],[.882,width+.01,.24,0,leather],
   [1.12,width+.045,.26,0,cloth],[1.222,width-.022,.197,0,trim],[1.31,0,0,0,cloth]
  ]);
  b.box(0,y+.782,.247,.125,.088,.033,gold);
  jewel(b,0,y+1.144,.254,.071,moon);
  if(rabbit){
    b.box(0,.675+y,-.334,.786,.724,.429,bronze);
    for(const k of sides){
      b.box(k*.245,.677+y,-.555,.09,.711,.059,gold);
      b.box(k*.381,.83+y,-.355,.085,.359,.297,'#bd7248');
      orb(b,.349*k,1.357+y,-.289,.123,.167,.13,k===1?'#8b59c9':'#df6547');
    }
    orb(b,0,1.424+y,0,.37,.326,.292,fur,12);
    orb(b,0,1.306+y,.167,.307,.139,.154,fur,10);
    for(const k of sides){
      const start=[.154*k,1.6+y,-.043],mid=[.244*k,1.871+y,-.09],tip=[k*(.29+.066*sin(t+k)),2.119+y,-.168];
      span(b,start,mid,.092,.112,fur,8);
      span(b,mid,tip,.113,.048,fur,8);
      orb(b,...tip,.049,.047,.041,fur);
      span(b,[.198*k,1.697+y,.02],[.244*k,1.871+y,.014],.038,.067,coral);
      span(b,[.244*k,1.871+y,.014],[tip[0],tip[1]-.04,-.093],.067,0,coral);
      orb(b,.203*k,1.354+y,.256,.049,.021,.031,coral);
      span(b,[0,1.333+y,.331],[.033*k,1.309+y,.33],.008,.006,leather,4);
      span(b,[.033*k,1.309+y,.33],[.064*k,1.322+y,.323],.006,.005,leather,4);
    }
    eyes(b,.133,1.448+y,.283,.061,t,'#a35433');
    orb(b,0,1.355+y,.326,.04,.03,.032,'#ed656f');
    profile(b,0,y,0,12,[
     [1.594,.324,.293,0],[1.628,.335,.319,0,cloth],[1.658,.324,.31,0,gold],
     [1.749,.235,.221,-.033,cloth],[1.808,0,0,-.03,trim]
    ]);
    jewel(b,0,1.679+y,.309,.068,lamp);
    return;
  }
  if(smith){
    face(b,y,t,'smith');
    b.box(0,.536+y,.258,.427,.584,.084,'#814133');
    b.box(0,.717+y,.31,.29,.137,.035,'#b46841');
    for(let i=-3;i<=3;i++){
      const u=i*.083;
      span(b,[u,1.448+y,.293-Math.abs(u)*.352],[u*.699,1.03+y+Math.abs(u),.343],.084,0,i%2?'#8b3224':'#c94b24');
    }
    for(const k of sides){
      span(b,[0,1.476+y,.373],[k*.264,1.403+y,.351],.077,0,'#f5803f');
      orb(b,k*.157,1.816+y,.217,.144,.146,.09,gold,9);
      orb(b,k*.157,1.816+y,.267,.111,.11,.087,'#1d3d54',9);
      orb(b,k*.157-.03,1.863+y,.341,.041,.029,.025,moon);
      orb(b,.364*k,1.121+y,0,.172,.173,.234,'#594565');
    }
    jewel(b,0,1.192+y,.348,.047,gold);
  }else{
    face(b,y,t,'ranger');
    mantle(b,y,0,t,[cloth,trim,'#123b48']);
    profile(b,0,y,0,14,[
      [1.721,0,0,0],[1.738,.548,.454,0,'#184349'],[1.779,.559,.454,0,gold],
      [1.845,.411,.381,-.001,cloth],[1.913,.349,.297,-.037,leather],[2.021,.209,.2,-.094,cloth],
      [2.071,0,0,-.233,trim]
    ]);
    plume(b,.314,y+1.852,.094,.285,.301,-.131,'#bf345f','#ff9280');
    jewel(b,.303,y+1.836,.187,.06,lamp);
    span(b,[-.394,.842+y,.366],[.409,1.057+y,.329],.07,.07,'#ffdeb0',8);
    span(b,[-.071,.93+y,.348],[.04,.958+y,.348],.081,.081,'#a53e37',8);
    jewel(b,0,.959+y,.409,.053,gold);
  }
}

// Members of the lighthouse expedition carry instruments identifying their job.
function expedition(b,kind,t){
  const y=.017*sin(t),sage=kind==='sage',tide=kind==='tide';
  const cloth=sage?'#7645a1':tide?'#203469':'#287068',trim=sage?'#e2bdfe':tide?'#d53352':'#ffa538';
  const metal=sage?'#ac6036':gold,fur='#eb6c35';
  const width=sage?.381:tide?.271:.25;
  const ring=(x,h,z,r,w,col)=>{
    const pt=(i,q)=>[x+q*cos(turn*i/14),h+q*sin(turn*i/14),z];
    for(let i=0;i<14;i++)b.quad(pt(i,r),pt(i+1,r),pt(i+1,r-w),pt(i,r-w),col,[0,0,1]);
  };
  profile(b,0,y,0,10,[
    [sage?.121:.46,width*1.2,.31,0],[sage?.194:.53,width*1.21,.306,0,metal],
    [.612,width*1.103,.277,0,cloth],[.803,width,.24,0,cloth],[.882,width+.014,.254,0,leather],
    [1.13,width+.066,.278,0,cloth],[1.215,width,.226,0,trim],[1.266,0,0,0,cloth]
  ]);
  b.box(0,y+.806,.247,.141,.08,.036,gold);
  if(!sage)mantle(b,y,0,t,[cloth,trim,ink]);
  for(const k of sides){
    const x=width*k*.56;
    const hand=[k*(width+.075),.87+y+.051*sin(k+t),.312];
    const elbow=[k*(width+.107),.845+y,.062];
    if(!sage){
      span(b,[x,.54+y,0],[x,.144,0],.124,.092,ink);
      span(b,[x,.154,0],[x,.36,0],.113,.127,leather);
      span(b,[x,.302,0],[x,.343,0],.134,.14,metal);
    }
    orb(b,x,.126,.106,.13,.126,.184,leather);
    span(b,[width*.869*k,1.149+y,0],elbow,.144,.094,cloth);
    span(b,elbow,hand,.115,.091,trim);
    orb(b,...hand,.096,.096,.1,sage?'#cf9465':tide?'#b76843':fur);
    for(let j=0;j<3;j++)jewel(b,k*.098,y+1.047-.097*j,.288,.021,gold);
    if(tide){
      orb(b,k*.275,1.18+y,0,.166,.084,.19,gold);
      for(let j=0;j<4;j++){
        const a=.107+.076*j;
        span(b,[k*.334,1.15+y,a-.213],[k*.379,1.045+y,a-.232],.027,.017,sun,4);
      }
    }
    if(sage){
      span(b,[0,1.09+y,.279],[k*.271,.201+y,.254],.023,.011,gold);
      star(b,k*.148,.49+y,.308,.045,sun);
    }
  }
  if(sage){
    face(b,y,t,'lens',0,1,2);
    // White tufted hair, double ocular and a polished solar lens in a gilded frame.
    for(const k of sides){
      orb(b,k*.317,y+1.634,-.112,.144,.166,.173,'#dfeaff');
      span(b,[k*.08,y+1.475,.306],[k*.237,y+1.354,.301],.071,0,pearl);
      ring(k*.132,1.56+y,.411,.12,.019,metal);
      ring(k*.132,1.56+y,.415,.107,.006,gold);
      span(b,[k*.25,1.558+y,.409],[k*.315,1.539+y,.11],.014,.012,gold,4);
    }
    span(b,[-.031,y+1.559,.413],[.031,y+1.559,.413],.017,.012,metal,5);
    profile(b,0,y,0,10,[
      [1.806,.423,.39,0],[1.862,.413,.398,0,metal],[1.99,.301,.328,0,cloth],[2.021,.301,.295,0,gold],[2.048,0,0,0,trim]
    ]);
    jewel(b,0,y+1.902,.392,.062,moon);
    span(b,[-.461,y+.809,.312],[-.461,y+1.094,.312],.041,.047,bronze);
    ring(-.461,y+1.246,.353,.218,.033,gold);
    ring(-.461,y+1.246,.353,.181,.027,'#32a3bc');
    star(b,-.461,y+1.25,.36,.091,moon);
    for(let i=0;i<3;i++)b.box(.465,y+.898+.059*i,.343,.32,.062,.252,i%2?leather:trim);
  }else if(tide){
    face(b,y,t,'sailor',0,2,4);
    // A high crowned navigator's cap, bright pinion and brass astrolabe.
    profile(b,0,y,0,16,[
      [1.724,0,0,.071],[1.765,.426,.446,.051,ink],[1.794,.431,.441,.061,gold],
      [1.838,.428,.402,0,cloth],[1.925,.468,.398,-.01,pearl],[2.016,.431,.346,-.066,pearl],
      [2.068,.301,.246,-.081,pearl],[2.091,0,0,-.086,pearl]
    ]);
    jewel(b,0,1.949+y,.388,.11,gold);jewel(b,0,1.95+y,.445,.064,cloth);
    star(b,0,1.947+y,.512,.063,cyan);
    plume(b,.343,y+1.87,.108,.246,.333,-.213,trim,'#ff8889');
    for(const k of sides){
      for(let i=0;i<4;i++)orb(b,k*(.316+.025*sin(i*4+t)),y+1.465-.109*i,.114,.082,.101,.078,i%2?'#2dc1ae':'#155582');
      jewel(b,.316*k,y+1.079,.114,.043,gold);
    }
    const h=.892+y+.044*sin(t);
    ring(0,h,.428,.316,.036,gold);ring(0,h,.428,.263,.015,sun);
    star(b,0,h,.434,.215,cyan);jewel(b,0,h,.447,.061,moon);
    for(let i=0;i<8;i++){
      const p=i*turn/8+t;
      jewel(b,.289*sin(p),h+.289*cos(p),.432,.025,i%2?lamp:cyan);
    }
  }else{
    // Finn, the rust-furred trail guide. A lantern floats in an open frame.
    const h=1.466+y;
    orb(b,0,h,0,.36,.324,.284,fur,12);
    orb(b,0,h-.072,.13,.321,.183,.199,pearl,9);
    for(const k of sides){
      const tip=[k*.349,h+.48+.033*cos(t),-.074];
      span(b,[k*.224,h+.154,-.018],tip,.129,0,fur,7);
      b.tri([k*.142,h+.237,.095],[k*.313,h+.178,.081],[k*.327,h+.409,-.032],leather,[0,0,1]);
      span(b,[k*.169,h-.086,.048],[k*.431,h-.039,-.12],.156,0,pearl);
      span(b,[k*.134,h-.161,.059],[k*.344,h-.246,-.083],.112,0,pearl);
      span(b,[0,h-.129,.328],[k*.048,h-.152,.319],.013,.009,leather,5);
    }
    eyes(b,.127,h+.016,.303,.066,t,'#278b87');
    orb(b,0,h-.089,.322,.042,.029,.027,ink);
    profile(b,0,y,0,12,[
      [1.126,.288,.179,0],[1.186,.31,.286,0,trim],[1.247,.286,.271,0,trim],[1.281,.23,.195,0,gold]
    ]);
    span(b,[.124,.544+y,-.192],[.449,.427+y,-.501],.077,.157,fur);
    span(b,[.449,.427+y,-.501],[.594,.719+y,-.621],.157,.181,fur);
    span(b,[.594,.719+y,-.621],[.526,.991+y,-.656],.181,0,pearl);
    const x=-.442,z=.383;
    span(b,[x,.069,z],[x,1.866+y,z],.026,.033,bronze);
    span(b,[x,1.816+y,z],[x-.26,1.816+y,z],.034,.031,gold);
    const u=x-.209+.039*sin(t),a=1.462+y;
    for(const k of sides)span(b,[u+k*.124,a+.156,z],[u-.026,a+.342,z],.009,.012,gold,4);
    orb(b,u,a,z,.109,.152,.102,lamp);
    for(const k of sides){
      span(b,[u,a+.107*k,z],[u,a+.186*k,z],.151,.054,leather);
      span(b,[u+.127*k,a-.108,z],[u+.127*k,a+.108,z],.011,.014,gold,4);
    }
    jewel(b,0,y+1.185,.28,.048,lamp);
  }
}


// The island cast have fixed silhouettes and outfits so a character can be
// recognised across the square before their nameplate comes into view.
export function islandResident(b,id,t){
  if(id==='pipkin')return npc(b,'shop',t);
  if(id==='flint')return npc(b,'forge',t);
  if(id==='finch')return npc(b,'tide',t);
  if(id==='lark')return npc(b,'bounty',t);
  if(id==='ivo')return npc(b,'sage',t);
  const [palette,hero,skin,hair,job]={
    mira:[2,0,2,1,3],clove:[0,2,1,0,1],rosie:[3,0,0,3,2],pearl:[1,3,3,2,0]
  }[id]||[0,0,0,0,0];
  actor(b,palette,t,'idle',false,hero,skin,hair,job,true);
}

// A folded leaf, with a central ridge and two differently lit vanes. The
// same six triangles can describe a broad cabbage leaf or a narrow petal.
function frond(b,x,y,z,a,r,w,rise,bend,base,tip){
  const u=cos(a),v=sin(a),root=[x,y,z];
  const end=[x+r*u,y+rise,z+r*v],spine=[x+.56*r*u,y+.57*rise+bend,z+.56*r*v];
  for(const s of sides){
    const edge=(d,k,h)=>[x+d*r*u-s*w*k*v,y+d*rise+bend*h,z+d*r*v+s*w*k*u];
    const low=edge(.42,.89,.54),high=edge(.79,.75,.41);
    const n=[-.29*s*v-.32*u,.87,.29*s*u-.32*v];
    b.paint(root,low,spine,base,base,tip,n);
    b.paint(low,high,spine,base,tip,tip,n);
    b.paint(high,end,spine,tip,tip,tip,n);
  }
}

function blossom(b,x,y,z,phase,crop,color){
  const rose=crop==='rose',daisy=crop==='sunflower',orchid=crop==='orchid';
  const n=daisy?14:rose?9:orchid?5:6;
  const shade=rose?'#af255f':daisy?'#ea6f24':orchid?'#9849a5':'#498cd6';
  for(let i=0;i<n;i++){
    const a=turn*i/n+phase,d=sin(a);
    const r=orchid?(i%2?.299:.224):daisy?.303:rose?.256:.292;
    const tip=daisy&&i%2?'#ffe956':orchid&&i%2?'#ffd4ee':color;
    frond(b,x,y,z,a,r,daisy?.068:orchid?.154:.104,(rose?.105:.067)-.093*d,.046,shade,tip);
    if(rose&&i%2===0)frond(b,x,y+.054,z,a+.34,.166,.093,.134-.039*d,.024,color,'#ffc0db');
    if(crop==='lily')span(b,[x,y,z],[x+.07*cos(a),y+.158,z+.07*d],.009,.013,sun,3);
  }
  if(daisy){
    orb(b,x,y+.054,z,.151,.071,.154,'#783226',8);
    for(let i=0;i<9;i++)orb(b,x+.095*cos(2.4*i),y+.107,z+.095*sin(2.4*i),.018,.019,.018,'#ed9d42',4);
  }else if(orchid){
    frond(b,x,y+.07,z,PI/2,.191,.095,.013,.061,'#ffce53','#bb2477');
    orb(b,x,y+.121,z,.057,.044,.055,sun);
  }else orb(b,x,y+(rose?.171:.084),z,.062,.054,.067,rose?'#d93970':sun,6);
}

function meadowCrop(b,x,z,phase,crop,plant,age){
  const ripe=age>=plant.days,growth=.3+.7*Math.min(age/plant.days,1),color=plant.color;
  const leafy=['cabbage','lettuce','leek'].includes(crop);
  const root=['turnip','carrot','radish','beet'].includes(crop);
  const gourd=['pumpkin','melon','squash'].includes(crop);
  const flowers=['sunflower','rose','lily','orchid','lavender','snowdrop'].includes(crop);
  const tall=crop==='corn'||flowers,low=gourd||leafy||root||crop==='pineapple';
  const shade=crop==='beet'?'#a12e54':crop==='leek'||crop==='snowdrop'?'#277765':'#276639';
  const leaf=crop==='leek'?'#6ecda0':crop==='beet'?'#65a138':gourd?'#5dae4d':'#93d846';
  const height=(low?.29:flowers?.734:tall?.832:.594)*growth*(1+.065*cos(phase));
  if(flowers)z+=.067;
  const crown=.117+height,radius=(low?.412:.353)*(.32+.68*growth);
  // Shadow on moist earth for devices that omit the moving shadow pass.
  b.disc(x,.115,z,radius*.744,'#573533',9);
  span(b,[x,.096,z],[x,crown,z],.037*growth,.021,shade,5);
  for(let i=0;i<(ripe?7:age?6:3);i++){
    const a=i*2.4+phase;
    const h=low?.115+.009*i:.127+height*(i*.101);
    const r=radius*(.95+.102*sin(i*1.52));
    frond(b,x,h,z,a,r,r*(gourd?.36:.243),(.046+.052*sin(a)+(root?.035:.091)*growth),r*.31,shade,i%2?leaf:'#63ad46');
  }
  if(!ripe){
    if(age){
      const c=growth>.7&&flowers?color:'#ddf181';
      orb(b,x,crown,z,.068,.096,.067,c);
      if(!flowers)frond(b,x,crown-.069,z,phase,.18,.069,.131,.035,shade,leaf);
    }
    return;
  }
  if(root){
    const carrot=crop==='carrot',beet=crop==='beet';
    const w=carrot?.184:.24,h=carrot?.416:.383;
    profile(b,x,0,z,10,[
      [.09,.74*w,.74*w,0],[.21,w,w,0,crop==='radish'?pearl:color],
      [h-.045,w*.81,w*.81,0,color],[h,0,0,0,color]
    ]);
    for(let i=0;i<5;i++){
      const a=phase+i*2.4;
      frond(b,x,h-.03,z,a,carrot?.112:.16,carrot?.041:.076,.164+.048*cos(a),.03,shade,beet?'#9dd156':leaf);
    }
    orb(b,x+w*.51,h-.039,z-w*.31,.049,.018,.032,beet?'#f884ad':'#ffe9bd',5);
  }else if(crop==='leek'){
    profile(b,x,.108,z,8,[[0,.119,.115,0],[.221,.088,.096,0,pearl],[.414,.072,.067,0,color]]);
    for(let i=0;i<6;i++)frond(b,x,.421,z,i*2.4+phase,.31,.062,.303+.142*cos(i*2.15),.162,'#bee380','#24725a');
  }else if(leafy){
    const violet=crop==='cabbage';
    orb(b,x,.331,z,.231,.205,.229,color,9);
    for(let i=0;i<16;i++){
      const a=phase+i*2.4,r=.362-i*.015;
      frond(b,x,.162+i*.016,z,a,r,.123,.171+.04*sin(i*4.11),.03,
        violet?'#634394':'#488938',violet?(i%2?'#c79df5':'#975bc4'):(i%2?'#caf067':'#9fd646'));
    }
  }else if(gourd){
    const squash=crop==='squash',melon=crop==='melon';
    if(squash){
      profile(b,x,0,z,10,[
        [.105,.149,.148,0],[.235,.238,.238,0,color],[.36,.204,.204,0,color],
        [.437,.132,.132,0,'#ffde65'],[.576,.124,.124,.04,color],[.62,0,0,.04,color]
      ]);
    }else{
      // Continuous flutes preserve the silhouette with a single rind mesh.
      const point=(i,y,r)=>{
        const a=i*PI/8+phase,w=(i%2?1:melon?.984:.814)*r;
        return [x+w*cos(a),y,z+w*sin(a)];
      };
      const profile=[[.111,.155],[.192,.276],[.41,.297],[.529,.232],[.603,.091],[.574,0]];
      for(let i=0;i<16;i++)for(let j=1;j<profile.length;j++){
        const a=point(i,...profile[j-1]),d=point(i+1,...profile[j-1]);
        const c=point(i+1,...profile[j]),u=point(i,...profile[j]);
        const hue=i%2?color:melon?'#318e62':'#f78521';
        if(j===5)b.tri(a,u,d,hue);else b.quad(a,u,c,d,hue);
      }
    }
    span(b,[x,.56,z],[x+.066,.706,z+.044],.05,.031,'#51773b',5);
    frond(b,x,.661,z,phase,.166,.074,.052,.025,shade,leaf);
  }else if(crop==='corn'){
    for(const k of sides){
      const u=x+.102*k,v=z+.063*k;
      orb(b,u,.659,v,.103,.206,.106,color,8);
      for(let i=0;i<4;i++)orb(b,u+.047*k,.536+.081*i,v+.074,.054,.042,.052,'#ffc032',5);
      frond(b,x,.361,z,phase+k*1.51,.29,.132,.41,.098,shade,leaf);
      span(b,[x,crown-.048,z],[x+.091*k,crown+.133,z],.025,.007,sun,4);
    }
  }else if(crop==='pineapple'){
    orb(b,x,.438,z,.211,.266,.211,color,10);
    for(let i=0;i<16;i++){
      const a=i*2.4,r=.184+.025*cos((i-7.5)*.29);
      orb(b,x+r*cos(a),.283+.02*i,z+r*sin(a),.047,.042,.048,i%2?'#dc762d':'#ffe972',4);
    }
    for(let i=0;i<11;i++)frond(b,x,.63,z,phase+i*2.4,.203-.01*i,.046,.169+.017*i,.062,shade,leaf);
  }else if(crop==='lavender'||crop==='snowdrop'){
    const white=crop==='snowdrop';
    for(let i=0;i<(white?3:5);i++){
      const a=i*2.4+phase,u=x+.161*cos(a),v=z+.161*sin(a),y=crown-.143+.077*sin(i*4.27);
      span(b,[x,.14,z],[u,y,v],.021,.012,shade,4);
      if(white){
        const t=u+.089*cos(a),d=v+.089*sin(a);
        span(b,[u,y,v],[t,y-.07,d],.014,.019,leaf,4);
        for(let j=0;j<4;j++)frond(b,t,y-.07,d,a+j*PI/2,.135,.079,-.17,.052,'#8ddaac',color);
      }else for(let j=0;j<5;j++){
        const r=.084-.009*j;
        orb(b,u+.024*cos(3*j),y+.054*j,v+.019*sin(3*j),r,.051,r,j%2?'#8856cd':color,5);
      }
    }
  }else if(flowers){
    blossom(b,x,crown,z,phase,crop,color);
  }else if(crop==='starfruit'){
    const pt=i=>{
      const a=i*PI/5+phase,r=i%2?.134:.31;
      return [x+r*cos(a),crown-.038,z+r*sin(a)];
    };
    for(let i=0;i<10;i++){
      b.tri([x,crown+.164,z],pt(i+1),pt(i),i%2?'#ffb625':color);
      b.tri([x,crown-.186,z],pt(i),pt(i+1),'#ef9627');
    }
  }else{
    // Clusters at staggered heights grow around the bush, with calyxes
    // lifted clear of the fruit so they read from the overhead camera.
    const berry=crop==='berry',pepper=crop==='pepper',pea=crop==='pea';
    const n=berry?7:3;
    for(let i=0;i<n;i++){
      const a=phase+i*turn/n,r=berry?.191:pepper?.188:.157;
      const u=x+r*cos(a),v=z+r*sin(a),y=crown-(pepper?.089:.181)+.086*sin(4*i);
      span(b,[x,crown-.124,z],[u,y+.132,v],.016,.013,shade,4);
      if(pea){
        for(let j=0;j<4;j++){
          const pitch=(j-1.5)*.11;
          orb(b,u+.063*sin(j),y+pitch,v-.78*pitch,.084,.083,.087,j%2?color:'#7fc539',7);
        }
      }else if(pepper||crop==='strawberry'){
        const w=pepper?.121:.135;
        profile(b,u,y,v,8,[
          [pepper?-.257:-.147,0,0,pepper?.137:.055],[0,w,w,0,color],[.081,w*.83,w*.83,0,color],[.121,0,0,0,color]
        ]);
        for(let j=0;j<4;j++){
          frond(b,u,y+.119,v,a+j*PI/2,.104,.042,-.025,.027,shade,leaf);
          if(!pepper)orb(b,u+.11*cos(j*1.57),y+.048,v+.11*sin(j*1.57),.016,.023,.016,sun,4);
        }
      }else{
        const w=berry?.099:.14;
        orb(b,u,y,v,w,w*.937,w,color,berry?6:8);
        for(let j=0;j<4;j++)frond(b,u,y+w,v,a+j*PI/2,w*.77,.03,-.021,.015,shade,leaf);
        orb(b,u+.044,y+w*.77,v-.046,.028,.019,.032,berry?'#e8daff':'#ffbf82',5);
      }
    }
  }
}

export function gardenBed(b,plot,plant){
  const {tilled,crop,water,age}=plot;
  const fill=water?'#5b4048':tilled?'#a06346':'#be8357';
  b.box(0,-.02,0,1.71,.092,1.71,fill);
  for(const k of sides){
    b.box(.858*k,0,0,.086,.126,1.8,'#70403c');
    b.box(.858*k,.121,0,.081,.028,1.8,'#e5ab6a');
    b.box(0,0,.858*k,1.69,.126,.086,'#97533b');
    b.box(0,.12,.858*k,1.69,.025,.077,'#f4bd7c');
    for(const j of sides){
      b.box(.841*k,.045,.842*j,.146,.154,.146,'#7d4743');
      b.disc(.841*k,.202,.842*j,.043,'#ffd984',7);
    }
  }
  if(tilled){
    for(let i=-3;i<=3;i++){
      b.box(i*.245,.073,0,.188,.026,1.56,water?'#674143':'#c08052');
      b.box(i*.245-.087,.095,0,.045,.008,1.56,water?'#8c5b51':'#d79a61');
      if(water)b.box(i*.245+.083,.105,.47*sin(i*4),.02,.006,.38,'#a2d0de');
    }
  }else{
    // A little cover crop and scattered gravel before the first till.
    for(let i=1;i<=18;i++){
      const x=.732*sin(12*i),z=.691*cos(i*6.68);
      if(i%3===0)plume(b,x,.068,z,.084,.167,.064,'#69934a','#9acf58');
      else orb(b,x,.07,z,.046,.021,.034,i%2?'#8c5445':'#e9ba7e',4);
    }
  }
  if(!plant)return;
  for(const k of sides)for(const j of sides){
    const phase=2.82*k+1.711*j;
    meadowCrop(b,k*.372+.023*sin(phase),j*.369+.021*cos(phase),phase,crop,plant,age);
  }
}


export function nestHen(b){
  const shell='#fff1ce',comb='#d94146';
  for(const s of sides){
    span(b,[s*.078,.024,.021],[s*.078,.204,.021],.024,.028,'#ed9646');
    orb(b,s*.079,.027,.067,.056,.023,.096,'#ffaa51');
    plume(b,s*.027,.31,-.12,.096*s,.185,-.213,'#ad5337','#efbd80');
  }
  orb(b,0,.267,0,.212,.198,.256,shell,11);
  orb(b,0,.453,.149,.139,.153,.138,'#fffadf',10);
  for(const s of sides){
    orb(b,s*.177,.278,-.054,.071,.128,.169,'#ffc168',8);
    orb(b,s*.082,.475,.254,.017,.024,.016,ink);
    orb(b,0,.594,.156+s*.047,.033,.056,.044,comb);
  }
  span(b,[0,.447,.251],[0,.439,.351],.054,0,'#ee9a39');
  orb(b,0,.39,.267,.03,.037,.026,comb);
}
