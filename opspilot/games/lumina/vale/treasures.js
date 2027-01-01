// Shared by the two shores. No user text or external images enter the SVG.
const white='#fffcec',gold='#ffd475',bronze='#ad6441',sea='#2cb9b0',mint='#9dfff0',blue='#4589bc'
const fill=(color,d)=>'<path fill="'+color+'" d="'+d+'"/>'
const point=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>'
const shine=fill(white,'M32 2L33.5 7L38 9L33.5 10.5L32 16L30.5 10.5L26 9L30.5 7Z')
const metal=(hilt,shade,jewel)=>fill(white,'M29 5 38 2 35 12 16 30 11 24Z')+
 fill(shade,'M38 2 35 12 16 30 14 26Z')+fill(hilt,'M7 15 25 33 21 36 14 30 7 38 2 33 10 25 4 19Z')+
 fill(shade,'M4 34 11 27 14 29 7 37Z')+point(14,26,5,shade)+point(14,26,3,jewel)+point(13,25,1,white)
const icons={
 fish:fill(gold,'M11 12 18 5 26 14 23 29 17 34 14 26Z')+fill(mint,'M2 20Q13 5 28 15L38 9 35 20 38 31 28 25Q12 35 2 20Z')+
  fill(sea,'M3 21Q16 26 28 19L35 20 38 31 28 25Q12 35 3 21Z')+fill(blue,'M16 20 26 17 20 25Z')+point(10,18,2.5,'#16355b')+point(9,17,1,white),
 ore:fill(bronze,'M2 29 9 12 18 15 24 4 35 11 38 29 22 37Z')+fill(gold,'M2 29 9 12 18 15 24 4 35 11 29 25 18 15 14 29Z')+
  fill('#ffe8a0','M9 12 18 15 14 29ZM24 4 35 11 28 15 18 15Z')+fill('#f39e3a','M14 29 28 19 22 37 3 29ZM28 19 38 29 22 37Z')+shine,
 pearl:fill('#e2a8df','M5 26Q-1 10 7 10Q9 3 15 6Q20 -2 25 6Q32 3 33 10Q41 10 35 26Z')+
  fill('#906bc1','M6 21 11 14 20 23 29 14 34 21 34 30H6Z')+point(20,21,11,'#8cc4ef')+
  point(18,19,9,'#ebffff')+point(15,16,3,white)+fill('#c193d2','M3 25Q20 32 37 25L30 35 20 38 10 35Z')+fill('#fbddff','M3 25Q20 30 37 25Q20 37 3 25Z')+shine,
 scale:fill('#215462','M20 1 36 11Q35 30 20 39Q5 30 4 11Z')+fill(sea,'M20 2 35 11Q34 28 20 36Q6 28 5 11Z')+
  fill(mint,'M20 2V36Q6 28 5 11Z')+fill('#237c76','M10 14 20 7 30 14 20 10ZM10 20 20 25 30 20 20 29Z')+shine,
 essence:fill('#8058c7','M20 1Q32 12 30 17L35 13Q45 38 20 39Q-6 36 7 12L12 19Z')+
  fill('#df9aff','M20 4Q24 17 20 21L29 12Q36 36 20 37Q6 36 10 23L13 27Z')+fill(white,'M20 18Q9 31 20 35Q31 31 20 18Z')+shine,
 shard:fill('#bc5e53','M3 10 13 18 20 3 27 18 37 10 33 34H7Z')+fill(gold,'M3 10 13 18 20 3 27 18 37 10 33 26H7ZM7 30H33V35H7Z')+
  fill('#ffeab7','M3 10 13 18 20 3V26H7Z')+fill('#954354','M20 10 25 20 20 29 15 20Z')+fill('#ff9990','M20 10 20 29 15 20Z')+shine,
 potion:fill('#b7e5ff','M13 6H27V11H25V15C25 18 35 19 35 28C35 42 5 42 5 28C5 19 15 18 15 15V11H13Z')+
  fill('#b7336b','M8 25Q14 20 21 24T32 24C39 40 2 40 8 25Z')+fill('#ff717f','M8 25Q14 20 21 24T32 24Q20 37 8 27Z')+
  fill(gold,'M14 2H26L25 8H15Z')+fill(white,'M18 24H22V27H25V31H22V34H18V31H15V27H18Z')+point(13,22,2,white)+shine,
 copper:metal(gold,bronze,mint),
 lunar:metal(mint,blue,white)+fill(mint,'M11 2A7 7 0 1 0 14 13A8 8 0 0 1 11 2Z'),
 crown:metal('#ffac70','#d34663',gold)+fill(gold,'M1 4 6 8 9 1 13 8 17 4 14 14H4Z')
}
export function treasureArt(id){
 return Object.hasOwn(icons,id)?'<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><g stroke="none">'+icons[id]+'</g></svg>':''
}

// Paint gathered goods in the same palette as their crafted descendants.
const leaf='#88db7c',red='#fb6673',violet='#b69cff',ink='#16304b'
const line=(color,d,w=2.6)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>'
const leafTip=fill(leaf,'M19 13Q21 1 35 3Q33 14 19 13Z')+line(bronze,'M20 15L16 5')
const fruit=(a,b)=>fill(a,'M20 13C0 4-1 38 15 37L20 36 25 37C41 38 40 4 20 13Z')+fill(b,'M6 21Q13 42 35 18Q37 39 21 35Q7 39 6 21Z')+line(white,'M10 22Q10 16 15 16')+leafTip
const drink=(a,b)=>fill(mint,'M8 10H32L28 38H12Z')+fill(a,'M11 15H29L26 35H14Z')+line(b,'M22 27L26 3H35',3)+point(14,10,7,white)+point(23,10,5,white)+point(19,5,4,b)+point(17,23,2,white)
const jar=(a,b)=>fill(mint,'M9 9H31L35 16V32Q35 37 30 37H10Q5 37 5 32V16Z')+fill(a,'M8 17H32V33H8Z')+fill(b,'M7 4H33V11H7ZM9 23Q20 30 32 22V33H9Z')+point(20,24,6,white)+point(20,24,3,b)+line(white,'M10 6H22')
const bowl=(a,b)=>point(13,18,8,a)+point(20,14,8,b)+point(27,18,8,a)+fill(white,'M2 18H38Q35 32 25 33V36H15V33Q5 32 2 18Z')+fill(a,'M5 22H35Q32 30 20 31Q8 30 5 22Z')+line(b,'M9 26H31')
const glass=(a,b)=>fill(a,'M4 29 9 11 22 2 36 13 30 32 16 38Z')+fill(b,'M4 29 20 17 36 13 30 32 16 38Z')+fill(white,'M9 11 22 2 20 17Z')+shine
const pie=a=>point(gold,20,20,18)+point(a,20,20,14)+line(gold,'M7 14L26 33M14 7L33 26M7 26L26 7M14 33L33 14',3)+shine
const glow=(a,b)=>point(a,20,20,16)+point(b,18,17,12)+point(white,13,12,4)+shine
const drops=(a,b)=>[[11,16],[20,15],[29,16],[15,25],[25,25],[20,33]].map(([x,y])=>point(b,x,y,6)+point(a,x-1,y-1,4)+point(white,x-2,y-3,1)).join('')
const garden={
 apple:fruit(red,'#ad3552'),honey:jar('#ffdd54','#db7f24'),bramble:leafTip+drops(violet,'#78498f'),glass:glass(mint,sea),stone:glass('#d6e3fb',violet),
 cap:fill(white,'M14 34 17 16H23L27 34Q20 40 14 34Z')+fill(red,'M2 22Q7 -3 24 4Q34 8 38 22Q20 26 2 22Z')+point(white,16,11,4)+point(white,27,17,3),
 egg:fill(white,'M20 2C33 2 44 38 20 38C-4 38 7 2 20 2Z')+point(bronze,14,16,2)+point(gold,24,25,4)+point(bronze,16,28,2),
 citrus:fruit('#ffe35b','#ed982e'),cacao:leafTip+fill('#f6ac51','M21 9Q42 28 10 39Q-1 14 21 9Z')+line(bronze,'M11 37Q7 20 20 10Q28 22 11 37Z'),
 ice:glass('#a0edff','#62afe8'),fir:line(gold,'M6 35L33 6')+line(mint,'M12 12V29H28M18 7V23H34M24 4V17H37',3)+line(sea,'M5 17V34H22'),
 jam:jar(red,'#ad3552'),tart:pie(red),soup:bowl('#edaf4d','#e75d37'),pie:pie('#a06b4c'),
 tea:line(gold,'M28 17Q46 16 29 30M5 36H32')+fill(mint,'M3 15H31Q32 34 17 34Q3 34 3 15Z')+line(white,'M11 11Q6 8 11 3M20 11Q15 8 20 3')+line(sea,'M8 24H27'),
 skewer:line(gold,'M4 36L36 4',3)+point(red,12,28,6)+point(gold,20,20,6)+point(leaf,28,12,6),
 salad:bowl(leaf,red),pickle:jar(leaf,sea),wrap:fill(gold,'M3 12 35 14 24 37H16Z')+point(leaf,11,12,8)+point(red,27,12,8)+point(gold,19,14,6)+fill(white,'M5 16 32 20 24 37H16Z'),
 chili:bowl(red,'#a33552'),bisque:bowl('#723662','#f6a5b8'),slaw:bowl(violet,leaf),
 cakes:fill(gold,'M3 18H37V35H3Z')+fill(white,'M3 13H37V21H3ZM3 26H37V30H3Z')+point(red,20,10,7)+leafTip,
 soda:drink(violet,mint),float:drink('#edaa42',leaf),chocolate:drops('#ae6743','#613038')+shine,
 lure:line(gold,'M25 19V30Q20 44 11 29L12 23 16 29')+fill(mint,'M25 3Q8 10 17 23Q37 20 25 3Z')+point(blue,23,11,3)+shine,
 chimes:fill(gold,'M2 12 20 2 38 12 34 16H5Z')+line(mint,'M9 17V30M20 17V37M31 17V30',4)+point(white,20,34,3),
 lantern:line(gold,'M15 8Q20 -4 25 8M8 13H32L29 33H11ZM10 35H30')+fill(bronze,'M4 13 14 6 26 6 36 13Z')+fill('#ffde7b','M13 29 18 16 24 22 26 29Z')+point(white,20,27,4),
 sprig:line(leaf,'M20 5A15 15 0 1 0 21 5Z',7)+point(red,20,7,5)+point(gold,8,30,3)+point(gold,33,27,3)+point(white,19,20,4),
 garland:line(gold,'M3 11Q20 42 37 11',4)+point(red,7,17,6)+point(violet,20,25,7)+point('#ffce60',33,17,6)+point(white,20,25,3),
 hen:point(white,17,23,13)+point(white,26,13,9)+point(red,26,5,4)+point(ink,27,12,2)+fill(gold,'M32 12 40 16 32 20Z')+point(gold,14,24,7),
 hive:fill(gold,'M4 35Q3 1 20 1Q37 1 36 35Z')+line(bronze,'M9 10H31M6 18H34M5 26H35M3 35H37')+point(ink,20,27,6),
 sprinkler:line(gold,'M20 34V16M8 35H32M14 16H26',4)+line(mint,'M20 14Q27 1 36 14M20 14Q12 1 4 14M4 18V23M36 18V23'),
 rod:line(gold,'M5 36L27 4')+line(mint,'M27 4L34 28Q30 36 26 28')+point(blue,12,29,6)+point(white,12,29,3),
 basketry:line(gold,'M8 20Q20 -9 32 20')+fill(bronze,'M2 14H38L32 35H8Z')+line(gold,'M3 17H37M7 24H33M8 31H31M13 18V35M20 18V35M27 18V35'),
 oar:line(bronze,'M3 37L25 15',5)+fill(gold,'M18 18 22 8 34 2 38 6 32 18 22 22Z'),
 hook:line(mint,'M27 7V28Q21 45 8 26V19L15 25',5)+point(gold,27,7,6)+point(ink,27,7,3),
 sickle:line(bronze,'M6 36L20 23',6)+fill(mint,'M17 2Q57 12 18 30L13 25Q43 17 17 2Z')+shine,
 beam:metal(leaf,sea,gold)+shine
}
for(const [id,a,b] of [['dace','#6ddef8',blue],['carp','#ffe173',bronze],['cod','#e2e8ff','#8584a5'],['koi',white,red]]){
 garden[id]=icons.fish.replaceAll(mint,a).replaceAll(sea,b)+point(b,23,17,2)
}
garden.skate=fill(blue,'M1 16 20 6 39 16 20 30Z')+line(mint,'M20 10V37M9 15L20 26 31 15')+point(white,13,13,2)+point(white,27,13,2)
Object.assign(icons,garden)
export function seedPacket(cropArt){
 if(!cropArt)return ''
 return '<svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true"><g stroke="none">'+
  fill('#d28647','M4 2H36V38H4Z')+fill('#ffedbf','M6 8H34V35H6Z')+line(white,'M6 5H34M7 36H33',1)+
  '<g transform="translate(6 8) scale(.87)">'+cropArt+'</g></g></svg>'
}
const frame=(core,rim)=>point(rim,20,20,18)+point(ink,20,20,15)+'<g transform="translate(5 5) scale(.75)">'+core+'</g>'
const spool=(cord,shine)=>fill(bronze,'M6 2H34V8H30V32H34V38H6V32H10V8H6Z')+
 fill(cord,'M8 7H32V33H8Z')+line(shine,'M10 15 30 9M10 21 30 15M10 27 30 21M10 32 30 26',3)
const dock=fill(bronze,'M4 31 11 8 30 8 37 31Z')+line(gold,'M12 9H29M9 16H31M6 23H33M4 30H36M9 21V36M31 21V36')+line(mint,'M2 36Q5 33 9 36T16 36T23 36T30 36T37 36')
const cannon=fill('#567da2','M5 16 30 4 37 16 12 26Z')+line(gold,'M29 3 37 17M22 9 26 18',4)+point(bronze,13,26,11)+point(gold,13,26,7)+point(ink,13,26,4)
Object.assign(icons,{
 roseheart:fill(red,'M20 37C-22 9 17 -5 20 12C25 -4 61 10 20 37Z')+point('#ffabb6',13,14,6)+shine,
 fuse:line(gold,'M29 8Q36 34 18 36Q2 36 5 21Q10 8 23 16Q30 27 18 28Q10 28 15 21',4)+shine,
 deepEye:frame(point(sea,20,20,16)+point(ink,20,20,10)+point(white,16,16,5),violet)+shine,
 ivoryChime:fill(white,'M2 30Q9 26 9 14Q18 -4 31 14Q31 27 38 30Z')+line(gold,'M7 28H33M17 34Q20 38 23 34',4)+shine,
 magmaCore:frame(glass(red,gold),red),jadeWing:fill(mint,'M4 35Q3 9 38 3L31 15 22 17 33 18 26 25 15 26 20 31Z')+line(sea,'M6 33 27 13')+shine,
 solarCoin:frame(point(gold,20,20,16)+point(bronze,20,20,11)+point(gold,20,20,6),gold)+shine,
 orbitLens:frame(glass(violet,blue),mint)+line(white,'M3 25Q37 18 37 10'),
 wardDraught:icons.potion.replaceAll('#b7336b',blue).replaceAll('#ff717f',sea),
 sonarFlare:line(mint,'M4 17Q20 2 36 17M9 22Q20 10 31 22M14 27Q20 21 26 27',4)+point(gold,20,33,4),
 attunement:frame(icons.essence,gold),stored_sprinkler:garden.sprinkler,
 stored_brazier:garden.soup.replaceAll('#edaf4d',bronze).replaceAll('#e75d37',mint)+fill(blue,'M12 17 15 7 19 12 24 1 29 17Z'),
 stored_arch:line(gold,'M6 36V16A14 14 0 0 1 34 16V36',4)+point(red,7,14,5)+point(red,20,6,5)+point(red,33,14,5)+leafTip,
 stored_dock:dock,deckMortar:cannon,broadside:'<g transform="translate(1 0) scale(.72)">'+cannon+'</g><g transform="translate(11 11) scale(.72)">'+cannon+'</g>',
 crownstone:frame(icons.shard,violet),gift:fill(red,'M4 12H36V36H4Z')+line(gold,'M4 18H36M20 12V36',4)+line(white,'M20 12Q3 -5 8 10L20 12Q37 -5 32 10Z'),
 canal:line(sea,'M2 22Q16 8 38 22M2 29Q16 15 38 29M2 36Q16 22 38 36',4)+leafTip,
 orchard:line(bronze,'M20 36V12',6)+point(leaf,13,19,10)+point(leaf,24,13,12)+point(leaf,29,21,9)+point(red,12,14,4)+point(red,28,23,4)+point(red,26,8,4),
 pier:dock+fill(mint,'M10 3H30V8H10Z')+line(white,'M12 2V16M28 2V16'),
 sunResin:glass(gold,'#df8236'),tideCord:spool('#15838b',mint),mistGlass:glow('#a9a5fc','#cecaff'),
 timber:fill(bronze,'M3 29 22 3 38 12 18 37Z')+line(gold,'M12 27 27 7M18 32 33 11')+point(gold,11,29,9)+point(bronze,11,29,6)+point(gold,11,29,3),
 scrap:fill('#6ca8bf','M5 8H24L19 19 34 14 37 28 24 37 16 29 3 35Z')+line(mint,'M5 8H24L19 19 34 14')+point(ink,12,15,3)+point(ink,26,27,4),
 Fireplum:fruit(violet,red),Moonpea:leafTip+point(mint,18,20,11)+point(sea,21,23,8)+point(white,15,17,4)+shine,
 Sunmelon:fruit(gold,leaf)+line(sea,'M13 16Q9 22 14 32M21 17V33M29 16Q33 22 28 32',2),
 seaSilk:spool(violet,white),prismglass:glass(violet,mint),tidePearl:glow(sea,mint)
})
const roll=(body,strap)=>fill(body,'M2 13Q4 6 9 7H30Q37 7 38 14V30H4Z')+
 point(bronze,31,19,9)+point(gold,31,19,6)+point(bronze,31,19,3)+line(strap,'M9 8V30M19 8V30',4)
Object.assign(icons,{
 fieldRoll:roll(white,red)+point(red,16,20,7)+line(white,'M13 20H19M16 17V23'),
 fireRack:[0,1,2].map(i=>point('#7d4956',9+11*i,22,8)+point(ink,9+11*i,22,6)+line(gold,'M'+(9+11*i)+' 14l2 -4')).join('')+line(bronze,'M5 31H35',6)+shine,
 rations:roll(leaf,gold)+leafTip,
 glasswork:glass(blue,sea)+'<g transform="translate(10 9) scale(.77)">'+glass(violet,mint)+'</g>',
 landing:dock+line(mint,'M8 7Q19 26 32 7',3),
 starfire:icons.potion.replaceAll('#b7336b',blue).replaceAll('#ff717f',violet)
})
