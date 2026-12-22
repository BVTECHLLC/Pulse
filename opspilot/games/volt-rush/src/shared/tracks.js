/** Shared, renderer-independent circuit data and spline math. Distances are world units. */
export const TRACKS = {
  coast: {
    name: 'Solar Coast', subtitle:'Sunset circuit • sweeping corners', sky: 0x69d9ff, ground:0xffd99b, fog:0x8be8ff,
    surface:0x35465b, accent:0xffa931, environment:'coast', width:23,
    points: [[0,0],[51,-5],[112,1],[159,35],[160,86],[127,114],[61,111],[4,105],[-55,80],[-63,30],[-35,-10]]
  },
  forest: {
    name: 'Emerald Run', subtitle:'Mountain forest • tight technical turns', sky:0x8bebed, ground:0x52b56d, fog:0x8ee6cc,
    surface:0x39465b, accent:0xb8ff61, environment:'forest', width:22,
    points:[[0,0],[55,-12],[114,3],[150,49],[140,99],[89,137],[25,139],[-43,109],[-69,53],[-52,4],[-26,-20]]
  },
  neon: {
    name: 'Neon Metropolis', subtitle:'Midnight city • fast and technical', sky:0x242049, ground:0x27345d, fog:0x332652,
    surface:0x29354f, accent:0xff64d8, environment:'neon', width:24,
    points:[[0,0],[48,-13],[105,-10],[161,16],[179,61],[163,105],[121,130],[50,124],[-14,101],[-50,56],[-36,8]]
  },
  candy: {
    name:'Candy Cloudway',subtitle:'Bubblegum skies • playful wide bends',sky:0xf6b9ed,ground:0xeac2ff,fog:0xffd7ef,
    surface:0x775c98,accent:0xffe373,environment:'candy',width:24,
    points:[[0,0],[58,-11],[116,-1],[166,37],[163,91],[119,126],[48,133],[-22,109],[-70,60],[-62,13],[-29,-15]]
  },
  moon: {
    name:'Lunar Loop',subtitle:'Starlight station • gravity-defying turns',sky:0x182b5f,ground:0x58608b,fog:0x243866,
    surface:0x293956,accent:0x6af6ee,environment:'moon',width:24,
    points:[[0,0],[61,-9],[127,1],[164,45],[159,99],[117,138],[51,141],[-19,116],[-71,66],[-65,10],[-24,-20]]
  },
  volcano: {
    name:'Ember Ridge',subtitle:'Glowing lava • smooth mountain sweeps',sky:0xfe9878,ground:0x533747,fog:0xec8c6e,
    surface:0x433d4f,accent:0xffb450,environment:'volcano',width:23,
    points:[[0,0],[53,-16],[115,-6],[166,31],[177,88],[132,132],[68,140],[-9,122],[-64,78],[-69,22],[-35,-19]]
  },
  dunes: {
    name:'Sunset Dunes',subtitle:'Desert highway • long flowing sweepers',sky:0xffc07a,ground:0xe8b878,fog:0xffcf96,
    surface:0x6b4a3a,accent:0xff8a3c,environment:'coast',width:25,
    points:[[0,0],[66,-6],[132,4],[196,30],[214,82],[176,120],[118,126],[84,150],[26,158],[-44,132],[-86,80],[-74,24],[-34,-14]]
  },
  glacier: {
    name:'Glacier Rift',subtitle:'Frozen canyon • icy technical esses',sky:0xbfe9ff,ground:0xa9d6ef,fog:0xd4f1ff,
    surface:0x2e4a63,accent:0x66e0ff,environment:'moon',width:21,
    points:[[0,0],[44,-18],[92,-8],[108,34],[150,52],[160,104],[112,126],[66,104],[24,120],[-28,128],[-66,92],[-78,40],[-58,-2],[-28,-20]]
  },
  speedway: {
    name:'Pulse Speedway',subtitle:'Pro circuit • flat-out banked straights',sky:0x1a1740,ground:0x1f2b55,fog:0x2a2150,
    surface:0x242f4c,accent:0x5bd6ff,environment:'neon',width:26,
    points:[[0,0],[72,-4],[148,2],[208,24],[224,70],[198,110],[140,120],[70,116],[2,120],[-58,104],[-84,58],[-70,12],[-30,-12]]
  },
  bitopia: {
    name:'Bitopia Boardwalk',subtitle:'Pet park • lighthouse hairpins',sky:0x56c8ed,ground:0x128caa,fog:0x97e1f0,
    surface:0x4b5663,accent:0xffcf57,environment:'bitopia',roadTexture:'coast',width:24,
    // Twin headlands around a narrow marina, followed by the long beach return.
    points:[[0,0],[56,0],[96,-19],[138,-34],[177,-21],[191,12],[173,46],[138,59],[127,89],[151,117],[156,151],[123,178],[69,164],[25,124],[-38,122],[-78,96],[-91,56],[-71,17],[-39,0]]
  },
  lumina: {
    name:'Lumina Lanterns',subtitle:'Crystal village • switchbacks at dusk',sky:0x33305e,ground:0x284654,fog:0x796fa1,
    surface:0x42456a,accent:0x79eaff,environment:'lumina',roadTexture:'neon',width:22,
    // A fast gate straight, linked village esses and a broad rising crescent.
    points:[[0,0],[51,-1],[87,19],[128,13],[161,-17],[201,-20],[226,10],[216,49],[177,78],[133,96],[101,129],[58,145],[16,135],[-1,100],[-38,84],[-76,72],[-88,38],[-64,8],[-29,0]]
  },
  grove: {
    name:'Firefly Grove',subtitle:'Golden canopy • winding river bends',sky:0xffd497,ground:0x648c53,fog:0xf5ca97,
    surface:0x454a50,accent:0xffed8e,environment:'grove',roadTexture:'forest',width:23,
    // The course folds inward on itself across a mossy crescent.
    points:[[0,0],[55,0],[119,-18],[164,4],[189,47],[182,91],[147,119],[112,102],[85,65],[47,65],[20,104],[12,151],[-28,180],[-71,166],[-88,125],[-69,87],[-74,46],[-56,10],[-25,0]]
  }
};
const smooth = (a,b,c,d,t) => 0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
function position(points,t){
  const n=points.length, pos=((t%1)+1)%1*n, i=Math.floor(pos), f=pos-i;
  const p0=points[(i+n-1)%n],p1=points[i],p2=points[(i+1)%n],p3=points[(i+2)%n];
  return {x:smooth(p0[0],p1[0],p2[0],p3[0],f),z:smooth(p0[1],p1[1],p2[1],p3[1],f)};
}
export function createTrack(id='coast'){
  const data=TRACKS[id]||TRACKS.coast, count=480, samples=[]; let length=0;
  for(let i=0;i<=count;i++){
    const p=position(data.points,i/count);
    if(i>0) length+=Math.hypot(p.x-samples[i-1].x,p.z-samples[i-1].z);
    samples.push({...p,s:length});
  }
  const sample=(s)=>{
    const norm=((s%length)+length)%length;
    let lo=0,hi=count;
    while(lo<hi){let mid=(lo+hi)>>1;if(samples[mid].s<norm)lo=mid+1;else hi=mid;}
    const b=Math.max(1,lo),a=b-1,p=samples[a],q=samples[b],t=(norm-p.s)/Math.max(.0001,q.s-p.s);
    const x=p.x+(q.x-p.x)*t,z=p.z+(q.z-p.z)*t,dx=q.x-p.x,dz=q.z-p.z;
    const len=Math.hypot(dx,dz)||1;
    return {x,z,tx:dx/len,tz:dz/len,nx:dz/len,nz:-dx/len,s:norm};
  };
  const nearest=(x,z)=>{
    let best=Infinity,result=null;
    for(let i=0;i<count;i++){
      const a=samples[i],b=samples[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
      const px=a.x+dx*t,pz=a.z+dz*t,d2=(x-px)**2+(z-pz)**2;
      if(d2<best){best=d2;const mag=Math.hypot(dx,dz)||1; result={x:px,z:pz,s:a.s+(b.s-a.s)*t,tx:dx/mag,tz:dz/mag, distance:Math.sqrt(d2), lateral:((x-px)*dz-(z-pz)*dx)/mag};}
    }
    return result;
  };
  return {...data,id,samples,length,sample,nearest};
}
