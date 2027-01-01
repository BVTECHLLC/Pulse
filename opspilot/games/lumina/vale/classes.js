// Shared class catalogue. Slots 0, 1 and 2 map to 4, 5 and 6 respectively.
// Timers use milliseconds, distances use world metres and HP is the level-one base.
// Radius is the effect footprint. Range always caps the caster's reach.
// Weapon reach is measured to the visible enemy's edge. Use the same measure
// for the attack glow, lock-on, auto-strike, and the realm hit decision.
// Never increase the area of spells or the reach of a PvP attack.
export function basicReach(range,foe){
  if(!foe?.boss)return range
  return range+({stag:.54,golem:.72,drake:.83,seraph:.61}[foe.kind]||0)
}

// The three additional Nine Shores field slots complement the existing
// burst, potion, power, two class techniques and ultimate. Never used in PvP.
export const shoreSpells={
  rime:{name:'Rimepin',detail:'Chill one foe for 5 s, slowing pursuit and the next windup.',cooldown:7000,range:9,radius:1.4,offensive:true,single:true,damage:16,chill:5000,fx:0},
  gale:{name:'Crosswind',detail:'Break windups within 4 m and push roaming foes away.',cooldown:12000,range:4,radius:4,offensive:true,damage:10,interrupt:850,repel:1.6,fx:1},
  mend:{name:'Tide Mend',detail:'Restore 20 HP to you and allies within 5 m.',cooldown:16000,range:5,radius:5,offensive:false,heal:20,fx:1}
}
for(const spell of Object.values(shoreSpells))spell.detail+=' · '+spell.range+' m · '+spell.cooldown/1000+' s'

export const CLASSES = [
  {
    name:'Arcanist',role:'Area damage',color:'#b79aff',hp:100,attack:15,range:4.5,
    detail:'Break up packs with storm magic and time your interrupts.',
    passive:'Convergence · Hitting multiple enemies adds 10 extra charge.',
    skills:[
      {name:'Starfall',detail:'Rain stars on your target and foes within 4 m of it.',cooldown:4500,range:8,radius:4,offensive:true, damage:34,duel:20,splash:true},
      {name:'Stillstorm',detail:'Strike all foes in reach. Interrupt monster windups for 2 s.',cooldown:9500,range:7,radius:7,offensive:true,damage:24,duel:16,interrupt:2000},
      {name:'Skybreak',detail:'Spend full charge on a storm that hits every foe in reach.',cooldown:18000,range:8,radius:8,offensive:true,damage:92,duel:41}
    ]
  },
  {
    name:'Bastion',role:'Tank',color:'#ffd077',hp:140,attack:13,range:4.5,
    detail:'Hold a front line and shelter your allies from heavy hits.',
    passive:'Ironroot · Start with 40 extra health. Take 20% less damage.',
    skills:[
      {name:'Challenge',detail:'Strike nearby enemies. Monsters focus you for 5 s while in reach.',cooldown:6000,range:6,radius:6,offensive:true,damage:31,duel:19,taunt:5000},
      {name:'Sunwall',detail:'Halve damage for you and nearby allies for 4 s. Self only in duels.',cooldown:11000,range:7,radius:7,offensive:false,guard:4000},
      {name:'Citadel',detail:'Spend full charge to slam enemies and guard allies for 6 s.',cooldown:18000,range:7,radius:7,offensive:true,damage:71,duel:33,guard:6000,taunt:6000}
    ]
  },
  {
    name:'Nightblade',role:'Single-target damage',color:'#ff709c',hp:100,attack:20,range:4.5,
    detail:'Build a combo, then finish one dangerous target at a time.',
    passive:'Cadence · Basic hits build up to 3 points. Combos fade after 6 s.',
    skills:[
      {name:'Twin Cut',detail:'Hit one foe and add 2 combo points.',cooldown:3500,range:5,radius:1,offensive:true,damage:38,duel:19,single:true,build:2},
      {name:'Sever',detail:'Spend all points for extra damage. Hits harder below 35% health.',cooldown:6500,range:5,radius:1,offensive:true,damage:29,duel:17,single:true,finisher:true},
      {name:'Afterimage',detail:'Spend full charge on one devastating strike. Restore 3 combo points.',cooldown:18000,range:7,radius:1.5,offensive:true,damage:128,duel:49,single:true,build:3}
    ]
  },
  {
    name:'Lifebinder',role:'Healer',color:'#68f3be',hp:100,attack:13,range:5.5,
    detail:'Keep friends alive with restorative blooms and radiant thorns.',
    passive:'Renewal · Basic hits restore 4 HP to you, or 2 HP in duels.',
    skills:[
      {name:'Briar Spark',detail:'Strike a foe and restore 18 HP to you and nearby allies.',cooldown:4800,range:7,radius:7,offensive:true,damage:32,duel:18,single:true,heal:18},
      {name:'Bloom',detail:'Restore 42 HP to you and nearby allies. Self only in duels.',cooldown:10500,range:8,radius:8,offensive:false,heal:42},
      {name:'Springtide',detail:'Spend full charge to hit nearby foes and restore 70 HP to allies.',cooldown:18000,range:8,radius:8,offensive:true,damage:63,duel:29,heal:70}
    ]
  }
]
