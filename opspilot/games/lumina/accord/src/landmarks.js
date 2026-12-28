import {stations} from './glass-lane.js'
import {bellScenery} from './bellspire.js'
import {ateliers} from './frontier-houses.js'
import {frontierSolids} from './frontier-solids.js'
import {settlementPlots,settlementSites} from './map.js'
import {surveys} from './surveys.js'
const sigil=q=>['sigil',q.x,q.z,1.6,1.6]
// Measured in metres at floor level. The visual builders use the same transforms
// as the simulation. Posts, low lamps and overhanging canopies are nonblocking.
export const scenery = {
  ...bellScenery,
  sea:[],
  ...Object.fromEntries(Object.values(ateliers).map(h=>[h.id,h.scenery])),
  ...Object.fromEntries(Object.entries(frontierSolids).map(([id,list])=>[id,list.map(({x,z,w,d})=>['quay',x,z,w,d])])),
  orchid:[
    ['bloom',-13,8,3.2,3],['bloom',14,-9,3.3,3.2],['bloom',-18,-17,3.8,3.8],
    ['fig',-13,-1,3,3],['fig',18,7,3.1,3.1],['fig',-11,-14,2.6,2.6],
    ['fig',12,1,2.6,2.6],['bloom',19,-18,3.1,3.1],['bloom',-20,2,3.3,3.2],
    sigil(surveys.petal)
  ],
  gale:[
    ...[-9,9].flatMap(x=>[8,-3,-14].map(z=>['compound',x,z,5,5])),
    sigil(surveys.brass)
  ],
  lagoon:[
    ['fan',-14,7,3.1,3.1],['fan',13,-5,3.4,3.4],['fan',-18,-15,3,3],
    ['bell',-13,-4,3.8,3.8],['bell',15,9,3.8,3.8],['bell',-11,-17,3.8,3.8],
    ['fan',19,2,2.9,2.9],['fan',-20,-5,2.9,2.9],sigil(surveys.star)
  ],
  arena:[
    ...Array.from({length:12},(_,j)=>{const t=(j+.5)*Math.PI/6;return ['column',16.2*Math.sin(t),-2+16.2*Math.cos(t),1.42,1.42]}),
    ['stand',-21,-3,3.8,19],['stand',21,-3,3.8,19],['dais',0,-20,10,3.7]
  ],
  settlement:[
    ['lodge',0,-21.35,10.9,1.35],['hearth',0,-20.53,2.2,.85],
    ...[-1,1].flatMap(side=>[['stalls',side*5,-18.45,1.1,6.2],['pool',side*4,-16.1,1.32,1.5]]),
    ...settlementPlots.map(p=>['plot',p.x,p.z,4,4]),
    ...settlementSites.filter(q=>q.kind!=='dock').map(q=>[q.kind,q.x,q.z,1.56,1.56]),
    ['board',0,11.8,2.43,.32],['windmill',19,-18,4.7,4.7],['store',-19,-19,4.6,3.7]
  ],
  harbor: [
    ['fountain',0,-2,2.86,2.86], ['solstice',4.8,-4,1.95,1.95],
    ['well',-14,-2,1.45,1.45], ['mill',-19,-16,4.35,4.35],
    ['beacon',20,18,4.44,4.44], ['booth',6.8,4.8,2.8,1.65],
    ['fish-stall',-14,17.6,3.3,2], ['bench',-5.8,6.7,2.1,.65],
    ['oak',-10,10,1.1,1.1], ['pine',-20,-8,1,1],
    ['rock',18,14,1.55,1.55], ['apple',-11.5,12.6,.86,.86],
    ['birch',-4.7,-5,.9,.9], ['evergreen',14,3,.85,.85],
    ['cherry',-15,-6,.9,.9], ['pink',-19,14.6,.9,.9],
    ['spruce',-11,16.3,.75,.75], ['gazebo',9.7,-17,4.15,4.15],
    ['millrace',-21.71,-11.764,4.94,2.351], ['millrace',-14.89,-11.764,2.436,2.351],
    ['market',-19,18,2.8,1.7], ['wind-tree',16.5,-2,.77,.77]
  ],
  ember: [
    ['archer',-9,3,3,3],['archer',9,-8,3,3],['keep',15.25,3,6.4,5.6],
    ['breach',-14.5,-7,6,4], ['ruins',16,-15,6.5,5], ['gatehouse',-16,-17,7.2,6],
    ['barricade',-15.5,11.8,7.6,2], ['mortar',17,12,4.8,4.8],
    ['tower',21,-6,3,3],['tower',-21,1,3,3],['tower',12,-20,3,3],
  ],
  caldera: [
    ['spire',-15,-15,3.7,3.7],['spire',14,6,3.9,3.9],['spire',-14.7,10,3.6,3.6],
    ['crystals',12,-6,3,3],['crystals',-10.6,-2,2.5,2.5],['crystals',-20,3,3.5,3.5],
    ['altar',17,-16.5,6.8,6],['altar',-19,-6,5.5,5.5],['crystals',20,13,3,3]
  ],
  frost: [
    ['lodge',-16,8.5,6,4.6],['christmas',12,10,2.5,2.5],
    ['fort',16,-5,6,6],['fort',-14,-15,5.7,6],['ice',-11,-2,2.6,2.6],
    ['ice',19,5,2.9,2.9],['ice',12,-16,3.4,3.4],['ice',-18,1,2.4,2.4],
    ['igloo',19,-17,5,5],['sleigh',18,14,3,1.5]
  ],
  home:[['fire',0,-3.8,2.8,1.52],['bed',-4,-3,2.08,2.8],['shelf',4,-4,2.3,.7],['sofa',-4.7,.45,1.5,2.2],['tea',4,1.5,2.2,1.6]],
  manor:[['throne',0,-3.3,3.2,2.1],['desk',-3,0,3,1.1],['library',-4,-3.9,2.6,.7],['fire',4,-3.8,2.7,1.7],['chess',3.8,.8,1.8,1.9]],
  chalet:[['christmas',-3.6,-2.7,2.4,2.4],['fire',1,-3.9,2.9,1.6],['bunk',4.4,-2.6,1.42,3],['bear',-4.2,2.3,2.2,1.6],['sofa',4,1.1,1.6,2.45]],
  library:[['atlas',0,-2.5,2.7,2.7],['library',-3.6,-4,2.6,.7],['shelf',3.6,-4,2.3,.7],['library',-4,-1,2.5,.65],['library',-4,1,2.5,.65],['map',3.9,.6,2.4,2.8]],
  inn:[['bar',-2.2,-2,5.3,1],['bottles',-2.2,-4.1,5.3,.66],['fire',3.7,-3.8,2.8,1.52],['supper',-3.1,1.4,2.6,2.4],['supper',3.4,.9,2.55,2.4]],
  forge:[['furnace',-2.8,-3.6,3.4,2],['anvil',-2.9,-.6,1.3,1.2],['tools',2.8,-3.8,3.8,1.1],['arms',4.55,.7,1.25,3.3],['ores',-4,2,1.9,2.1]],
  market:[['wares',-3.1,-2.5,3.5,2.7],['crystals',3.5,-3,2.7,2.7],['bar',3.9,.2,3,1],['potions',-4.2,1,2,2.5]]
}
for(const q of stations)scenery[q.zone].push(['tideStation',q.x,q.z-1.55,2.4,2.25])
export const obstacles=Object.fromEntries(Object.entries(scenery).map(([zone,objects])=>[zone,objects.map(([,x,z,w,d])=>({x,z,w,d}))]))
