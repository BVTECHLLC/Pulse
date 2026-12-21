// The outer islands share combat rules with the original shores. Each
// guardian gets a field encounter and an independent instance in each cave.
export const guardians={
 rimelord:{name:'Skadi · Glacier Tusk',speed:2.55,radius:1.55,range:5.6,windup:1.42,rest:1.33,aggro:9,boss:true,hp:1320,damage:26},
 cinderlord:{name:'Varka · Magma Claw',speed:3.1,radius:1.36,range:6.4,windup:1.26,rest:1.41,aggro:9,boss:true,hp:1480,damage:27},
 fallslord:{name:'Nalu · Rainwing',speed:3.97,radius:1.08,range:6.3,windup:1.21,rest:1.32,aggro:8.7,boss:true,hp:1210,damage:24},
 solarlord:{name:'Aurex · Gilded Cobra',speed:2.98,radius:1.34,range:5.8,windup:1.33,rest:1.28,aggro:9,boss:true,hp:1640,damage:29},
 orbitlord:{name:'Vesper · Star Engine',speed:2.68,radius:1.39,range:7.2,windup:1.52,rest:1.27,aggro:9.5,boss:true,hp:1820,damage:30}
}
const boss=kind=>[kind,0,-11,0,kind]
export const islandPatrols={
 rime:[['wolf',-2,9,0,null,'Tundra hound'],['wolf',3,8,0,null,'Tundra hound'],
  ['wisp',-4,3,0,null,'Icicle sprite'],['brawler',3,1,0,'Skeleton_Warrior','Permafrost guard'],
  ['wisp',-3,-4,0,'Skeleton_Mage','Frost whisperer'],boss('rimelord')],
 cinder:[['sapper',-3,9,0,null,'Crater raider'],['brawler',2,7,0,null,'Basalt guard'],
  ['wolf',-2,3,0,'Spider','Cinder mite'],['sapper',4,0,0,null,'Sulfur bomber'],
  ['brawler',-3,-4,0,'Skeleton_Warrior','Scorched legionary'],boss('cinderlord')],
 falls:[['wolf',2,9,0,'Frog','Rainpool hopper'],['wisp',-3,6,0,'Wasp','Honeyleaf wasp'],
  ['wolf',3,3,0,'Snake','Bamboo viper'],['ray',-4,0,0,'ray','Cascade skimmer'],
  ['wisp',2,-4,0,'Wasp','Nest guardian'],boss('fallslord')],
 solar:[['wolf',-2,8,0,'Snake','Temple asp'],['brawler',3,7,0,'Skeleton_Warrior','Gilt legionary'],
  ['wisp',-4,2,0,'Skeleton_Mage','Sun priest'],['archer',4,0,0,null,'Court archer'],
  ['wolf',-2,-4,0,'Snake','Crown fang'],boss('solarlord')],
 orbit:[['wisp',-3,8,0,null,'Astral mote'],['ray',3,7,0,'ray','Nebula ray'],
  ['brawler',-4,2,0,'Skeleton_Warrior','Eclipse knight'],['wisp',4,0,0,'Skeleton_Mage','Comet reader'],
  ['wisp',-2,-4,0,null,'Void spark'],boss('orbitlord')]
}
export const islandProps={
 rime:[['ice',-5,10],['ice',5,5],['ice',-4,-1],['ice',-5,-10],['ice',5,-12]],
 cinder:[['barrel',5,10],['keg',5,7],['barrel',-5,3],['keg',-5,-8],['barrel',5,-11]],
 falls:[['pylon',-5,9],['barrel',5,4],['pylon',-5,-4],['pylon',5,-12]],
 solar:[['barrel',5,9],['pylon',-5,4],['keg',5,-5],['pylon',-5,-10],['pylon',5,-13]],
 orbit:[['pylon',5,10],['pylon',-5,6],['pylon',5,-3],['pylon',-5,-9],['pylon',5,-11]]
}

// Every cast fixes its center and angle before the warning appears. The
// common combat resolver handles line of sight, interrupt, parry and roll.
export function guardianCast(w,m,target,sequence,time,power,warn){
 const {sin,cos,PI}=Math,phase=m.phase,turn=sequence%3,yaw=m.yaw
 const offset=(o,a,d)=>({x:o.x+sin(a)*d,z:o.z+cos(a)*d})
 const ring=(kind,o,r,delay=0,arc=0)=>warn(w,m,kind,o.x,o.z,r,time+delay,power,arc)
 const lane=(kind,o,a,width,length,delay=0)=>warn(w,m,kind,o.x,o.z,length,time+delay,power,0,
   {shape:'lane',yaw:a,halfWidth:width,halfLength:length})
 const cone=(kind,r,a,halfAngle,delay=0)=>warn(w,m,kind,m.x,m.z,r,time+delay,power,0,
   {shape:'cone',yaw:a,halfAngle})
 switch(m.kind){
  case 'rimelord':
   if(turn===0){
    m.tell='Glacier march · dodge sideways'
    lane('frost',target,yaw,1.35,6.8)
    if(phase>1)for(const k of [-1,1])lane('frost',offset(target,yaw+PI/2,k*3.1),yaw,1.24,6.8,.58)
   }else if(turn===1){
    m.tell='Tusk sweep · circle behind'
    cone('frost',6.4,yaw,1.34)
    if(phase===3)cone('frost',4.85,yaw+PI,1.01,.8)
   }else{
    m.tell='Icefall · run across the trail'
    for(let i=0;i<2+phase;i++)ring('hail',offset(target,yaw,(i-1)*2.38),1.52,i*.17,9)
   }
   break
  case 'cinderlord':
   if(turn===0){
    m.tell='Scalding sting · leave the mark'
    ring('artillery',target,2.17,0,10)
    for(let i=0;i<phase+1;i++)ring('fissure',offset(target,yaw+2*PI*i/(phase+1),3.85),1.47,.52)
   }else if(turn===1){
    m.tell='Crushing claws · get past the pincers'
    for(const k of [-1,1])cone('slam',6.8,yaw+k*.62,.69,k===1?.3:0)
    if(phase===3)ring('quake',m,3.35,.75)
   }else{
    m.tell='Lava split · cross the first crack'
    lane('fissure',target,yaw+.74,1.22,6.6)
    lane('fissure',target,yaw-.74,1.22,6.6,.5)
    if(phase===3)ring('artillery',target,2.6,.97,8)
   }
   break
  case 'fallslord':
   if(turn===0){
    m.tell='Plunging beak · roll aside'
    ring('dive',target,2.15)
    if(phase>1)for(const k of [-1,1])ring('tide',offset(target,yaw+PI/2,3.5*k),1.68,.52)
   }else if(turn===1){
    m.tell='Feather blades · duck behind'
    for(let i=1-phase;i<phase;i++){
     const a=yaw+i*.55
     lane('petal',offset(m,a,4.05),a,.77,4,.11*(i+phase-1))
    }
   }else{
    m.tell='Cascade · step through the first wave'
    for(let i=0;i<phase+1;i++)lane('tide',offset(target,yaw,(i-1)*2.7),yaw+PI/2,1.11,5.6,i*.34)
   }
   break
  case 'solarlord':
   if(turn===0){
    m.tell='Twin fangs · sidestep the second bite'
    ring('sun',target,1.95,0,1.25)
    ring('sun',offset(target,yaw,2.52),2.17,.47,1.25)
    if(phase===3)ring('sun',offset(target,yaw,-2.52),1.67,.89,1.25)
   }else if(turn===1){
    m.tell='Sun wheel · find a shaded wedge'
    const count=2+phase
    for(let i=0;i<count;i++){
     const a=yaw+i*2*PI/count
     lane('sun',offset(m,a,4.5),a,.89,4.2)
    }
    if(phase===3)ring('sun',m,3,.68)
   }else{
    m.tell='Golden coil · close in after the flash'
    ring('sun',m,3.8)
    const count=3+phase
    for(let i=0;i<count;i++)ring('sun',offset(m,yaw+2*PI*i/count,5.25),1.82,.76,2.4)
   }
   break
  case 'orbitlord':
   if(turn===0){
    m.tell='Orbit sweep · rotate with the beam'
    for(let i=0;i<=phase;i++)lane('void',m,yaw+i*PI/4,.94,8.3,i*.43)
   }else if(turn===1){
    m.tell='Comet shower · leave the spiral'
    ring('vortex',target,2.17,0,12)
    for(let i=1;i<=phase+2;i++)ring('vortex',offset(target,yaw+i*2.4,2+i*.75),1.69,.19*i,10)
   }else{
    m.tell='Eclipse · dodge the cross, then roll in'
    lane('void',target,yaw,1.04,7)
    lane('void',target,yaw+PI/2,1.04,7)
    if(phase>1)for(let i=0;i<4;i++)ring('vortex',offset(target,yaw+PI/4+i*PI/2,3.3),1.64,.62,2)
   }
   break
 }
}
