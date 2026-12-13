// Five wildlings and four guardians. Each function emits one immutable pose
// in local coordinates. Movement, hit radii and health belong to the server.
import {span,profile,orb,jewel,eyes,stag} from './actors.js';
const {sin,cos,PI,abs,max}=Math;
const tau=2*PI, sides=[-1,1];
const ink='#16132a',cream='#fff4c6',rose='#ff7a86',gold='#f5ae45',amber='#ba6837';
const mint=[.48,1.57,1.3],ice=[.56,1.14,1.77],sun=[1.62,1.23,.57],fire=[1.88,.28,.105];
function sparkles(b,k,y,t,r,c){
  for(let i=0;i<k;i++){
    const q=i*tau/k+t;
    jewel(b,cos(q)*r,y+.31*sin(i*8+t*2),r*sin(q),.021+.013*sin(q*4),c);
  }
}
function sprout(b,t,w){
  const hop=max(0,sin(t)),bounce=.17*hop*hop;
  const h=.425+(w?-.057:bounce),green=w?'#c8a725':'#90d84e',dark='#247644';
  const leaf=w?'#fb604b':'#39bd6b';
  profile(b,0,h,0,12,[
    [-.311,0,0,0],[-.254,.291,.255,0,dark],[-.157,.357,.316,0,green],
    [.037,.373,.322,0,green],[.228,.284,.242,0,'#c1e963'],[.307,0,0,0,green]
  ]);
  orb(b,0,h-.025,.209,.281,.201,.147,cream,10);
  for(const k of sides){
    const foot=[.157*k,.094+bounce*.68,.029+.081*k*sin(t)];
    span(b,[.131*k,h-.217,0],foot,.063,.047,dark,6);
    orb(b,...foot,.132,.089,.173,dark,8);
    span(b,[.284*k,h-.091,.044],[.549*k,h+.076+.142*hop,-.013],.102,0,leaf);
    orb(b,.183*k,h-.062,.319,.044,.022,.034,rose);
    span(b,[0,h-.089,.36],[.049*k,h-.064,.359],.012,.009,ink,4);
  }
  eyes(b,.103,h+.013,.35,.058,t,'#289451',w);
  const tip=[.082*sin(t),h+.538+.032*cos(2*t),0];
  span(b,[0,h+.27,0],tip,.036,.023,dark);
  for(const k of sides){
    const u=[tip[0]+.16*k,h+.488,-.026];
    span(b,[0,h+.369,0],u,.026,.097,dark);
    span(b,u,[tip[0]+.37*k,h+.567+.068*k*sin(t),-.041],.1,0,leaf);
  }
  for(let i=0;i<6;i++){
    const a=i*tau/6+.23*sin(t);
    orb(b,tip[0]+.103*cos(a),tip[1]+.092*sin(a),0,.064,.065,.056,w?'#ff9870':'#fff1dd',8);
  }
  orb(b,tip[0],tip[1],.037,.076,.078,.062,w?fire:sun,8);
  for(let i=0;i<7;i++){
    const a=i*tau/7;
    span(b,[.084*cos(a),h+.28,.083*sin(a)],[.274*cos(a),h+.314+.043*cos(t+i),.273*sin(a)],
      .079,0,i%2?dark:leaf,5);
  }
  sparkles(b,5,h+.285,t,.462,w?fire:mint);
}

function fox(b,t,w){
  const fur=w?'#fb703e':'#3ed5c3',shade=w?'#b62b27':'#196196',glow=w?fire:mint;
  const h=.696+.055*sin(t),z=.231;
  orb(b,0,h-.287,-.151,.235,.224,.421,shade,9);
  // Curved tail follows the body one beat late.
  let last=[0,h-.263,-.43],radius=.092;
  for(let i=1;i<=7;i++){
    const a=i/7,next=[(.307+.186*cos(t))*sin(a*2),h-.257+.74*a*a,-.431-.56*sin(1.87*a)];
    const r=i===7?0:.22*sin(2.63*a+.39);
    span(b,last,next,radius,r,i<3?shade:i<6?fur:glow,7);
    last=next;radius=r;
  }
  for(const k of sides){
    for(const fore of [-1,1]){
      const foot=[k*.153,.078+.038*max(0,k*fore*cos(t)),.24*fore-.11+.053*k*fore*sin(t)];
      span(b,[k*.147,h-.287,fore*.193-.115],foot,.107,.057,shade);
      orb(b,...foot,.077,.074,.122,cream);
    }
    span(b,[k*.088,h-.093,z],[.206*k,h-.48,z+.055],.149,0,cream);
    const base=[k*.221,h+.094,z-.046],tip=[k*.414,h+.588+.033*sin(k+t),z-.171];
    span(b,base,tip,.161,0,shade,7);
    b.tri([k*.188,h+.154,z+.115],[k*.368,h+.154,z+.024],
      [k*.392,h+.497,z-.097],glow,[0,.1,.98]);
    for(let i=0;i<3;i++){
      const a=[k*.152,h-.143-i*.041,z-.114+i*.059];
      const end=[k*(.335-.037*i),h-.218-i*.068,z-.128+i*.141];
      span(b,a,end,.069,0,i%2?cream:fur,6);
    }
  }
  orb(b,0,h,z,.321,.289,.254,fur,10);
  for(const k of sides){
    span(b,[.144*k,h-.103,z+.04],[.456*k,h-.008,z],.151,0,cream);
    orb(b,k*.14,h-.104,z+.163,.127,.088,.08,cream,8);
    span(b,[k*.147,h+.168,z+.197],[k*.282,h+.214,z+.11],.03,0,glow);
    span(b,[k*.106,h-.171,z+.19],[k*.28,h-.181,z-.071],.025,.027,gold,5);
    jewel(b,.263*k,h-.192,z-.02,.055,glow);
    span(b,[k*.178,h-.043,z+.203],[k*.278,h-.017,z+.181],.017,0,shade,5);
  }
  orb(b,0,h-.09,z+.213,.104,.077,.103,cream,8);
  orb(b,0,h-.053,z+.313,.041,.027,.033,ink,8);
  eyes(b,.128,h+.016,z+.236,.059,t,'#2e77a5',w);
  jewel(b,0,h+.144,z+.202,.052,sun);
  jewel(b,0,h-.232,z+.184,.079,glow);
  sparkles(b,8,h,t,.481,glow);
}

// Elastic wing ribs fan from one wrist. The scallops and veins use the
// same points as the membrane so the wing stays closed through the sweep.
function wing(b,k,pivot,wrist,fingers,c1,c2,bone,r,large){
  const mix=(a,z,f)=>a.map((v,i)=>v+f*(z[i]-v));
  const elbow=mix(pivot,wrist,.53);elbow[1]-=r*2.4;elbow[2]+=r;
  span(b,pivot,elbow,r*1.35,r,bone,6);
  span(b,elbow,wrist,r,r*.87,bone,6);
  orb(b,...wrist,r*1.17,r*1.17,r*1.17,gold);
  const fan=[...fingers,pivot];
  for(let i=0;i<fan.length-1;i++){
    const a=fan[i],z=fan[i+1],middle=mix(a,z,.5);
    const curve=mix(wrist,middle,.72);
    curve[2]-=r;
    const lo=mix(wrist,a,.61),hi=mix(wrist,z,.61);
    const n=[k*.21,.5,.84];
    b.tri(wrist,lo,hi,c1,n);
    b.tri(lo,curve,hi,c2,n);
    b.tri(lo,a,curve,c1,n);
    b.tri(hi,curve,z,c1,n);
    span(b,wrist,a,r*.56,r*.115,bone,5);
    if(large){
      span(b,a,curve,.019,.013,gold,4);
      span(b,curve,z,.013,.019,gold,4);
      const gem=mix(wrist,curve,.764);gem[2]+=.13;
      jewel(b,...gem,.047,sun);
      const cap=mix(wrist,a,1.094);
      span(b,mix(wrist,a,.933),cap,.051,0,gold,5);
    }
  }
  b.tri(pivot,elbow,wrist,c2,[k*.12,.5,.85]);
}

function bat(b,t,w){
  const h=.856+.12*sin(2*t),fur=w?'#983659':'#52349c',wingtip=w?'#ff623d':'#9652bd';
  for(const k of sides){
    const flap=.363*sin(t);
    wing(b,k,[k*.13,h-.108,0],[k*.473,h+.208+.475*flap,-.025],
      [[k*.917,h+.299+flap,-.088],[k*.789,h-.099+flap,-.145],
       [k*.567,h-.249+flap*.65,-.169],[k*.324,h-.218+flap*.23,-.163]],
      wingtip,'#ce73cb','#2f2857',.037,false);
    span(b,[k*.163,h+.087,.034],[k*.29,h+.401,.015],.104,0,fur);
    b.tri([k*.146,h+.157,.127],[k*.258,h+.109,.123],[k*.275,h+.342,.041],rose,[0,0,1]);
    span(b,[k*.074,h-.192,0],[k*.115,h-.343,.028],.056,.028,ink);
    for(let i=-1;i<=1;i++){
      const p=[k*.114,h-.331,.03];
      span(b,p,[k*.126+i*.029,h-.392,.064],.017,0,cream,5);
    }
    for(let j=0;j<3;j++){
      const u=[k*(.154+.033*j),h-.112+j*.049,.036];
      span(b,u,[k*(.284+.025*j),h-.18+.079*j,.07],.065,0,j%2?wingtip:fur,5);
    }
    span(b,[k*.424,h+.177+.473*flap,-.027],[k*.552,h+.358+.453*flap,-.01],.048,0,cream);
    jewel(b,k*.463,h+.16+.475*flap,.022,.051,w?fire:ice);
    jewel(b,k*.651,h+.025+.755*flap,-.031,.032,sun);
  }
  orb(b,0,h-.119,-.014,.184,.203,.151,fur,8);
  orb(b,0,h,.072,.262,.221,.191,fur,9);
  orb(b,0,h-.019,.171,.228,.146,.112,ink,9);
  eyes(b,.102,h+.006,.27,.057,t,'#e15692',w);
  for(const k of sides)span(b,[k*.047,h-.074,.282],[k*.056,h-.138,.279],.021,0,cream,5);
  for(const k of sides){
    orb(b,k*.15,h-.067,.242,.037,.016,.024,rose,8);
    span(b,[k*.155,h-.067,.104],[k*.022,h-.174,.193],.027,.014,gold);
  }
  jewel(b,0,h-.175,.193,.075,w?fire:[1.31,.46,1.68]);
  jewel(b,0,h+.148,.223,.041,gold);
  sparkles(b,3,h,t,.41,w?fire:ice);
}

function shard(b,a,z,r,body,glow){
  const p=a.map((v,i)=>v*.246+z[i]*.754);
  span(b,a,p,r,r*.733,body,5);
  span(b,p,z,r*.736,0,glow,5);
}

function golem(b,t,w){
  const shell='#384161',dark='#211f40',facet='#5b5f89',band='#b27a59',gem=w?'#e84e2b':'#415fff';
  const glow=w?fire:ice,breath=.071*sin(t),h=2.021+breath;
  for(const k of sides){
    const x=.477*k;
    profile(b,x,0,.095*k,8,[
      [.02,.417,.51,.122],[.14,.434,.536,.12,dark],[.21,.431,.525,.118,band],
      [.417,.365,.427,.041,shell],[.49,.301,.311,0,facet],[.604,.302,.33,0,dark],
      [.697,.312,.319,0,glow],[.995,.373,.37,0,shell],[1.046,.373,.366,0,band],
      [1.123,.29,.282,0,facet],[1.506+breath,.266,.287,0,dark]
    ]);
    for(const a of [-1,0,1])shard(b,[x+a*.202,.137,.498+.093*k],[x+a*.235,.367,.663+.098*k],.087,facet,gold);
    jewel(b,x,.884,.368+.091*k,.103,glow);
    const socket=[k*1.144,h+.238,0];
    orb(b,...socket,.616,.542,.659,shell,8);
    orb(b,socket[0],socket[1]+.183,0,.594,.477,.612,facet,8);
    // Sealed sun crest on each shoulder pauldron.
    jewel(b,socket[0],socket[1]+.024,.582,.257,band);
    jewel(b,socket[0],socket[1]+.024,.639,.214,dark);
    jewel(b,socket[0],socket[1]+.024,.732,.129,gem);
    jewel(b,socket[0],socket[1]+.024,.801,.079,glow);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      orb(b,socket[0]+.318*cos(a),socket[1]+.023+.36*sin(a),.531,.052,.052,.048,i%2?gold:glow,5);
    }
    // Quartz shoulder spires.
    for(let i=-1;i<3;i++){
      const a=[k*(1.161+i*.142),h+.486,-.069];
      const z=[k*(1.463+i*.285),h+1.279-.178*abs(i)+.087*sin(i+t),-.223+i*.073];
      shard(b,a,z,i===0?.193:.128,gem,glow);
    }
    const elbow=[k*1.561,h-.374,.172],wrist=[k*1.436,w?h+.725:h-1.046,.827];
    span(b,socket,elbow,.4,.313,dark,8);
    orb(b,...elbow,.328,.337,.33,band,8);
    // The hand rises in an arc and charges before a ground pulse.
    const point=q=>elbow.map((v,i)=>v+(wrist[i]-v)*q);
    for(const [a,z,r,s,c] of [[0,.23,.298,.36,shell],[.23,.29,.351,.37,glow],[.29,.63,.37,.496,shell],
      [.63,.727,.493,.511,band],[.727,.83,.494,.496,gem],[.83,.94,.496,.475,band]])span(b,point(a),point(z),r,s,c,8);
    orb(b,...wrist,.46,.432,.47,dark,8);
    for(let j=-1;j<=1;j++){
      const x=wrist[0]+j*.249;
      orb(b,x,wrist[1]-.144,wrist[2]+.268,.144,.265,.189,facet,8);
      jewel(b,x,wrist[1]-.076,wrist[2]+.446,.073,glow);
    }
    span(b,[wrist[0]-.332*k,wrist[1]-.159,wrist[2]+.113],
      [wrist[0]-.332*k,wrist[1]+.122,wrist[2]+.204],.156,.142,shell,7);
    for(let m=-1;m<=1;m++)jewel(b,x+m*.216,.361,.434+.09*k,.07,glow);
  }
  profile(b,0,h,0,10,[
    [-.849,.54,.42,0],[-.713,.683,.484,0,dark],[-.63,.714,.521,0,band],
    [-.51,.678,.529,0,gem],[-.399,.735,.568,0,dark],[.105,.984,.727,0,shell],
    [.269,.987,.711,0,facet],[.491,.731,.606,0,shell],[.562,.421,.47,0,dark]
  ]);
  jewel(b,0,h-.011,.68,.41,band);
  jewel(b,0,h-.012,.763,.314,dark);
  jewel(b,0,h-.014,.931,.223,glow);
  for(const k of sides){
    for(let i=0;i<3;i++){
      const a=[k*(.289+i*.174),h+.008+i*.061,.712-i*.034];
      span(b,a,[a[0]+k*.159,a[1]+.194,a[2]-.048],.045,.027,glow,5);
    }
  }
  profile(b,0,h,0,10,[
    [.463,.44,.39,.148],[.634,.57,.521,.166,shell],[.775,.548,.569,.161,band],
    [1.059,.567,.528,.132,dark],[1.121,.635,.617,.128,band],
    [1.287,.597,.567,.099,facet],[1.45,.411,.358,.066,shell],[1.497,0,0,0,facet]
  ]);
  for(const k of sides){
    span(b,[k*.067,h+.847,.755],[k*.424,h+.991,.55],.053,.082,glow,7);
    shard(b,[k*.369,h+1.236,.1],[k*.682,h+1.848,.122],.159,gem,glow);
    shard(b,[k*.416,h+.804,.389],[k*.507,h+.347,.557],.136,facet,gold);
  }
  shard(b,[0,h+1.337,.073],[0,h+2.073,.097],.231,gem,glow);
  jewel(b,0,h+1.173,.741,.134,glow);
  sparkles(b,13,h,t,1.193,glow);
}

function drake(b,t,w){
  const scale=w?'#ac2442':'#9b2239',slate='#2c1d44',crest=w?'#f7693d':'#ed594e';
  const fin=w?'#bd2148':'#742742',glow=w?fire:[1.75,.62,.27];
  const h=1.402+.078*sin(t),head=h+(w?1.853:1.455),nose=w?1.364:1.732;
  // Sweeping tail and dorsal sail.
  let last=[0,h,-.874],r=.441;
  for(let i=1;i<=11;i++){
    const u=i/11,next=[u*(1.053*sin(4*u+t)-.589),h-.871*sin(u*2.65),-.874-2.86*u];
    const a=.412*(1-u)+.053;
    span(b,last,next,r,a,scale,8);
    shard(b,[next[0],next[1]+a*.55,next[2]],[next[0],next[1]+a*1.69+.138,next[2]-.219],a*.516,crest,gold);
    last=next;r=a;
  }
  jewel(b,...last,.167,glow);
  orb(b,0,h,-.172,.687,.674,1.293,scale,12);
  orb(b,0,h-.084,.548,.639,.717,.751,scale,10);
  for(const k of sides){
    // Paired elbows and reverse-jointed hocks.
    for(const f of sides){
      const a=[k*.47,h,.783*f],knee=[k*.678,.806,.628*f-.191*f],heel=[k*.701,.449,.762*f-.223];
      const foot=[k*.76,.151,.998*f+.137*k];
      orb(b,...a,.338,.579,.534,scale,8);
      span(b,a,knee,.342,.223,scale,7);
      span(b,knee,heel,.224,.157,slate,7);
      orb(b,...knee,.229,.224,.241,crest,7);
      span(b,heel,foot,.169,.152,slate,7);
      orb(b,...heel,.177,.083,.196,gold,7);
      orb(b,...foot,.244,.149,.329,scale,8);
      for(let j=-1;j<=1;j++){
        const x=foot[0]+j*.143;
        span(b,[x,.137,foot[2]+.196],[x+j*.045,.016,foot[2]+.486-.064*abs(j)],.082,0,cream);
      }
    }
    // Raised wings fold forward when charging. Ridges meet in one gilt spur.
    const lift=(w?.564:0)+.184*sin(t);
    const wrist=[k*2.034,h+1.853+lift,-.348];
    const fingers=[
      [k*3.958,h+1.887+lift,-1.184],[k*3.794,h+.978+lift,-1.669],
      [k*3.141,h+.153+lift,-2.014],[k*2.283,h-.269+lift*.7,-1.77],
      [k*1.413,h-.477+lift*.32,-1.18]
    ];
    wing(b,k,[k*.472,h+.193,.06],wrist,fingers,fin,crest,slate,.162,true);
    shard(b,wrist,[k*2.36,wrist[1]+.56,-.376],.103,gold,sun);
    for(let i=0;i<4;i++){
      const a=[k*(.61+.321*i),h+.221+.364*i,-.04-.072*i];
      span(b,a,[a[0]+k*.619,a[1]+.116,a[2]-.822],.166,0,i%2?gold:crest);
    }
  }
  const neck=[0,h+.565,1.074];
  span(b,[0,h,.381],neck,.67,.522,scale,10);
  span(b,neck,[0,head,nose-.075],.532,.352,scale,10);
  const chin=[0,head-.209,nose+.162];
  for(let i=0;i<7;i++){
    const q=i/6;
    const y=h-.292+q*(chin[1]-h+.259),z=1.211+q*(nose-.88)+.154*sin(q*PI);
    orb(b,0,y,z,.354-.115*q,.192,.126,i%2?gold:'#fa803e',8);
    for(const k of sides){
      const u=[k*(.35-.087*q),y,z-.291],p=[k*(.722+.136*sin(i+t)),y+.102,z-.788];
      span(b,u,p,.168,0,i%2?crest:scale);
      span(b,u,[u[0]+k*.076,y-.278,z-.247],.067,0,gold,5);
    }
  }
  orb(b,0,head,nose,.5,.498,.56,scale,10);
  const jawY=head-(w?.559:.307);
  span(b,chin,[0,jawY,nose+.754],.246,.169,slate,9);
  orb(b,0,jawY,nose+.725,.24,.137,.204,gold,9);
  span(b,[0,head-.041,nose+.187],[0,head-.139,nose+.783],.328,.209,crest,9);
  orb(b,0,head-.132,nose+.758,.274,.154,.202,crest,9);
  if(w){
    orb(b,0,head-.351,nose+.731,.19,.129,.184,fire,7);
    sparkles(b,11,head-.367,t,.811,fire);
  }
  for(const k of sides){
    orb(b,k*.153,head-.099,nose+.913,.058,.036,.037,ink);
    for(let j=0;j<3;j++)span(b,[k*.225,head-.22,nose+.396+.162*j],
      [k*.207,head-.37-.011*j,nose+.399+.151*j],.043,0,cream,5);
    // Swept horns, luminous inset eyes and a swept crest.
    const base=[k*.284,head+.246,nose-.095],elbow=[k*.722,head+.716,nose-.616];
    span(b,base,elbow,.181,.111,amber,7);
    span(b,elbow,[k*.807,head+1.206,nose-.87],.115,0,sun,7);
    for(let j=0;j<3;j++){
      const v=.26+j*.185,p=base.map((a,i)=>a+(elbow[i]-a)*v);
      orb(b,...p,.176-j*.012,.149-j*.012,.145-j*.012,gold,6);
    }
    for(let j=0;j<4;j++){
      const y=head+.208-.122*j;
      const p=[k*.329,y,nose+.143],tip=[k*(.889-.039*j),y+.411-.198*j,nose-.381];
      shard(b,p,tip,.144,j%2?fin:crest,glow);
    }
    orb(b,.313*k,head+.073,nose+.35,.164,.143,.113,ink,8);
    orb(b,.325*k,head+.064,nose+.429,.124,.087,.077,glow,8);
    orb(b,.329*k,head+.071,nose+.497,.025,.071,.021,ink,5);
    span(b,[k*.178,head+.109,nose+.47],[k*.561,head+.288,nose+.183],.065,.044,gold,7);
    const baseWhisker=[k*.206,head-.156,nose+.775],arc=[k*.586,head-.413,nose+.633];
    span(b,baseWhisker,arc,.036,.023,gold,5);
    span(b,arc,[k*1.12,head-.228+.154*sin(t+k),nose+.073],.025,0,sun,5);
  }
  for(let j=0;j<4;j++){
    const a=[0,head+.27,nose+.176-j*.126];
    shard(b,a,[0,head+.571+.089*j,a[2]-.274],.105,crest,glow);
  }
  jewel(b,0,head+.232,nose+.462,.144,gold);
  jewel(b,0,head+.231,nose+.546,.097,glow);
  sparkles(b,13,h+.486,t,1.808,glow);
}


// Cinderkin skip on three sparks, the trailing flame rising on each step.
function imp(b,t,w){
  const shell=w?'#722546':'#482c54',cerise=w?'#ff532b':'#9f2d4a',ember=w?fire:[1.6,.64,.19];
  const h=.694+Math.max(0,sin(t))*.113;
  orb(b,0,h-.224,0,.232,.239,.184,shell,8);
  orb(b,0,h+.041,.028,.349,.315,.309,cerise,10);
  orb(b,0,h+.025,.182,.292,.233,.184,ink,10);
  eyes(b,.119,h+.04,.334,.072,t,'#ff6c20',w);
  const height=h+.601+(w?.213:.043);
  for(const k of sides){
    const pivot=[k*.167,h-.169,0],elbow=[k*.325,h-.266,.061],hand=[k*.362,h-.165+.082*sin(t+k)+(w?.29:0),.204];
    span(b,pivot,elbow,.091,.075,shell);span(b,elbow,hand,.067,.092,cerise);
    orb(b,...hand,.128,.119,.105,shell);
    for(let j=-1;j<=1;j++)span(b,[hand[0]+j*.053,hand[1],hand[2]+.062],[hand[0]+j*.072,hand[1]-.074,hand[2]+.138],.033,0,gold,5);
    const x=k*.117,y=.104+.046*(1+k*cos(t)),z=.021+k*.093*sin(t);
    span(b,[x,h-.294,0],[x,y,z],.096,.057,shell);
    span(b,[x,y,z],[x+.026*k,y-.018,z+.178],.082,.061,cerise);
    orb(b,x,y-.061,z,.039,.028,.05,ember);
    const ear=[k*.241,h+.211,-.037],tip=[k*.463,h+.33,-.148];
    span(b,ear,tip,.108,0,cerise);
    const horn=[k*.239,h+.353,-.126];
    span(b,[k*.198,h+.244,-.023],horn,.104,.069,shell);
    span(b,horn,[k*.193,h+.568,-.005],.069,0,gold);
    span(b,[0,h-.102,.364],[.093*k,h-.083,.358],.012,.009,cream,4);
    span(b,[.051*k,h-.09,.359],[.056*k,h-.144,.361],.022,0,cream,4);
    for(let j=0;j<4;j++){
      const y=h-.17+.103*j;
      const root=[k*.149,y,-.127],p=[k*(.52-.054*j),y+.073+.123*sin(t),-.336];
      shard(b,root,p,.082,cerise,ember);
    }
    jewel(b,k*.198,h-.022,.29,.033,ember);
    jewel(b,k*.382,h+.378+.105*cos(t+k),-.153,.025,ember);
  }
  shard(b,[0,h+.311,.014],[.125*sin(t),height,-.098],.134,'#ff7138',ember);
  jewel(b,0,h+.251,.29,.071,ember);
  jewel(b,0,h-.254,.175,.093,gold);jewel(b,0,h-.253,.214,.066,ember);
  const root=[0,h-.261,-.138],q=[.511,h-.433,-.446],tip=[.646,h-.082+.043*sin(t),-.386];
  span(b,root,q,.039,.026,cerise);span(b,q,tip,.026,.016,cerise);
  jewel(b,...tip,.094,ember);
  sparkles(b,6,h+.052,t,.571,ember);
}

// A small airborne manta. Skin and emissive vein lines share a deforming grid.
function ray(b,t,w){
  const top=w?'#8c2151':'#293b97',flank=w?'#f75449':'#00acd9',gem=w?fire:ice;
  const edge=w?'#f48d60':'#778aff',cream=w?'#ffd59b':'#b9f9ff';
  const h=.804+.122*cos(t),z=.208;
  for(const k of sides){
    const p=(u,v,offset=0)=>{
      const rise=Math.sin(t-1.6*u)*.373+(w?.311:.07);
      return [k*(.079+u*.947),h+rise*u+.103*sin(PI*v)+offset,.419-.238*u-.881*v*(1-u*.83)-.332*u*u];
    };
    for(let j=0;j<5;j++){
      const u=j/5,v=u+.2;
      for(let i=0;i<4;i++){
        const r=i/4;
        const c=i===0?edge:i===1?top:i===2?flank:gem;
        b.quad(p(u,r),p(v,r),p(v,r+.25),p(u,r+.25),c,[k*.29,.63,.71]);
        if(i===0)span(b,p(u,r),p(v,r),.034-.023*u,.034-.023*v,flank,4);
      }
      if(j===0)continue;
      const tip=p(v,1);tip[2]-=.175;
      b.tri(p(u,1),p(v,1),tip,edge);
      jewel(b,...p(v,.315,.022),.038-.023*v,j%2?gem:sun);
      span(b,p(v,.518,.012),p(v,1,.012),.019,.009,gem,4);
    }
    // Horn fins and two long, luminous streamers.
    const a=[.086*k,h-.024,z+.113],tip=[.332*k,h+.137+.074*cos(t),z+.413];
    span(b,a,tip,.068,0,flank);
    let tail=[.069*k,h,-.392];
    for(let j=1;j<=7;j++){
      const f=j/7,q=[k*(.077+.222*sin(4*f+t)),h-.31*f+.156*sin(t-4*f),-.391-.911*f];
      span(b,tail,q,.047-.033*f,.043-.03*f,j%2?edge:gem,5);
      tail=q;
    }
    jewel(b,...tail,.055,gem);
  }
  orb(b,0,h,.017,.281,.184,.522,top,10);
  orb(b,0,h-.061,.198,.276,.148,.391,cream,9);
  eyes(b,.112,h-.015,.555,.055,t,flank,w);
  for(const k of sides){
    span(b,[0,h-.102,.572],[.052*k,h-.085,.569],.01,.008,ink,4);
    orb(b,.171*k,h-.078,.501,.046,.023,.035,rose);
  }
  jewel(b,0,h+.115,.298,.119,flank);
  jewel(b,0,h+.178,.343,.061,gem);
  sparkles(b,5,h-.214,t,.638,gem);
}

// Veyra is a hovering owl with three pairs of articulated crystal fans.
// The charge folds its outer fans inward and tilts the two star orbits.
function seraph(b,t,w){
  const amethyst=w?'#a62b58':'#6042a5',plum=w?'#53172b':'#251949';
  const lilac=w?'#ff683f':'#ab72f2',sky=w?'#f49b5d':'#6399fa';
  const ivory=w?'#ffc48e':'#dedfff',glow=w?fire:[.64,1.12,1.78],rune=w?sun:[1.45,.68,1.72];
  const h=2.108+.146*sin(t)+(w?.197:0),head=h+.752+(w?-.18:.027*cos(t));
  const edge=(a,z,q)=>a.map((u,i)=>u+q*(z[i]-u));
  function feather(root,tip,r,c,d,shine,reflect=false){
    const u=tip[0]-root[0],v=tip[1]-root[1],s=Math.hypot(u,v)||1;
    const m=edge(root,tip,.423),a=[m[0]+r*v/s,m[1]-r*u/s,m[2]],z=[m[0]-r*v/s,m[1]+r*u/s,m[2]];
    const top=[m[0],m[1],m[2]+r*.56],bottom=[m[0],m[1],m[2]-r*.38];
    for(const [p,n] of [[top,1],[bottom,-1]]){
      b.tri(root,p,a,c,[.41,-.13,n]);b.tri(root,z,p,c,[-.41,-.21,n]);
      b.tri(a,p,tip,d,[.38,.28,n]);b.tri(tip,p,z,shine,[-.38,.36,n]);
    }
    if(reflect){
      const q=edge(tip,top,.31),k=edge(tip,a,.31),l=edge(tip,z,.31);
      q[2]+=.022;k[2]+=.009;l[2]+=.009;
      b.tri(k,q,tip,glow,[.11,.41,.9]);b.tri(q,l,tip,shine,[-.41,.17,.92]);
      span(b,top,q,.023,.009,gold,4);
      jewel(b,top[0],top[1],top[2]+.036,.044,rune);
    }
  }

  // Offset orbital dial and segmented crown medallion.
  for(let j=0;j<2;j++){
    const R=j?1.133:1.461,tilt=j?-.13:.26+(w?.413:0);
    const dial=(i,r=R)=>{
      const q=i*tau/48+(j?1:-1)*t*.494;
      return [r*cos(q),head+.223+r*sin(q),-.771+tilt*r*cos(q)];
    };
    for(let i=0;i<48;i++){
      const thickness=i%4===1?.057:.027;
      b.quad(dial(i),dial(i+1),dial(i+1,R-thickness),dial(i,R-thickness),j?glow:gold,[0,0,1]);
      if(i%4===0){
        const p=dial(i);
        jewel(b,...p,j?.034:.066,i%8===0?rune:sun);
        if(!j)span(b,p,dial(i,i%8?R+.132:R+.332),.036,0,glow,5);
      }
    }
  }
  for(const k of sides){
    const point=(x,y,z)=>[k*x,h+y,z];
    for(let j=0;j<3;j++){
      const rise=.233*sin(t+.79*j);
      const pivot=point(.452,.152-.192*j,-.186);
      const wrist=point(1.201+j*.238,.935-.746*j+rise,-.395+.142*j);
      if(w){wrist[0]*=.813;wrist[2]+=.498;}
      for(let i=0;i<7;i++){
        const v=i/6;
        const a=[1.19,.285,-.409][j]-v*[.781,.642,.66][j]+rise*.42;
        const reach=[2.37,2.831,1.693][j]*(1-.192*v);
        const tip=[wrist[0]+k*reach*cos(a)*(w?.624:1),
          wrist[1]+reach*sin(a)+(w?.371:.038),wrist[2]-reach*(.254+.113*v)+(w?1.086:0)];
        const start=edge(pivot,wrist,.774-.35*v);
        feather(start,tip,.249-.036*j,plum,i%2?amethyst:sky,i%2?lilac:ivory,true);
        const upper=edge(start,tip,.709-.069*v);upper[2]+=.212;
        const base=edge(pivot,wrist,.464-.326*v);base[2]+=.108;
        feather(base,upper,.168,plum,i%2?amethyst:plum,i%2?sky:lilac);
      }
      const elbow=edge(pivot,wrist,.514);elbow[1]-=.196;elbow[2]+=.219;
      const end=wrist.slice();end[2]+=.172;
      span(b,pivot,elbow,.182,.11,gold);
      span(b,elbow,end,.11,.067,ivory);
      orb(b,...end,.198,.217,.155,gold);
      jewel(b,end[0],end[1],end[2]+.111,.129,rune);
    }

    // The outer rectrices and a pair of loosely folded talons curl on charge.
    for(let i=0;i<5;i++){
      const base=point(.147+.077*i,-.341,-.292);
      const tip=point(.177+i*.31+.193*sin(t+i),-1.936+.162*i+.08*cos(t+i),-1.183+.086*i);
      feather(base,tip,.166,plum,i%2?sky:amethyst,i%2?lilac:ivory,true);
    }
    const ankle=point(.362,-.937,.064),foot=point(.421,-1.117+(w?.281:0),w?.818:.458);
    span(b,point(.212,-.462,0),ankle,.182,.112,plum);
    span(b,ankle,foot,.119,.144,amber);
    for(let i=-1;i<=1;i++){
      const end=[foot[0]+.156*i,foot[1]-.028,foot[2]+.196-.037*abs(i)];
      span(b,foot,end,.085,.058,gold,5);
      span(b,end,[end[0]+.061*i,end[1]-.162,end[2]+.034],.062,0,ivory,5);
    }
  }
  // Kite breastplate and concentric aperture.
  orb(b,0,h-.129,0,.687,.834,.581,plum,12);
  for(let i=0;i<12;i++){
    const a=i*tau/12,base=[.572*cos(a),h+.167,.431*sin(a)];
    feather(base,[.684*cos(a),h-.594-.177*sin(i*2+t),.493*sin(a)],.151,amethyst,sky,i%2?plum:lilac);
  }
  for(const [i,c] of [gold,plum,lilac,glow].entries()){
    const r=.387-i*.067;
    jewel(b,0,h-.059,.503+i*.131,r,c);
  }
  for(const k of sides)for(let i=0;i<4;i++){
    const x=.185+.083*i,y=-.449+.151*i;
    feather([x*k,h+y,.528],[(x+.383)*k,h+y+.371,.411],.093,plum,i%2?gold:amethyst,i%2?ivory:lilac);
  }
  // Pale heart-shaped facial disks, broad luminous eyes and a beaked mask.
  orb(b,0,head,.116,.728,.606,.49,plum,12);
  for(const k of sides){
    const eye=.292*k;
    orb(b,eye,head+.005,.411,.351,.369,.217,ivory,9);
    orb(b,eye,head+.034,.537,.251,.249,.137,gold,9);
    orb(b,eye,head+.048,.578,.224,.211,.134,plum,8);
    orb(b,eye,head+.045,.644,.172,.164,.095,glow,8);
    orb(b,eye,head+.04,.728,.093,.102,.029,ink,7);
    orb(b,eye-.044,head+.109,.754,.047,.047,.022,sun,6);
    for(let i=0;i<4;i++){
      const root=[k*(.341+.043*i),head-.196+i*.089,.485-i*.033];
      const tip=[k*(.844+.088*i),head-.394+i*.203,.092];
      feather(root,tip,.122,plum,i%2?sky:lilac,ivory);
    }
    const brow=[k*.053,head+(w?.008:.163),.763];
    feather(brow,[k*.887,head+.486,.256],.105,amethyst,gold,sun);
    for(let i=0;i<3;i++){
      const root=[k*(.23+i*.148),head+.3,.193];
      const tip=[k*(.461+i*.321),head+1.184-.184*i+.079*cos(t),-.031];
      feather(root,tip,.144,amethyst,i%2?gold:sky,i%2?ivory:lilac,true);
    }
  }
  span(b,[0,head-.097,.652],[0,head-.378,.787],.161,0,gold,5);
  feather([0,head+.266,.451],[0,head+1.482+.072*cos(t),.167],.124,amethyst,lilac,rune,true);
  jewel(b,0,head+.456,.539,.198,gold);
  jewel(b,0,head+.458,.638,.14,rune);
  sparkles(b,23,h-.43,t,1.797,glow);
  if(w)for(let i=0;i<10;i++){
    const a=i*tau/10+t;
    jewel(b,.63*cos(a),h-.117+.614*sin(a),1.273+.147*cos(a*3),.067,fire);
  }
}

const poses={bud:sprout,wisp:fox,bat,golem,drake,stag,seraph,ray,imp};
export function beast(b,kind,phase=0,windup=false){
  const build=Object.hasOwn(poses,kind)?poses[kind]:stag;
  build(b,phase,windup);
}

