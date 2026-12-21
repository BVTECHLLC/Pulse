// One footprint map for collision, the chart, cast shadows and architecture.
// Keep the harbor path clear at the south and the guardian court in the center.
const streets={
 rime:  {shops:[-16,-8,8,16],landmarks:[[-17,7],[-17,-8],[17,7],[17,-8]]},
 cinder:{shops:[-18,-8,8,17],landmarks:[[-19,5],[-12,-6],[13,9],[19,-10]]},
 falls: {shops:[-17,-8,8,18],landmarks:[[-13,9],[-19,-8],[17,1],[12,-10]]},
 solar: {shops:[-18,-8,8,18],landmarks:[[-12,5],[-18,-12],[12,5],[18,-12]]},
 orbit: {shops:[-16,-8,8,17],landmarks:[[-11,6],[-17,-4],[17,-4],[11,6]]}
}
export const frontierSolids=Object.fromEntries(Object.entries(streets).map(([id,{shops,landmarks}])=>[id,[
 ...shops.map(x=>({x,z:16.6,w:5.6,d:2.45})),
 ...landmarks.map(([x,z])=>({x,z,w:3.4,d:3.4}))
]]))
