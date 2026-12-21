// Hand-drawn at 40 units. The same silhouette marks a control, a shop and
// its inventory item. Local fills keep the icons portable in offline exports.
import {icon} from './icons.js'
const pearl='#fffae0',brass='#f6bf62',copper='#b65a34',amber='#ffe597',ink='#253445'
const aqua='#81eddf',sea='#27a9b3',ocean='#1e5985',ice='#c5f4ff',blue='#79c3ff'
const mint='#d6ff96',jade='#35bd8a',leaf='#669641',rose='#fb6475',pink='#ffaba5',iris='#bd9bff'
const path=(fill,d)=>'<path fill="'+fill+'" d="'+d+'"/>'
const line=(stroke,width,d)=>'<path fill="none" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round" stroke-linecap="round" d="'+d+'"/>'
const circle=(fill,x,y,r)=>'<circle fill="'+fill+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
const spark=(x,y,r,c=pearl)=>path(c,'M'+x+' '+(y-r)+'l'+[.24*r,.73*r,.76*r,.27*r,-.76*r,.27*r,-.24*r,.73*r,-.24*r,-.73*r,-.76*r,-.27*r,.76*r,-.27*r].join(' ')+'Z')
const flip=art=>'<g transform="translate(40 0) scale(-1 1)">'+art+'</g>'
const sword=path(ice,'M2 2L12 5 30 25 25 30 5 12Z')+path(blue,'M2 2L28 28 25 30 5 12Z')+
 path(brass,'M17 31L24 25 30 17 33 18 32 23 29 26 37 33 33 37 26 29 22 33 18 34Z')+
 line(pearl,2,'M18 31L25 26 31 18')+circle(amber,35,35,3)+circle(rose,26,26,2)
const mast=path(brass,'M17 3H20V29H17Z')+path(rose,'M20 3L33 6 20 10Z')
const hull=path(copper,'M2 26L39 25 33 34 10 35Z')+path(brass,'M2 26L39 24 37 28 5 30Z')+
 line(aqua,2.6,'M4 35Q8 37 12 35T20 35T28 35T36 35')
const flask=(liquid,shade)=>path(ice,'M13 7H27V10L25 11V15C25 18 34 20 34 27C34 41 6 41 6 27C6 20 15 18 15 15V11L13 10Z')+
 path(shade,'M18 10H22V16C22 20 32 21 32 27C32 38 8 38 8 27C8 21 18 20 18 16Z')+
 path(liquid,'M9 26Q14 22 20 25T31 25C33 37 6 37 9 26Z')+
 path(brass,'M14 2H26L25 8H15Z')+line(amber,2,'M14 3H26')+line(pearl,2.5,'M12 27Q12 25 15 23')+spark(25,30,3)
const fish=path(aqua,'M3 18Q15 3 28 16L38 11 35 21 38 29 28 25Q12 36 3 21Z')+path(sea,'M4 21Q16 26 28 20L36 25 28 24Q14 36 4 21Z')+
 path(brass,'M13 12L18 6 26 14ZM16 21L25 18 20 25Z')+circle(ink,10,18,2.3)+circle(pearl,10,17,1)+line(ice,1.8,'M14 15Q19 21 14 26')
const gem=path(aqua,'M2 15L10 5H30L38 15 20 36Z')+path(sea,'M2 15H38L20 36Z')+
 path(ice,'M2 15L10 5 15 15 20 5 30 5 25 15Z')+path(ocean,'M25 15H38L20 36Z')+path(aqua,'M14 15H26L20 36Z')+spark(30,8,6)
const tent=path(brass,'M2 35L20 5 38 35Z')+path(copper,'M2 35L20 5 20 35Z')+path(ink,'M12 35L20 18 28 35Z')+
 line(pearl,2,'M4 36L22 4M18 4L36 36')+path(rose,'M20 3L34 6 20 10Z')
const book=path(copper,'M2 7Q12 5 20 11Q29 5 38 7V34Q30 32 20 37Q10 32 2 34Z')+
 path(amber,'M4 4Q13 4 20 10V33Q13 28 4 29Z')+path(pearl,'M36 4Q26 4 20 10V33Q26 28 36 29Z')+
 line(copper,1.6,'M20 10V32M8 12L15 14M8 17L15 19M8 22L14 24M25 14L32 12M25 19L32 17')+
 path(rose,'M27 6L32 4V27L29 24 27 28Z')
const seal=path(amber,'M20 2L36 8V18Q35 30 20 38Q5 30 4 18V8Z')+
 path(ocean,'M20 6L32 11V18Q31 28 20 34Q9 28 8 18V11Z')+path(sea,'M20 6L32 11V18Q31 28 20 34Z')+
 spark(20,19,10,pearl)
const sail=mast+path(amber,'M16 6L2 24 16 23Z')+path(pearl,'M16 6L12 22 2 24Z')+
 path(aqua,'M21 10Q32 14 36 23L21 22Z')+path(sea,'M21 10L28 22 21 22Z')+hull
const radial=(petal,count=6)=>Array.from({length:count},(_,i)=>'<g transform="rotate('+360*i/count+' 20 20)">'+petal+'</g>').join('')
const art={
 Utensils:path(amber,'M2 17H38Q36 32 25 33V36H15V33Q4 32 2 17Z')+path(copper,'M3 20Q8 27 20 27Q32 27 37 20Q32 33 20 33Q8 33 3 20Z')+
  line(ice,2.5,'M11 13C6 8 16 7 11 3M20 13C15 8 25 7 20 3M29 13C24 8 34 7 29 3')+line(pearl,3,'M3 17H37'),
 Snowflake:radial(line(ice,3,'M20 19V3M15 7L20 12 25 7'))+circle(aqua,20,20,6)+spark(20,20,6),
 Flower2:radial(path(pink,'M20 20Q9 1 20 2Q31 1 20 20Z')+path(rose,'M20 20Q15 9 20 6Q25 9 20 20Z'))+circle(brass,20,20,7)+spark(20,20,7),
 Sun:radial(path(brass,'M16 10L20 1 24 10Z'),8)+circle(amber,20,20,11)+circle(pearl,18,18,7),
 Grape:path(mint,'M20 15Q21 0 37 3Q37 15 20 15Z')+line(brass,3,'M20 16Q18 4 12 4')+
  [[10,14],[19,14],[28,15],[15,23],[24,23],[19,32]].map(([x,y])=>circle('#8364cf',x,y,6)+circle(iris,x-1,y-1,4)+circle(pearl,x-2,y-2,1.5)).join(''),
 Waves:line(ice,4,'M3 10Q8 5 14 10T26 10T37 10')+line(aqua,4,'M3 20Q8 15 14 20T26 20T37 20')+line(sea,4,'M3 30Q8 25 14 30T26 30T37 30'),
 Mountain:path(blue,'M1 34L15 8 20 18 26 3 39 34Z')+path(sea,'M15 8L14 34 1 34ZM26 3L24 34 12 34Z')+path(ice,'M9 19L15 8 20 18 14 15ZM18 20L26 3 33 20 26 14 23 20 21 17Z'),
 Pickaxe:path(copper,'M24 10L31 16 11 38 5 33Z')+line(brass,3,'M8 32L28 11')+
  path(blue,'M3 5Q33 0 36 36L22 18Z')+path(ice,'M3 5Q35 0 36 36Q27 12 3 5Z')+line(amber,4,'M20 16L29 6'),
 Feather:path(ice,'M6 31C7 16 17 2 37 2L30 14H24L31 17Q23 31 6 31Z')+path(blue,'M6 31L37 2 30 14H24L31 17Q23 31 6 31Z')+line(brass,3,'M3 37L27 12'),
 Medal:path(rose,'M3 2H14L24 18H11Z')+path(blue,'M37 2H26L16 18H29Z')+circle(brass,20,25,13)+circle(copper,20,25,9)+spark(20,25,9),
 Eye:path(ice,'M2 20Q20 -5 38 20Q20 45 2 20Z')+circle(sea,20,20,11)+circle(ink,20,20,8)+spark(18,18,8),
 Music:path(brass,'M12 8L35 3V27H31V13L16 16V31H12Z')+circle(amber,9,31,7)+circle(amber,28,26,7)+line(pearl,2,'M12 8L34 3'),
 Settings:radial(path(brass,'M17 2H23L24 10H16Z'),8)+circle(brass,20,20,14)+circle(copper,20,20,10)+circle(ink,20,20,7)+circle(aqua,20,20,4),
 Sprout:line(mint,3,'M20 34Q21 25 17 20M20 26L25 17')+
  path(mint,'M19 22Q4 24 2 10Q19 9 19 22Z')+path(leaf,'M2 10L19 22Q5 24 2 10Z')+
  path('#a4f581','M21 20Q20 3 38 3Q38 21 21 20Z')+path(jade,'M38 3L21 20Q38 21 38 3Z')+
  path(brass,'M5 36Q17 25 35 36Z')+spark(17,6,4),
 Leaf:path(mint,'M6 32C0 9 22 8 36 3C36 27 26 38 6 32Z')+path(jade,'M6 32L34 7Q34 36 6 32Z')+line(amber,2.5,'M3 37L25 15M13 27V18M18 22H27'),
 Footprints:path(brass,'M9 11L13 3 18 9Q30 7 34 23L29 21Q32 27 31 34L17 29 12 36 4 31 7 22Z')+
  path(copper,'M17 12Q28 13 28 31L17 26 12 33 6 30 11 22Z')+
  path(pearl,'M12 10L15 11 12 19 5 29 4 27 8 20Z')+circle(ink,15,17,2)+line(amber,2,'M6 24L12 28 24 26'),
 Hammer:path(copper,'M25 11L31 16 12 37 5 33Z')+path(brass,'M24 12L27 14 8 34 6 32Z')+
  path(ice,'M5 5Q13 0 25 7L37 18 29 27 17 15 16 11Z')+path(blue,'M5 5L24 10 35 21 29 27 17 15 16 11Z')+
  line(pearl,2,'M24 19L31 13')+path(brass,'M21 18L28 9 31 12 24 21Z'),
 Trophy:path(brass,'M7 4H33L30 17Q29 23 23 25V30L31 33V37H9V33L17 30V25Q11 23 10 17Z')+
  line(amber,2.7,'M10 9H3Q3 19 13 20M30 9H37Q37 19 27 20')+
  path(copper,'M27 6Q28 24 17 24L23 25Q32 22 32 6Z')+line(pearl,3,'M7 5H33M11 34H29')+spark(20,14,7),
 Map:path(amber,'M2 9L14 4 26 9 38 4V31L26 36 14 31 2 36Z')+
  path('#c79047','M14 4L26 9V36L14 31Z')+path(pearl,'M26 9L38 4V31L26 36Z')+
  path(jade,'M3 17L9 14 11 18 8 20 9 26 3 30ZM22 9L27 11 37 7V15L29 17 25 15Z')+
  line(copper,2,'M8 11Q18 10 17 20T29 24')+line('#d74747',3,'M29 21L35 27M35 21L29 27'),
 Ship:mast+path(pearl,'M8 9H16V22H5Q9 17 8 9Z')+path(blue,'M21 12H33Q32 17 35 22H21Z')+hull,
 Sailboat:sail,Shield:seal,ShieldCheck:seal,
 Compass:circle(brass,20,20,18)+circle(ocean,20,20,15)+line(amber,1.5,'M20 5V9M5 20H9M31 20H35M20 31V35')+
  path(pearl,'M31 8L25 24 9 32 15 16Z')+path(rose,'M31 8L25 24 15 16Z')+path(aqua,'M20 20L25 24 9 32Z')+circle(ink,20,20,2.6),
 TentTree:tent+spark(7,12,5,amber),
 Backpack:line(amber,3,'M14 9Q14 0 20 2Q26 1 26 9')+
  path(copper,'M5 13Q7 6 20 6Q33 6 35 13L37 33 32 37H8L3 33Z')+
  path('#eea657','M6 12Q7 6 20 6Q33 6 34 12L32 19 20 23 8 19Z')+
  path(amber,'M9 24H31V33H9Z')+path('#95503d','M11 27H29V33H11Z')+path(ink,'M16 15H24V24H16Z')+path(aqua,'M18 17H22V22H18Z'),
 BookOpen:book,BookMarked:book,ScrollText:book,
 Gem:gem,Swords:sword+flip(sword),Fish:fish,FishSymbol:fish,
 FlaskConical:flask(rose,'#963864'),Bomb:circle('#5f486b',17,23,14)+circle(ink,19,25,11)+line(brass,4,'M24 12L28 7')+spark(32,7,7,amber)+line(pink,3,'M7 22Q9 15 14 14'),
 Axe:path(copper,'M30 4L36 9 11 38 5 33Z')+line(brass,2,'M7 32L31 5')+
  path(ice,'M4 4Q19 6 26 12L36 21Q34 32 29 36Q25 17 4 12Z')+path(blue,'M4 10Q19 11 30 23V35Q23 16 4 13Z')+line(brass,3,'M19 16L26 9'),
 Zap:path(iris,'M23 2L9 22H19L11 39 35 14H24L34 2Z')+path(pearl,'M23 2L9 22H19L15 32 30 17H19L28 2Z'),
 Sparkles:spark(16,21,17,iris)+spark(16,21,10,pearl)+spark(31,8,7,aqua)+spark(31,31,6,ice),
 Sunrise:path(brass,'M2 21L10 18 7 9 15 13 20 1 25 13 33 9 30 18 38 21 29 26H11Z')+circle(pearl,20,21,7)+line(aqua,3,'M4 29H36M10 35H30'),
 Wind:line(ice,3.4,'M4 13H21Q29 13 28 8T19 7M2 21H31Q38 21 36 15')+line(aqua,3.4,'M7 28H20Q29 28 26 34Q23 38 17 34'),
 Crosshair:line(pink,3,'M20 2V10M20 30V38M2 20H10M30 20H38')+'<circle cx="20" cy="20" r="13" fill="none" stroke="#ffebbd" stroke-width="3"/>'+circle(rose,20,20,5),
 Anchor:line(brass,4,'M20 11V34M10 16H30M5 24Q20 45 35 24')+circle(amber,20,8,6)+circle(ink,20,8,2.5)+path(ice,'M2 20L13 24 4 31ZM38 20L27 24 36 31Z'),
 DoorOpen:path(amber,'M5 36V4H29V36Z')+path(copper,'M8 7L24 10V32L8 36Z')+circle(pearl,20,21,2)+line(aqua,3.8,'M26 22H38L32 16M38 22L32 28'),
 Flag:path(rose,'M8 5Q16 1 22 5T37 5L31 14 38 21Q29 25 22 21T8 21Z')+line(brass,3,'M8 4V37')+spark(20,13,6),
 Shirt:path(amber,'M3 10L14 4Q20 10 26 4L37 10 34 18 30 17 31 36H9L10 17 6 18Z')+path(sea,'M7 12L14 7 20 13 26 7 33 12 31 15 28 14 28 32H12V14L9 15Z')+spark(20,19,7),
 Wheat:line('#faba59',3,'M4 36L30 10')+path(amber,'M9 28Q3 24 6 14Q13 17 9 28ZM17 20Q11 16 15 7Q22 12 17 20ZM24 14Q22 5 36 2Q36 14 24 14ZM12 30Q20 26 24 32Q16 36 12 30ZM20 22Q28 18 33 24Q25 28 20 22ZM28 14Q36 10 39 16Q31 20 28 14Z'),
 ShoppingBag:line(amber,3,'M13 13V9Q20 -3 27 9V13')+path(amber,'M6 11H34L37 36H3Z')+path(sea,'M9 14H31L33 33H7Z')+spark(20,23,8),
 TreePine:path(brass,'M18 26H22V39H18Z')+path(jade,'M20 1L31 17H27L34 25H29L38 33H2L11 25H6L13 17H9Z')+path(mint,'M20 1V30L4 33 12 24H7L14 16H10Z'),
 Flame:path(rose,'M17 1Q30 8 30 19L34 13Q44 38 20 38Q2 38 4 13L10 21Q18 14 17 1Z')+path(amber,'M21 16Q18 23 12 27Q9 38 20 38Q32 38 21 16Z'),
 Moon:path(amber,'M25 2A18 18 0 1 0 38 27A16 16 0 0 1 25 2Z')+spark(28,12,7),
 Castle:path(amber,'M3 12H11V20H14V9H26V20H29V12H37V36H3Z')+path(rose,'M1 12L7 4 13 12ZM12 10L20 1 28 10ZM27 12L33 4 39 12Z')+
  path(copper,'M5 21H35V36H5Z')+path(ink,'M16 36V29Q20 22 24 29V36ZM18 18V13H22V18Z')
}
export function enamel(id,size=28){
 if(!Object.hasOwn(art,id))return icon(id,size)
 return '<svg aria-hidden="true" class="enamel" width="'+size+'" height="'+size+'" viewBox="0 0 40 40">'+art[id]+'</svg>'
}
