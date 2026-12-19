// The seed tray, market and journal share these tiny cut-paper illustrations.
// Shapes have no defs or IDs so many copies can share a page or a solo save.
const path=(d,fill,stroke='none',width=2)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const line=(d,color,width=2)=>path(d,'none',color,width)
const oval=(x,y,rx,ry,color,stroke='none',width=2)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" stroke="${stroke}" stroke-width="${width}"/>`
const dot=(x,y,r,c,s,w)=>oval(x,y,r,r,c,s,w)
const group=(t,art)=>`<g transform="${t}">${art}</g>`
const place=(x,y,angle,scale,art)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,art)
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const fig=Object.create(null)
const cream='#fff8c8',ink='#203442',wood='#693a31',pine='#164e3d',leaf='#82d343',sun='#ffc54b'
const sprig=(x,y,angle=0,scale=1,top=leaf,base='#2d9856')=>place(x,y,angle,scale,
  path('M0 0Q-16-9 0-24Q15-7 0 0Z',top,pine,1.8)+path('M0-22Q12-7 0-1Q-2-10 0-22',base)+
  line('M0 0Q-3-7-1-13','#d4ed75',1.5))
const star=(x,y,s=1,c=cream)=>place(x,y,0,s,path('M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7Z',c))
const greens=sprig(32,27,-56,1.1,'#78c13e')+sprig(32,27,-8)+sprig(32,27,47,1.2,'#b0e250')
const glint=line('M19 33Q21 28 26 28','#fff',3)+dot(17,38,1.6,'#fff')
const calyx=path('M32 20Q22 12 12 18L23 23L18 29L31 25L39 31L39 24L52 22Q46 16 36 18L39 9L33 8Z',leaf,pine)+
  line('M22 20L31 22L36 13','#d9ef75',2)
fig.turnip=greens+
  path('M29 54C4 48 7 24 26 22C56 18 62 45 38 54L32 61Z','#fff3d5','#633974')+
  path('M14 42Q31 58 49 35Q49 46 36 52L32 59L31 53Q19 50 14 42','#dabbdc')+
  path('M12 36C15 18 46 17 51 34Q41 38 33 33Q27 38 22 35Q18 40 12 36','#c489d8')+glint
fig.carrot=place(32,32,36,1,group('translate(-32 -32)',
  sprig(32,23,-49,.94)+sprig(31,24,41,.89)+sprig(32,22,0,1,'#d4ef5d')+
  path('M18 28Q16 18 32 19Q49 19 46 30Q41 56 31 65Q24 63 18 28','#ff9728',wood)+
  path('M37 21Q50 22 40 46L31 62Q34 50 37 21','#ef5b1e')+
  line('M22 32L28 33M36 40L42 39M25 49L30 50','#ac4b26',2)+
  line('M23 27L27 24M27 38L29 44',cream,2.8)))
fig.pea=path('M6 52Q5 16 45 11Q56 12 56 21Q56 55 10 55Z','#309551',pine)+
  [[17,42],[27,30],[41,22]].map(([x,y])=>dot(x,y,10,'#bfde3d','#377844')+
    dot(x-2,y-2,7,'#d6ef55')+oval(x-3,y-4,3,2,cream)).join('')+
  path('M4 55C36 42 43 27 51 12Q60 48 16 55Z',leaf,pine)+
  line('M12 53Q33 45 43 33','#e3f77a',2)+path('M41 9L50 12Q54 2 60 5L56 15L58 24L48 19Z','#3ca15b',pine)
fig.tomato=path('M30 19C3 10-4 49 22 55Q31 59 40 55C68 53 64 11 37 19Z','#ff5345','#802736')+
  path('M14 45C36 56 55 43 52 25C69 43 42 66 14 45','#cb293d')+
  path('M10 40Q7 24 26 24Q13 31 16 47','#ff7955')+line('M14 37Q14 31 19 29','#ffc58e',4)+calyx
fig.melon=line('M34 17Q33 7 44 6Q55 5 53 12Q51 17 45 13',leaf,4)+
  dot(32,36,24,'#65cd8b',pine,2.4)+
  path('M9 33Q12 16 31 13Q9 32 26 58Q13 54 9 39Q9 50 24 52Q4 27 29 14Q11 20 9 33M32 13Q17 33 35 59Q24 31 38 14Q45 37 41 56Q54 39 38 14Q54 22 52 47Q68 21 32 13','#248066')+
  line('M18 26Q20 22 24 20','#deffaf',3)+dot(16,32,1.6,'#fff')
fig.pumpkin=path('M28 25Q33 12 22 9L30 5Q40 5 39 25Z','#8fbd42',pine)+
  oval(20,37,15,19,'#ff9021',wood)+oval(44,37,15,19,'#f58026',wood)+
  oval(32,38,14,21,'#ffb130','#b45326')+
  path('M36 20Q56 40 32 58Q42 45 36 20M56 28Q65 51 44 55Q55 49 56 28','#e96324')+
  line('M24 38Q24 29 29 25M11 36Q11 29 16 25',cream,3)
fig.rose=sprig(32,58,-63,1.2)+sprig(31,56,63,1.2)+
  path('M32 52Q8 51 8 28Q9 9 18 14Q27 1 45 10Q56 11 56 27Q57 50 32 52','#fd7396','#7e254d')+
  path('M17 14Q33 6 46 22Q44 36 30 33Q17 31 17 14','#ef3467','#ab2756')+
  path('M15 13Q28 6 40 21Q29 12 26 22Q25 30 37 28Q23 37 15 13','#ffb0bf')+
  path('M10 18Q13 31 39 35L33 49Q5 44 10 18','#ff5476')+
  path('M53 15C52 39 22 22 23 49Q52 56 55 26Z','#c32055')+
  line('M23 46Q24 36 38 33Q51 31 53 22','#ffa1ae',3)
const blue=(x,y)=>dot(x,y,13,'#5750b5','#302466')+dot(x-2,y-3,10,'#8485f5')+
  path(`M${x} ${y-8}l2 4 4 1-4 2-1 4-3-4-4 1 2-4-2-4 4 2Z`,'#3f3d96')+
  dot(x-7,y-6,2,'#ceeeff')
fig.berry=sprig(31,26,-52,1.2)+sprig(34,25,44,1.25)+blue(42,28)+blue(19,34)+blue(36,46)+star(12,14,.7)
fig.lily=sprig(33,58,-69,1.2,'#48cab2')+sprig(31,58,69,1.2,'#75e187')+
  [-51,51,0,-28,28].map(a=>place(32,51,a,.86,path('M0 0Q-15-11 0-44Q16-15 0 0','#b0f6ff','#286c94')+
    path('M0 0Q-6-8 0-32Q0-16 7-16Q8-7 0 0','#61c4ef')+line('M-4-22L-2-30','#fff',2.6))).join('')+
  line('M26 26L32 43L38 26M32 41V23','#df8419')+dot(32,22,3.3,sun)+dot(26,27,3,sun)+dot(38,27,3,sun)
fig.radish=group('rotate(23 32 32)',greens+
  path('M27 54C7 45 9 23 29 22C53 20 57 41 38 52L33 63Z','#ffedf0','#872845')+
  path('M20 47C4 28 29 16 43 27Q54 35 41 48Q34 43 28 47Q24 44 20 47','#f84468')+
  path('M40 26Q53 36 41 48L33 44Q43 40 40 26','#bf2554')+glint)
function cabbage(purple){
  const [edge,low,high,tip]=purple?['#472966','#7946a8','#bf87df','#ffc8ed']:[pine,'#47a447','#9bdd49','#edfa83']
  return dot(32,30,22,high,edge)+
    [-52,52,0].map(a=>place(32,54,a,1,
      path('M0 3Q-16-2-16-19Q-24-29-13-34Q-9-46 0-40Q9-46 13-34Q24-29 16-19Q16-2 0 3',low,edge)+
      path('M-14-21Q-21-29-11-32Q-8-44 0-37Q8-43 11-32Q19-29 13-21L7-13L-2-18L-8-13Z',high)+
      line('M0 0V-26M-10-22L0-13L11-24',tip,2.8))).join('')
}
fig.lettuce=group('translate(6 6) scale(.81)',cabbage(false))
fig.cabbage=group('translate(6 6) scale(.81)',cabbage(true))
fig.corn=group('rotate(28 32 32)',
  path('M32 3Q50 3 44 48L32 56L20 47Q15 3 32 3','#e79016',wood)+
  repeat(6,i=>repeat(3,j=>oval(24+j*7,11+i*6.6+(j===1?-2:0),3.4,3,j===2?sun:'#ffea72')))+
  path('M32 61Q11 58 15 42Q16 33 8 24Q29 29 35 57Z',leaf,pine)+
  path('M30 59Q27 33 55 21Q48 31 47 42Q46 55 30 59Z','#51b868',pine)+
  line('M32 56Q34 45 43 36M26 49L20 38','#d7ef74',2.8))
fig.pepper=path('M7 56C25 47 17 21 35 18Q52 14 54 29C55 49 23 61 7 59Z','#fe4a31','#7c2340')+
  path('M10 57Q40 50 49 23Q63 44 24 56Z','#c6243b')+
  line('M23 44Q26 39 27 34M29 29L31 27','#ffcd89',3)+
  path('M29 18Q39 12 45 16Q45 4 57 5L57 11Q49 10 50 20L56 26L45 24L40 29L39 23Z',leaf,pine)
fig.beet=group('rotate(-16 32 32)',
  greens+line('M20 13L32 27L49 10M32 27L30 9','#c23163',2.5)+
  path('M31 54C4 44 11 21 27 22Q33 22 43 24C60 32 45 47 36 54L40 62Z','#ad225d','#5c1b4c')+
  path('M15 38Q13 23 31 23Q49 22 48 37Q39 51 15 38','#db3671')+
  line('M22 31L27 28M16 36L23 37M42 42L47 40','#fc92ac',3))
fig.squash=path('M37 17Q33 10 37 5L47 7Q43 13 46 18Z','#acc73c',pine)+
  path('M28 22C32 9 55 11 51 27Q47 31 46 42C44 67 4 61 11 39C14 30 23 34 28 22Z','#ffda50',wood)+
  path('M47 17Q54 20 46 33L44 45Q37 62 16 52Q37 53 39 39Q40 28 47 17','#fc9832')+
  line('M15 43Q16 37 22 36M32 23L36 19',cream,3)
fig.leek=group('translate(3 3) scale(.91) rotate(34 32 32)',
  path('M25 49L20 61M29 49L28 63M35 49L36 61M38 49L44 59','none','#f9d585',3)+
  path('M24 54Q25 30 10 11L19 8L27 19L25 2L36 2L37 21L45 5L55 9Q39 31 39 54Z','#75cc59',pine)+
  path('M13 12L18 10Q34 29 32 37Q22 21 13 12M34 38L47 7L53 10Q41 25 37 43Z','#349660')+
  path('M25 53Q25 38 21 28L30 34L35 25L38 29L38 53Z','#f9fabb')+
  line('M29 50L28 40M30 6L31 21','#fff',3))
fig.strawberry=path('M30 19C5 10-2 37 29 58Q35 63 49 45C69 17 44 13 30 19Z','#fa3e54','#75233b')+
  path('M51 23Q52 39 23 52L31 58Q60 41 51 23','#c62247')+
  [[15,30],[24,33],[33,32],[43,32],[20,40],[29,41],[39,40],[32,49]]
    .map(([x,y])=>oval(x,y,1.5,2.4,cream)).join('')+calyx
fig.sunflower=sprig(32,59,-70,1.15)+sprig(32,59,70,1.19)+
  repeat(12,i=>place(32,29,i*30,1,path('M0-5Q-13-17 0-27Q13-18 0-5',i%2?'#ffdf43':sun,'#c67a13',1.5)))+
  dot(32,29,14,'#824122','#672d2e')+dot(30,27,11,'#a15524')+
  repeat(7,i=>place(32,29,i*51,1,dot(0,8,1.9,'#ef9b38')))+dot(31,28,3,'#f2b645')
fig.lavender=[-30,30,0].map(a=>place(32,59,a,a? .86 : 1,
  line('M0 0V-44','#b6d562',3)+sprig(0,-3,a||52,.75)+
  repeat(4,i=>[-1,1].map(j=>place(0,-17-i*7,j*46,1,oval(0,-7,5,8,i%2?'#bb8afa':'#9760dc','#512969',1.5)+
    oval(-1,-10,2,3,'#edd6ff'))).join(''))+oval(0,-48,5,8,'#dfa4fb','#512969',1.5))).join('')+
  line('M27 53L37 53',sun,4)
fig.pineapple=[-56,56,-26,26,0].map(a=>place(32,29,a,1,path('M0 0Q-9-10 0-27Q11-12 0 0',a<0?'#99d14d':'#49b364',pine))).join('')+
  oval(32,41,18,20,'#ffa42e',wood)+oval(29,38,14,16,'#ffdd50')+
  line('M15 42L30 24M19 53L42 26M28 59L48 37M15 36L36 59M23 26L46 52M35 24L49 42','#d36d1c')+
  line('M21 33L25 29M20 42L23 39',cream,3)
fig.orchid=sprig(31,60,-63,1)+sprig(33,60,63,1)+
  [0,-142,142,-68,68].map(a=>place(32,30,a,1,
    path('M0 2C-9 1-20-21-6-25Q-1-28 6-25C20-22 10 0 0 2','#ffaeec','#873972')+
    path('M0 2Q-9-7-7-19Q-4-13 0-17Q3-14 8-20Q8-5 0 2','#ef66bf'))).join('')+
  path('M32 25L44 24L39 33Q46 48 32 46Q18 48 25 33L20 24Z','#ae2863','#781252')+
  dot(32,34,6,sun)+star(32,32)
fig.starfruit=group('rotate(12 32 32)',
  path('M32 4Q36 5 41 20L59 22Q63 23 58 29L46 40L50 55Q51 61 45 58L32 50L15 58Q12 59 14 51L17 39L5 28Q1 22 7 22L23 20Z','#feaf28',wood)+
  path('M32 7L40 23L59 24L43 36L47 54L32 45L16 54L21 36L5 24L25 23Z','#ffec54')+
  path('M32 8L34 29L57 24L37 34L47 53L32 37L17 53L27 34L7 24L30 29Z','#ffbf34')+
  star(32,32,1.3,'#fff9ae'))+star(11,12,.97)+star(54,47,.88)
const bell=path('M0 0C-9 0-14 11-11 21L-5 18L0 25L6 18L12 21Q12 0 0 0','#d9f8ff','#26708c')+
  path('M0 2L-5 16L0 22L5 16Z','#8ddfe6')+oval(0,0,5,4,'#72d399',pine)
fig.snowdrop=line('M28 58Q36 18 21 13Q12 9 10 22M30 58Q34-7 48 13L51 23','#8adc87',4)+
  sprig(29,59,-59,1.02,'#71deb4')+sprig(30,59,49,1.08,'#83d997')+
  place(13,20,-13,.9,bell)+place(50,18,11,1,bell)+star(32,7,.64)
fig.garden=path('M4 40L24 30L60 40L60 49L39 61L4 51Z','#af6238',wood)+
  path('M39 50L60 40L60 49L39 61Z','#77422b')+
  path('M4 40L24 27L60 39L39 51Z','#653729','#ecaf61',4)+
  line('M32 40Q29 20 40 19',pine,6)+line('M32 40Q29 20 40 19','#aadc49',3)+
  sprig(31,31,-49,1.23)+sprig(31,28,50,1.47,'#bfeb5c')+
  dot(22,40,2.3,'#d7864c')+dot(42,42,2.1,'#d7864c')
fig.pail=line('M9 28Q8 5 31 5Q57 6 55 28',ink,7)+line('M9 28Q8 5 31 5Q57 6 55 28','#ffcd61',4)+
  path('M8 23L55 23L49 53Q33 64 15 53Z','#50ccdb','#184968')+
  path('M40 31L53 25L48 52Q42 56 35 56Z','#298eb8')+
  oval(32,23,25,9,'#16628f','#19496a',3)+oval(32,26,22,5,'#73ecff')+oval(32,23,25,9,'none','#bdfff5',3)+
  path('M32 36Q19 51 32 53Q44 51 32 36',cream)+
  line('M17 35L20 48M17 25L24 24','#edfffa',3)
const handle='M12 34Q15 4 32 4Q49 4 52 34'
fig.basket=line(handle,wood,7)+line(handle,'#f6bc58',4)+
  dot(20,29,11,'#ef5035',wood)+sprig(23,20,-48,.7)+dot(44,28,11,'#fab22f',wood)+
  sprig(43,19,40,.75)+dot(33,30,9,leaf,pine)+
  path('M7 33L57 33L49 54Q31 63 15 54Z','#e4953c',wood)+
  line('M12 43Q32 49 52 43M13 50Q32 56 50 50M23 37L25 57M41 37L39 57','#9d522d',3)+
  line('M15 40L20 41M28 42L34 42M19 48L21 48M29 50L34 50',cream,2.5)+
  line('M7 33Q33 38 57 33',wood,9)+line('M7 33Q33 38 57 33','#ffce66',5)
fig.seeds=group('rotate(-14 32 32)',
  path('M11 6H51V56H11Z','#ffde90',wood)+path('M12 8H50V17H12ZM12 47H50V55H12Z','#de7d32')+
  line('M15 11H47M16 50H46',cream,2)+
  dot(31,32,13.5,cream,'#e4ad4c')+sprig(31,35,-55,.59)+sprig(30,35,50,.68)+line('M31 36V41',pine))+
  oval(46,52,8,6,'#c8944e',wood)+place(54,43,28,1,oval(0,0,5,8,'#f0bd65',wood)+oval(-1,-2,2,3,cream))
fig.sunrise=repeat(7,i=>place(32,36,i*30-90,1,line('M0-23V-29',sun,4)))+
  dot(32,36,17,sun,'#c7692d')+dot(30,33,13,'#ffec7d')+
  path('M5 38Q21 33 31 38Q41 43 59 38L53 47Q34 64 10 47Z','#288daa',ink)+
  line('M6 37Q20 32 32 37Q48 43 58 37M11 46L20 45M43 48L52 46','#8ef1ea',3)+
  line('M23 41H37M27 47H41M28 52H34',cream,3)+star(27,27,.79,'white')
fig.album=group('rotate(-10 32 32)',
  path('M12 9Q12 5 20 5H53V56H19Q12 56 12 51Z','#1c7874',ink,3)+
  path('M19 47H52V55H17Q11 51 19 47Z',cream,'#864c35')+
  path('M13 9L22 6V45L13 48Z','#745338')+line('M13 16L22 14M13 37L22 35M24 7V44',sun,3)+
  path('M37 10L49 24L37 39L25 24Z','#125350','#f2c25d')+
  star(37,24,1.42)+path('M33 50H43V61L38 57L33 61Z','#f34b44',wood,1.5))
fig.boat=line('M32 5V40',wood,4)+path('M32 4L46 8L32 13Z','#ff6251',wood,1.6)+
  path('M28 8L7 34L28 32Z','#fcffed','#427791')+
  path('M35 12Q48 15 55 35L35 32Z','#ffbf48',wood)+path('M35 14Q45 18 47 26L35 23Z','#ff7353')+
  path('M4 37Q31 41 60 36L48 51L16 51Z','#954633',wood)+
  line('M7 39Q32 43 57 38','#ffd574',4)+line('M13 49Q21 54 31 49Q42 55 51 49','#39afcb',7)+
  line('M8 49Q21 55 31 49Q42 55 55 49M23 58Q33 55 43 58','#a2ffff',3)
fig.compass=dot(32,8,6,'#573c31',sun,3)+dot(32,35,26,'#d48534',wood)+dot(32,33,24,'#ffdf83')+
  dot(32,34,20,'#135173',wood)+dot(32,34,16,'#1e767f')+
  repeat(8,i=>place(32,34,i*45,1,line('M0-18V-14',cream,2.4)))+
  place(32,34,31,1,path('M0-23L8 0L0 23L-8 0Z','#fff6d8',ink)+path('M0-21L7 0H-7Z','#fd5e47')+
    path('M0-21L7 0L0 21Z','#30173649')+dot(0,0,4,sun,wood))+star(13,17,.65)
fig.boot=path('M25 9H53L47 37L51 50Q51 59 41 58H13Q1 58 5 46Q6 38 17 38L26 32Z','#d96b31',wood)+
  path('M36 15H51L46 38L49 50H38Q42 37 36 15','#a44b2d')+
  path('M21 6L56 6L54 17L22 16Z','#fcb638',wood)+
  path('M5 49L32 49L38 46L50 46L52 55L49 59H37L33 56L28 59H10Q4 59 5 49Z','#473537',ink)+
  line('M10 45Q14 40 20 41M28 21L34 24M27 28L34 31',cream,3)+star(42,25,.75,sun)

// Only literal artwork enters the markup. Never interpolate the item argument.
export function produceIcon(id){
  const art=fig[id]||fig[String(id).replace(/Seed$/,'')]
  return art?`<svg xmlns="http://www.w3.org/2000/svg" class="produce-icon" aria-hidden="true" focusable="false" width="32" height="32" viewBox="0 0 64 64"><g stroke-linejoin="round" stroke-linecap="round" stroke="none">${art}</g></svg>`:''
}

