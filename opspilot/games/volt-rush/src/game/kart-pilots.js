import {Parts,joint,lowDetail} from './kart-parts.js';

const navy=0x172039,pearl=0xfff9eb,ink=0x18142c,gold=0xffbd38;
const sides=[-1,1],half=Math.PI/2,abs=Math.abs;
const pals=[
 // coat, ear, muzzle, accent, iris, team, dark team
 [0xe59a57,0xb86637,0xffe0ac,0xf7bc72,0x864427,0x0ac1bb,0x11607d],
 [0x6f392e,0x412539,0xfff9e7,0x99543b,0x19b6ff,0x43a3ff,0x233692],
 [0xc9e1f9,0x5883c8,0xfff9ff,0x90b6e1,0x00cedc,0x02c6af,0x006280],
 [0x272543,0x16192d,0xfff9ec,0x504377,0xffad21,0x9b58ff,0x4b218b],
 [0x70ba46,0x298d69,0xe6f9b9,0xbcf475,0x715032,0xffbe32,0x117a69],
 [0xe8f1ff,0x20609c,0x73faff,0x66ddee,0x4dfff7,0x21a8ef,0x234797]
];
function gaze(eyes,x,y,z,iris,s){
  eyes.oval(ink,x,y,z,.212,.263,.097,0,s*.31);
  eyes.oval(iris,x+s*.012,y-.018,z+.032,.185,.218,.093,0,s*.31);
  eyes.oval(0x12132a,x,y+.018,z+.072,.136,.182,.08,0,s*.31);
  eyes.oval(0xffffff,x-.042,y+.108,z+.15,.061,.065,.023);
  eyes.oval(0xc6ffff,x+.075,y-.061,z+.138,.025);
}
function dog(p,e,ears,id,colors){
  const [coat,ear,cream,accent,iris]=colors,autumn=id===6;
  p.oval(coat,0,0,0,.96,.865,.846);
  p.oval(coat,0,-.25,.15,.91,.59,.71);
  for(const s of sides){
    gaze(e,s*.373,.084,.745,iris,s);
    p.oval(autumn?accent:cream,s*.394,.386,.675,.143,.067,.065,0,s*.26,s*-.15);
    const a=ears[s===1?1:0];
    a.oval(ear,0,-.34,.016,.326,autumn?.655:.48,.452,.14,0,s*.135);
    a.oval(autumn?0xce7840:0x5b3141,.088*s,-.19,.01,.269,.442,.389,-.38);
    if(autumn){
      for(let i=0;i<7;i++){
        const b=i*Math.PI*2/7;
        a.oval(i%2?0xc87843:ear,.055*s,-.65+Math.cos(b)*.227,.28*Math.sin(b),.28,.244,.201);
      }
      p.oval(accent,s*.735,-.315,.42,.265,.226,.232);
      p.oval(coat,s*.698,-.486,.245,.269,.204,.281);
    }else{
      a.oval(ear,.012*s,-.663,-.09,.29,.256,.298);
      p.oval(cream,s*.133,-.163,.781,.151,.196,.095);
    }
    p.oval(cream,s*.185,-.31,.804,.307,.24,.255);
    p.oval(0xe57e68,s*.617,-.21,.618,.144,.051,.049,0,s*.49);
  }
  if(autumn){
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      p.oval(i%3?coat:accent,Math.cos(a)*.604,.57+(i%2)*.04,Math.sin(a)*.57,.295,.253,.301);
    }
    for(let i=-1;i<=1;i++)p.oval(accent,i*.225,.741,.222,.273,.243,.304,0,0,i*-.22);
    p.oval(0xffcd8f,-.112,.735,.57,.26,.16,.183,0,0,.16);
  }else{
    p.oval(cream,0,.462,.702,.118,.34,.066,-.67);
    p.oval(coat,.16,.749,.034,.224,.199,.26,0,0,.42);
  }
  p.oval(ink,0,-.484,.855,.305,.16,.132);
  p.oval(0xfa6387,0,-.561,.931,.155,.172,.078,.19);
  p.oval(0xbc3e6f,0,-.544,1.007,.014,.06,.008);
  p.oval(0x302235,0,-.165,1.008,.197,.139,.142);
  p.oval(0xa8898d,-.055,-.115,1.128,.054,.025,.014);
}
function cat(p,e,ears,id,colors){
  const [coat,ear,cream,accent,iris]=colors,lumi=id===8;
  p.oval(coat,0,0,0,.985,.89,.805);
  p.oval(coat,0,-.21,.073,1.015,.628,.729);
  if(!lumi){
    p.oval(cream,0,-.36,.716,.248,.356,.124);
    p.oval(cream,0,-.027,.79,.095,.218,.042);
  }
  for(const s of sides){
    const a=ears[s===1?1:0];
    a.cone(ear,0,.193,0,.485,1.073,.383,-.13,0,s*-.405);
    a.cone(coat,-s*.03,.176,.054,.439,1.03,.368,-.1,0,s*-.405);
    a.cone(0xff94af,-s*.022,.203,.198,.254,.686,.224,.065,0,s*-.405);
    p.oval(ear,s*.77,.08,-.467,.071,.066,.313,-.44,s*-.75);
    p.oval(ear,s*.796,-.068,-.41,.082,.065,.282,-.51,s*-.72);
    gaze(e,s*.398,.085,.725,iris,s);
    p.oval(cream,s*.147,-.312,.779,.23,.171,.132);
    p.oval(0xfc8ca8,s*.591,-.217,.652,.115,.063,.059,0,s*.5);
    p.ring(ink,s*.077,-.275,.909,.078,.014,0,0,Math.PI,Math.PI);
    for(const dy of [-1,1])p.bar(cream,.014,[s*.496,-.311+dy*.029,.753],[s*1.061,-.278+dy*.127,.63]);
  }
  p.oval(0xe67694,0,-.232,.927,.098,.064,.05);
  for(let i=-1;i<=1;i++){
    p.oval(ear,i*.243,.657,-.496,.081,.283,.241,.59,0,i*-.22);
    p.oval(ear,i*.195,.587,.555,.071,i===0?.238:.17,.075,-.66,0,i*.3);
  }
  if(!lumi){
    p.oval(gold,-.9,.38,.318,.075);
    p.ring(gold,-.932,.27,.33,.104,.029);
  }
}
function sprite(p,e,ears,colors){
  const [coat,ear,cream,accent,iris]=colors;
  p.oval(ear,0,.025,-.062,.953,.9,.849);
  p.oval(coat,0,.109,.084,.896,.862,.814);
  p.oval(cream,0,-.117,.503,.802,.672,.424);
  for(const s of sides){
    gaze(e,s*.328,.028,.849,iris,s);
    p.oval(0xff9890,s*.528,-.228,.817,.112,.066,.034,0,s*.45);
    const a=ears[s===1?1:0];
    a.oval(ear,s*.264,.142,0,.254,.632,.203,0,0,s*-1.13);
    a.oval(accent,s*.273,.205,.028,.233,.598,.198,0,0,s*-1);
    a.bar(coat,.028,[0,.018,.213],[s*.618,.454,.113]);
    for(const sign of [-1,1])a.bar(cream,.017,[s*.293,.236,.211],[s*(.44+sign*.08),.305-sign*.083,.184]);
    p.oval(ear,s*.231,.958,-.04,.212,.437,.191,0,0,s*-.844);
    p.oval(accent,s*.242,1.021,.018,.149,.364,.176,0,0,s*-.844);
    p.oval(0xf7615b,s*.107,.829,.337,.162);
    for(let i=0;i<3;i++)p.oval(accent,s*(.144+i*.142),.477-i*.114,-.74,.049);
  }
  p.ring(ink,0,-.26,.91,.113,.028,0,0,Math.PI,Math.PI);
}
function robot(p,e,ears,colors){
  const [coat,ear,cream,accent]=colors;
  p.soft(coat,0,.014,-.062,1.918,1.46,1.494);
  p.soft(ear,0,.022,.489,1.873,1.376,.546);
  p.soft(0x092140,0,0,.594,1.753,1.224,.523);
  p.soft(navy,0,.019,-.819,1.22,.64,.103);
  p.soft(ear,0,.019,-.878,1.072,.456,.084);
  for(let j=-2;j<=2;j++)p.soft(j===2?gold:cream,j*.193,.02,-.926,.132,.325,.049);
  for(const s of sides){
    const a=ears[s===1?1:0];
    a.cylinder(ear,0,-.448,0,.376,.31,0,0,half);
    a.cylinder(accent,s*.153,-.448,0,.27,.099,0,0,half);
    a.cylinder(coat,s*.213,-.448,0,.162,.04,0,0,half);
    e.oval(cream,s*.375,.053,.862,.122,.214,.051);
    e.oval(0xffffff,s*.375,.137,.889,.067,.084,.025);
    p.box(0xf386a2,s*.563,-.213,.864,.167,.044,.024);
  }
  p.ring(cream,0,-.16,.858,.144,.03,0,0,Math.PI,Math.PI);
  p.cylinder(ear,0,.794,0,.066,.51);
  p.oval(gold,0,1.047,0,.169);
  p.oval(0xfff0cf,-.048,1.088,.117,.057);
}
function cape(parent,id,colors){
  const [,ear,,accent,,team,dark]=colors;
  const p=new Parts();
  const cat=id===8||id===9;
  if(id===11){
    p.soft(navy,0,-.052,-.058,.89,.49,.352);
    for(let i=-1;i<=1;i++)p.oval(i===0?gold:accent,i*.226,-.039,-.247,.079,.16,.068);
  }else if(id===10){
    for(let i=-1;i<=1;i++)p.oval(i?ear:accent,.312*i,-.14,-.215,.283,.631,.123,.58,0,i*.49);
    p.oval(gold,0,-.054,-.371,.132);
  }else if(cat){
    if(id===9){
      // Overlapping pleats fan out behind the driver over the spoiler.
      for(let j=-2;j<=2;j++){
        p.soft(j%2?dark:team,j*.223,-.115,-.454,.309,.131,1.139,-.398,-j*.173,0);
        p.box(gold,j*.292,-.257,-.863,.321,.137,.054,-.398,-j*.173,0);
      }
      p.crystal(gold,0,-.139,-.678,.142,.178,.087);
    }
    if(id===8)for(let i=0;i<2;i++){
      const side=i?1:-1;
      p.soft(i?dark:team,side*.265,-.061,-.491,.351,.094,1.139,-.29,-side*.374,0);
      p.box(pearl,side*.41,-.149,-.862,.356,.1,.072,-.29,-side*.374,0);
    }
  }else{
    p.oval(team,0,-.043,-.12,.58,.404,.1,.48);
    p.oval(pearl,0,-.111,-.266,.141,.123,.033,.48);
    for(let i=-1;i<=1;i++)p.oval(pearl,i*.135,.041-abs(i)*.046,-.219,.051,.069,.035);
  }
  const mesh=p.mesh(parent,'Back accessory');mesh.position.set(0,2.529,-1.092);return mesh;
}

export function crossover(parent,id){
  const colors=pals[id-6], [coat,,cream,,,team,dark]=colors;
  const body=new Parts(),face=new Parts(),eyes=new Parts(),parts=[new Parts(),new Parts()];
  const bot=id===11;
  body.oval(dark,0,2.06,-.372,.693,.779,.634);
  body.oval(team,0,2.214,-.313,.664,.719,.592);
  body.oval(cream,0,2.197,.105,.465,.516,.258);
  body.oval(dark,0,2.505,-.381,.738,.229,.71);
  body.oval(team,0,2.595,-.381,.738,.213,.714);
  body.oval(gold,0,2.415,.348,.152,.177,.064);
  body.crystal(pearl,0,2.416,.411,.072,.1,.031);
  for(const s of sides){
    body.bar(bot?navy:coat,.183,[s*.481,2.235,-.182],[s*.564,2.015,.566]);
    body.oval(bot?team:coat,s*.554,2.138,.211,.216,.217,.33,.33);
    body.oval(bot?navy:id===6?colors[3]:cream,s*.524,2.081,.623,.251,.215,.248);
    if(id<10&&!lowDetail)for(let i=-1;i<=1;i++)body.oval(id===6?colors[3]:cream,s*.521+i*.107,2.075,.793,.084,.115,.085);
  }
  body.mesh(parent,'Racing jacket');
  const head=joint(parent,'Pilot head',0,3.376,-.293);
  if(id<=7)dog(face,eyes,parts,id,colors);
  else if(id<=9)cat(face,eyes,parts,id,colors);
  else if(id===10)sprite(face,eyes,parts,colors);
  else robot(face,eyes,parts,colors);
  face.mesh(head,'Face',bot?.32:.013,bot?.29:.82);
  const blink=eyes.mesh(head,'Eyes',.09,.25);
  const spread=bot?.967:id<=7?.866:id<=9?.657:.706;
  const ears=parts.map((p,i)=>{
    const mesh=p.mesh(head,i?'Left ear':'Right ear');mesh.position.set((i?1:-1)*spread,id<=7?.329:.476,-.061);return mesh;
  });
  if(id===7)head.scale.setScalar(.936);
  return {head,ears,blink,back:cape(parent,id,colors)};
}
