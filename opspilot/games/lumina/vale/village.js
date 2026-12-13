import {stalls,quayHouses} from './atlas.js';

// Dawnwell. All measurements are in the same world units as the collision map.
// Local +Z is the front of a wall. Build each landmark into a single static batch.
const {sin, cos, PI, hypot} = Math;
const tau = PI*2, up=[0,1,0];
const ink = '#332637', beam = '#573744', oak = '#8c5141', pine = '#bf7750';
const slate = '#544854', rock = '#88818a', stone = '#baa8a1', shell = '#e4ccaa';
const brass = '#bd7535', gold = '#f3b647', glint = '#ffdf86', bronze = '#935332';
const green = '#265354', copper = '#257c74', verdigris = '#3d9f8a';
const lamp = [1.57,1.03,.38], star = [1.6,1.38,.81], honey = [1.23,.67,.21];
const blue = [ .30,1.25,1.18 ], vine = ['#355941','#567c43','#84a34d','#9eb654'];
const radial = (r,y,a) => [r*sin(a),y,r*cos(a)];
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const unit = v => {const l = hypot(...v); return v.map(t=>t/l)};
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
function dice(n) {return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}

// Oriented triangles let ridge tiles, tie beams, strings of lights, and arches
// share a local coordinate system without building a scene graph at runtime.
function frame(b,x,z,a=0,y0=0) {
  const s=sin(a), c=cos(a);
  const p=([u,y,w])=>[x+u*c+w*s,y+y0,z+w*c-u*s];
  const normal=([u,y,w])=>[u*c+w*s,y,w*c-u*s];
  const tri=(u,v,w,col,n)=>b.tri(p(u),p(v),p(w),col,n&&normal(n));
  const quad=(u,v,w,t,col,n)=>b.quad(p(u),p(v),p(w),p(t),col,n&&normal(n));
  function box(u,y,w,width,h,d,col) {
    const l=u-width/2,r=u+width/2,F=w+d/2,B=w-d/2,t=y+h;
    // Rail ties and inlaid wood lie flush with the paving.
    if(t<=.052&&h<.04){
      quad([l,t,F],[r,t,F],[r,t,B],[l,t,B],col);
      return;
    }
    quad([l,y,F],[r,y,F],[r,t,F],[l,t,F],col);
    quad([r,y,B],[l,y,B],[l,t,B],[r,t,B],col);
    quad([l,y,B],[l,y,F],[l,t,F],[l,t,B],col);
    quad([r,y,F],[r,y,B],[r,t,B],[r,t,F],col);
    quad([l,t,F],[r,t,F],[r,t,B],[l,t,B],col);
    if(y>.68)quad([l,y,B],[r,y,B],[r,y,F],[l,y,F],col);
  }
  // Front and sill only. The remaining faces sit inside the plaster walls.
  function facing(u,y,w,width,h,d,col) {
    const l=u-width/2,r=u+width/2,F=w+d/2,t=y+h;
    quad([l,y,F],[r,y,F],[r,t,F],[l,t,F],col);
    if(width>.08)quad([l,t,F],[r,t,F],[r,t,w],[l,t,w],col);
  }
  function spire(u,y,w,r,h,col,top=0,n=6) {
    for(let j=0;j<n;j++){
      const v=(i,q,Y)=>[u+q*sin(tau*i/n),Y,w+q*cos(tau*i/n)];
      const A=v(j,r,y),B=v(j+1,r,y),C=v(j+1,top,y+h),D=v(j,top,y+h);
      if(!r)tri(A,C,D,col);
      else if(!top)tri(A,B,D,col);
      else quad(A,B,C,D,col);
    }
  }
  function jewel(u,y,w,r,h,col,n=6) {
    spire(u,y-h*.5,w,0,h*.5,col,r,n); spire(u,y,w,r,h*.5,col,0,n);
  }
  // Open-ended where beams intersect. Rounded rods on the bell and ropes,
  // square timbers for the building braces.
  function rod(A,B,r,col,R=r,n=r<.056?3:4) {
    const axis=unit(sub(B,A));
    const side=unit(cross(axis,Math.abs(axis[1])>.98?[1,0,0]:[0,1,0]));
    const up=cross(axis,side);
    const point=(q,rad,j)=>q.map((v,i)=>v+rad*(side[i]*cos(j)+up[i]*sin(j)));
    for(let i=0;i<n;i++) {
      const q=tau*(i+.5)/n,t=tau*(i+1.5)/n;
      quad(point(A,r,q),point(A,r,t),point(B,R,t),point(B,R,q),col);
    }
  }
  function chain(path,r,col,n=r<.056?3:4) {
    for(let j=1;j<path.length;j++) rod(path[j-1],path[j],r,col,r,n);
  }
  // Flat leadwork on glass. Joined mitres need only two triangles per span.
  function edging(path,r,col) {
    const trim=path.map(([x,y,z],i)=>{
      const a=path[Math.max(0,i-1)],d=path[Math.min(i+1,path.length-1)]
      const k=r/(hypot(d[0]-a[0],d[1]-a[1])||1)
      const u=(d[1]-a[1])*k,v=(a[0]-d[0])*k
      return [[x+u,y+v,z+.005],[x-u,y-v,z+.005]]
    })
    for(let i=1;i<trim.length;i++)quad(...trim[i-1],trim[i][1],trim[i][0],col,[0,0,1])
  }
  function plane(points,col) {
    for(let i=2;i<points.length;i++)tri(points[0],points[i-1],points[i],col,[0,0,1]);
  }
  function ring(u,y,w,r,width,col,n=12) {
    for(let i=0;i<n;i++){
      const A=tau*i/n,B=tau*(i+1)/n;
      const v=(a,t)=>[u+sin(a)*t,y+cos(a)*t,w];
      if(width>=r)tri([u,y,w],v(B,r),v(A,r),col,[0,0,1]);
      else quad(v(A,r-width),v(A,r),v(B,r),v(B,r-width),col,[0,0,1]);
    }
  }
  return {tri,quad,box,facing,spire,jewel,rod,chain,edging,plane,ring,
    rotate:(ang)=>frame(b,x,z,a+ang,y0),
    at:(u,w,ang=0)=>{const [X,,Z]=p([u,0,w]);return frame(b,X,Z,a+ang,y0)}};
}

function lantern(f,x,y,z,scale=1) {
  const R=.136*scale;
  f.spire(x,y-.22*scale,z,R*.45,.07*scale,bronze,R,5);
  f.spire(x,y-.15*scale,z,R,.28*scale,lamp,R*.78,5);
  f.spire(x,y+.13*scale,z,R*1.28,.15*scale,brass,.024,5);
  f.jewel(x,y-.23*scale,z,R*.45,.135*scale,gold,4);
  for(const d of [-1,1])f.rod([x+d*R,y-.15*scale,z],[x+d*R*.78,y+.14*scale,z],.016*scale,ink);
}
function arch(f,u,y,z,r,h,col,edge,thickness=.05) {
  const t=y+h;
  const pts=[[u-r,y,z],[u-r,t-r*1.25,z],[u-r*.78,t-r*.66,z],[u,t,z],
             [u+r*.78,t-r*.66,z],[u+r,t-r*1.25,z],[u+r,y,z]];
  f.plane(pts,col);
  f.edging(pts,thickness,edge);
}
function windowLight(f,u,y,w,r,h,tint=lamp) {
  arch(f,u,y,w,r,h,tint,ink,.056);
  f.box(u,y-.055,w,2*r+.22,.1,.16,oak);
  f.facing(u,y,w+.023,.043,h-.032,.046,beam);
  const l=y+h*.44;
  f.plane([[u-r,l,w+.055],[u,l+r*1.35,w+.055],[u+r,l,w+.055],[u,l-r*1.35,w+.055]],star);
  f.edging([[u-r,l,w+.064],[u,l+r*1.35,w+.064],[u+r,l,w+.064],[u,l-r*1.35,w+.064],[u-r,l,w+.064]],.021,brass);
}
function cascade(f,u,y,w,len,rng,flowers) {
  const n=Math.ceil(len/.105);
  for(let i=0;i<n;i++) {
    const a=u+.086*sin(i*.8)+(rng()-.5)*.09, b=y-i*.104, z=w+.054*rng();
    const R=(1-.45*i/n)*(.076+rng()*.096),dx=(i%2?1:-1)*R;
    const color=flowers && i>n*.38?['#9b5bb5','#dd89c3','#814484'][i%3]:vine[Math.floor(rng()*4)];
    const tip=[a+dx,b-R*1.5,z+.04],top=[a,b,z];
    f.tri(top,[a+dx-R,b-R*.4,z+.035],tip,color,[0,.4,.916]);
    f.tri(top,tip,[a+dx+R,b-R*.8,z-.01],color,[.55,.3,.78]);
  }
}
function pot(f,u,w,y,rng) {
  f.spire(u,y,w,.13,.33,'#be5a3f',.25);
  f.spire(u,y+.31,w,.26,.06,brass,.26);
  f.spire(u,y+.37,w,.21,.04,beam);
  for(let i=0;i<9;i++){
    const a=tau*i/9,tx=u+.32*sin(a),tz=w+.32*cos(a),ty=y+.58+rng()*.25;
    f.tri([u-.08,y+.37,w],[u+.08,y+.37,w+.12],[tx,ty,tz],vine[i%4],[.12,.8,.588]);
    if(i%2)f.jewel(tx,ty,tz,.064,.155,i%3?'#ff937b':'#ffe5a0',4);
  }
}
const slatePalettes=[
  ['#164453','#20586a','#246778','#377e89','#359196','#4fa89b'],
  ['#382047','#482967','#57347f','#703a99','#9955b8','#c486d9'],
  ['#32354d','#3d466b','#46547d','#50648b','#64799a','#8494ae']
];
// Swept ridge with slightly bowed eaves. Each tile has a lowered point,
// a raised lap, an irregular enamel tint and a thin dark underside.
function tiledRoof(f,eave,rise,half,depth,style,rng) {
  const palette=slatePalettes[style];
  const rowCount=8, colCount=8;
  for(const sign of [-1,1]){
    function roofPoint(t,z,dy=0){
      return [sign*half*t,eave+rise*(1-t)-.27*sin(PI*t)+.11*Math.pow(z/depth,4)+dy,z];
    }
    for(let j=0;j<rowCount;j++){
      const t=j/rowCount,T=(j+1)/rowCount;
      // One dark backing strip per course beneath the scalloped edges.
      f.quad(roofPoint(t,-depth,-.139),roofPoint(t,depth,-.139),
             roofPoint(T,depth,-.139),roofPoint(T,-depth,-.139),ink,[sign*.75,.661,0]);
      for(let k=0;k<colCount+(j%2);k++) {
        const l=2*depth*Math.max(0,k-(j%2)*.5)/colCount-depth;
        const r=2*depth*Math.min(1,(k+1-(j%2)*.5)/colCount)-depth;
        const p=roofPoint(t,l,.016),q=roofPoint(t,r,.016);
        const o=roofPoint(T+.008,l,.061),s=roofPoint(T+.008,r,.061);
        const tip=roofPoint(T+.037,(l+r)*.5,.058);
        const col=palette[1+Math.min(4,Math.floor(rng()*3.25+t*1.45))];
        const normal=unit([sign*(rise+.85*cos(PI*t)),half+.23,rng()*.24-.12]);
        f.quad(p,q,s,o,col,normal);
        f.tri(o,s,tip,col,normal);
      }
    }
    for(const end of [-1,1]){
      const line=Array.from({length:8},(_,i)=>roofPoint(i/7,depth*end,.017));
      f.chain(line,.135,beam);
      f.edging(line.map(([x,y,z])=>[x,y+.08,z+.092*end]),.048,pine);
      f.jewel(sign*half,eave+.12,end*depth,.098,.306,brass,5);
    }
    f.box(sign*(half-.03),eave-.09,0,.16,.16,depth*2,oak);
  }
  for(let i=0;i<10;i++){
    const A=depth*(i/5-1),B=A+depth*.203;
    const v=z=>[0,eave+rise+.022+.11*Math.pow(z/depth,4),z];
    f.rod(v(A),v(B),.112,i%3===0?brass:palette[4],.143,7);
  }
  for(const k of [-1,1]){
    const t=eave+rise;
    f.rod([0,t,k*depth],[0,t+.34,k*(depth+.2)],.17,oak,.049);
    f.jewel(0,t+.41,k*(depth+.2),.108,.315,gold,5);
  }
}

function cottage(b,x,z,angle,style) {
  const rng=dice(378+style*172), f=frame(b,x,z,angle);
  const W=1.63,D=1.26,H=[2.63,2.46,2.93][style],peak=H+[2.24,2.13,2.42][style];
  const plaster=['#ebca91','#efd2b6','#c7b2a3'][style];
  const panel=['#296358','#80413f','#344662'][style];
  f.box(0,-.05,0,2*W+.1,.42,2*D+.1,slate);
  f.box(0,.35,0,W*2,H-.35,D*2,plaster);
  for(const d of [-1,1]){
    const face=f.rotate(d===1?0:PI);
    const side=f.rotate(PI*.5*d);
    face.tri([-W,H,D],[W,H,D],[0,peak-.03,D],plaster);
    for(const wall of [side,face]){
      const w=wall===side?D:W, r=wall===side?W:D;
      wall.facing(0,.34,r,2*w+.14,.115,.164,beam);
      wall.facing(0,H-.16,r,2*w+.15,.175,.23,beam);
      wall.facing(0,H-.29,r,2*w+.15,.058,.14,oak);
      const stones=wall===side?6:8;
      for(let j=0;j<stones;j++){
        wall.facing(w*((j+.5)*2/stones-1),.014,r+.025,2*w/stones-.019,.3,.135,[rock,stone,'#9c8781'][j%3]);
      }
      for(const k of [-1,1])wall.box(k*(w-.034),.32,r,.154,H-.26,.16,beam);
    }
    for(const k of [-1,1]){
      face.facing(k*.57,.35,D,.121,H-.39,.13,beam);
      face.rod([k*(W-.05),H-.92,D+.046],[k*(W-.65),H-.1,D+.055],.078,beam);
      face.rod([k*(W-.03),H-.11,D+.061],[0,peak-.03,D+.07],.118,beam);
      face.rod([k*1.26,H+.12,D+.053],[k*.53,H+.67,D+.053],.087,oak);
      face.facing(k*.54,H-.02,D,.093,1.13,.119,beam);
      face.rod([k*1.55,H-.74,D],[k*1.55,H-.21,D+.49],.084,oak);
      face.box(k*1.55,H-.22,D+.29,.144,.123,.667,beam);
      windowLight(face,k*1.04,.91,D+.061,.285,1.05,d===1?lamp:honey);
      if(d===1) {
        face.box(k*1.04,.716,D+.166,.829,.148,.215,oak);
        face.box(k*1.04,.82,D+.2,.849,.066,.231,pine);
        for(let j=0;j<5;j++) {
          const X=k*1.04+.148*(j-2);
          face.jewel(X,.91+rng()*.062,D+.233,.125,.235,vine[j%4],4);
          face.jewel(X,1.011+rng()*.106,D+.259,.072,.118,['#ffd77a','#eb6c71','#ffc6bd'][j%3],4);
        }
      }
      side.rod([k*D,.42,W+.049],[k*.079,H-.2,W+.052],.075,beam);
    }
    side.facing(0,.36,W,.146,H-.38,.17,beam);
    for(const k of [-1,1])windowLight(side,k*.574,1.035,W+.109,.291,1.068,honey);
    const cy=H+.55;
    face.ring(0,cy,D+.04,.412,.422,ink);
    face.ring(0,cy,D+.064,.342,.342,style===2?lamp:blue);
    face.ring(0,cy,D+.074,.365,.042,brass);
    face.ring(0,cy,D+.076,.213,.035,beam,4);
    for(const k of [-1,1])face.rod([-.237,cy+k*.237,D+.088],[.237,cy-k*.237,D+.088],.026,beam);
    face.jewel(0,cy,D+.104,.092,.224,star);
    face.facing(0,H+1.015,D,.132,peak-H-1.101,.108,beam);
    for(let j=0;j<5;j++){
      cascade(side,D*(j/2-1),H-.121,W+.21,.32+rng()*1.0,rng,style===0);
      if(j<3)cascade(face,d*(W-.17*j),H-.192,D+.214,.38+rng()*.65,rng,style===2);
    }
  }
  arch(f,0,.139,D+.044,.47,1.962,ink,beam,.11);
  arch(f,0,.139,D+.077,.392,1.845,panel,oak,.054);
  for(let j=-2;j<=2;j++)f.facing(j*.15,.187,D+.081,.017,1.476,.012,ink);
  for(const y of [.444,1.283])f.facing(-.181,y,D+.106,.414,.051,.036,brass);
  f.jewel(.267,.933,D+.133,.067,.132,gold);
  f.ring(0,1.572,D+.125,.191,.191,lamp,4);
  f.ring(0,1.572,D+.136,.216,.051,brass,4);
  f.box(0,.008,D+.18,1.287,.12,.449,rock);
  f.box(0,.126,D+.089,1.079,.112,.248,stone);
  f.box(.587,2.12,D+.23,.07,.061,.55,bronze);
  lantern(f,.587,1.83,D+.464,.92);
  pot(f,style===1?-1.37:1.34,D+.334,0,rng);
  tiledRoof(f,H-.09,peak-H+.265,W+.32,D+.457,style,rng);
  // Corbelled chimney with uneven masonry courses and two terracotta flues.
  const c=style===0?-1:1,Y=peak-.39;
  f.box(c,H-.17,-.58,.523,Y-H+.17,.542,rock);
  for(let i=0;i<6;i++)f.box(c,Y-1.31+i*.214,-.58,.539,.196,.548,[stone,'#ad8c82',rock][i%3]);
  f.box(c,Y-.148,-.58,.683,.131,.67,slate);
  f.box(c,Y-.018,-.58,.72,.095,.687,stone);
  for(const k of [-1,1]){
    const h=k===1?.354:.25;
    f.spire(c+k*.157,Y+.062,-.58,.132,h,bronze,.113);
    f.spire(c+k*.157,Y+h+.041,-.58,.141,.072,brass,.141);
    f.spire(c+k*.157,Y+h+.114,-.58,.121,.012,ink);
  }
}

function bellTower(b) {
  const f=frame(b,-5,-6,-.075),rng=dice(707);
  function band(y,r,h,R,col,n=8){f.spire(0,y,0,r,h,col,R,n)}
  // Tapered limestone plinth and masonry skirt, with four high windows.
  band(-.1,1.85,.37,1.85,slate);
  band(.27,1.85,.19,1.56,stone);
  band(.46,1.56,.14,1.56,rock);
  band(.6,1.56,.62,1.27,stone);
  band(1.22,1.32,.17,1.32,brass);
  band(1.39,1.29,4.35,1.18,shell);
  for(let j=0;j<4;j++) {
    const side=f.rotate(PI*.5*j), corner=side.rotate(PI*.25);
    const a=side.rotate(.125*PI), m=side.rotate(-.125*PI);
    for(const face of [a,m]){
      arch(face,0,1.62,1.205,.318,3.602,green,rock,.065);
      arch(face,0,1.849,1.228,.234,3.128,j%2?lamp:blue,brass,.027);
      face.facing(0,1.87,1.26,.044,3.13,.044,green);
      for(let k=0;k<3;k++)face.ring(0,2.4+.832*k,1.288,.27,.038,green,4);
      face.box(0,1.6,1.18,.8,.132,.218,rock);
    }
    side.spire(0,.22,1.394,.384,4.82,stone,.162);
    side.spire(0,4.94,1.394,.207,.127,brass,.207);
    side.spire(0,5.067,1.394,.266,.814,copper);
    side.jewel(0,5.875,1.394,.08,.234,gold);
    corner.spire(0,.15,1.555,.315,2.34,shell,.202);
    corner.spire(0,2.49,1.555,.28,.12,bronze,.28);
    corner.chain([[0,2.594,1.555],[0,3.14,1.545],[0,3.77,1.362],[0,4.09,1.09]],.27,stone,5);
    corner.chain([[0,2.6,1.785],[0,3.17,1.74],[0,3.82,1.55],[0,4.34,1.021]],.067,brass);
    corner.rod([0,3.99,1.2],[0,5.964,1.196],.176,rock,.155,6);
    for(let i=0;i<4;i++)cascade(side,-.35+i*.24,5.783,1.39,.55+rng()*1.47,rng,i%3===0);
  }
  band(5.62,1.21,.426,1.734,rock);
  band(5.881,1.617,.121,1.69,brass);
  band(6.046,1.788,.187,1.788,stone);
  band(6.233,1.773,.158,1.473,brass);
  band(6.391,1.477,.098,1.477,slate);
  band(6.489,1.477,.001,0,rock);
  // Freestanding belfry. No filled wall behind the bell, so its silhouette
  // reads against the sky from the lake, the road and the eastern foothills.
  for(let i=0;i<4;i++){
    const g=f.rotate(i*PI/2),c=g.rotate(PI*.25);
    const post=.986;
    g.spire(post,6.2,post,.265,.513,stone,.258);
    g.spire(post,6.68,post,.282,.131,brass,.282);
    g.spire(post,6.82,post,.17,2.589,shell,.149);
    g.spire(post,9.288,post,.182,.269,stone,.282);
    for(const y of [6.82,7.059,9.21,9.4])g.spire(post,y,post,.211,.079,gold,.211);
    for(const sign of [-1,1]) {
      const points=[[sign*post,8.219,post],[sign*.856,8.888,post],
                    [sign*.575,9.22,post],[0,9.59,post]];
      g.chain(points,.138,stone,6);
      g.chain(points.map(([u,y,z])=>[u,y-.092,z+.096]),.04,brass);
      g.tri(points[1],[sign*post,9.59,post],[0,9.59,post],stone,[0,0,1]);
    }
    g.ring(0,9.428,1.077,.196,.072,gold,4);
    g.jewel(0,9.407,1.076,.081,.246,blue);
    // Outward fluted pinnacles repeat the silhouette of the great spire.
    c.rod([0,7.863,1.438],[0,8.79,1.714],.087,brass,.15,5);
    c.spire(0,8.75,1.693,.145,.526,stone,.249);
    c.spire(0,9.276,1.693,.256,.138,brass,.256);
    c.spire(0,9.414,1.693,.331,.499,verdigris,.178);
    c.spire(0,9.913,1.693,.192,1.14,copper,.033);
    c.jewel(0,11.091,1.693,.078,.394,gold);
    c.rod([0,8.311,1.549],[0,8.658,2.145],.058,brass,.034);
    c.rod([0,8.629,2.128],[0,8.202,2.128],.023,bronze);
    lantern(c,0,7.853,2.128,1.245);
  }
  // Cast bronze shell, luminous glass lip, engraved ribs and bell clapper.
  band(7.192,.128,1.691,.094,bronze);
  f.jewel(0,7.031,0,.213,.447,star,8);
  band(7.295,.828,.133,.828,brass,20);
  band(7.428,.846,.105,.787,lamp,20);
  band(7.533,.787,.256,.594,gold,20);
  band(7.789,.594,.574,.502,brass,20);
  band(8.363,.544,.117,.519,star,20);
  band(8.48,.509,.278,.279,gold,20);
  band(8.758,.287,.158,.208,bronze,12);
  band(8.916,.114,.747,.114,ink);
  for(let j=0;j<10;j++) {
    const g=f.rotate(tau*j/10);
    g.ring(0,8.053,.568,.183,.085,lamp,4);
    g.rod([0,7.759,.619],[0,8.371,.507],.027,gold);
  }
  // Swept roof over a gold-trimmed lantern gallery.
  band(9.515,0,.01,1.765,ink);
  band(9.525,1.765,.161,1.765,brass);
  band(9.686,1.884,.324,1.457,verdigris);
  band(10.01,1.457,.596,1.132,copper);
  band(10.606,1.132,.785,.777,green);
  band(11.391,.818,.133,.8,gold);
  band(11.524,.677,.494,.677,honey);
  for(let i=0;i<8;i++) {
    const g=f.rotate(tau*i/8);
    g.chain([[0,9.68,1.949],[0,10.037,1.465],[0,10.618,1.136],[0,11.457,.782]],.037,gold);
    g.rod([0,11.475,.686],[0,12.161,.686],.073,brass);
    g.jewel(0,9.635,1.924,.08,.381,glint);
  }
  band(11.996,.756,.106,.842,brass);
  band(12.102,.915,.364,.649,verdigris);
  band(12.466,.649,.611,.315,copper);
  band(13.077,.315,1.056,.062,green);
  band(13.338,.282,.084,.268,brass);
  f.jewel(0,14.089,0,.142,.407,gold);
  band(14.05,.054,1.183,.021,gold);
  // A gilded half-wheel with three trailing ribbons marks the Bellkeepers.
  f.ring(0,14.646,0,.327,.059,gold,16);
  f.ring(0,14.646,0,.195,.054,glint,4);
  f.jewel(0,14.646,0,.091,.233,star);
  f.rod([-.709,14.646,0],[.706,14.646,0],.034,gold);
  f.tri([.642,14.518,0],[.968,14.646,0],[.642,14.764,0],gold,[0,0,1]);
  for(let j=0;j<3;j++){
    const pts=[[-.54,14.78-j*.113,0],[-.896,14.719-j*.124,.151],[-1.321,14.73-j*.129,.069],[-1.714+.191*j,14.878-j*.155,-.1]];
    for(let i=1;i<4;i++) {
      const down=q=>[q[0],q[1]-.077,q[2]];
      f.quad(pts[i-1],pts[i],down(pts[i]),down(pts[i-1]),j===1?gold:'#bd3044',[0,.16,.987]);
    }
  }
}

function landing(b) {
  const f=frame(b,-10,2),rng=dice(6111);
  for(const k of [-1,1])f.box(-3,-.176,k*.627,5.99,.152,.138,beam);
  for(let j=0;j<21;j++){
    const x=-(j+.5)*6/21;
    f.box(x,-.023,0,.273,.088,1.755+rng()*.072,[pine,oak,'#bc724d','#a66541','#ad6641'][Math.floor(rng()*5)]);
    for(const k of [-1,1]){
      f.tri([x-.022,.067,k*.68],[x+.019,.067,k*.68+.02],[x+.017,.067,k*.68-.022],ink,up);
      const dx=x+.038*(rng()-.5),z=k*(.846+rng()*.032);
      f.tri([dx-.013,.067,z],[dx+.002,.067,z-.386*rng()*k],[dx+.016,.067,z],oak,[0,1,0]);
    }
  }
  for(const sign of [-1,1]){
    const Z=.826*sign;
    for(let i=0;i<4;i++) {
      const X=-.218-i*1.841;
      f.spire(X,-1,Z,.096,1.659,oak,.096);
      f.spire(X,.628,Z,.123,.056,brass,.123);
      f.spire(X,.684,Z,.123,.023,pine);
      for(let k=0;k<3;k++)f.spire(X,.443+k*.053,Z,.109,.039,stone,.109);
      if(i>0&&!(i===3&&sign===1)) {
        f.chain(Array.from({length:7},(_,j)=>[X+j*1.841/6,.518-.212*sin(PI*j/6),Z]),.029,'#ddb47b');
      }
      if(i===3&&sign===-1){
        f.rod([X,.62,Z],[X,2.152,Z],.076,beam);
        f.rod([X-.138,2.125,Z],[X+.491,2.125,Z],.074,pine);
        f.rod([X,1.704,Z],[X+.358,2.119,Z],.042,oak);
        f.rod([X+.413,2.119,Z],[X+.413,1.93,Z],.018,brass);
        lantern(f,X+.413,1.676,Z,1.056);
      }
    }
  }
  // Rod, float, bait bucket and a small stack of creels.
  f.rod([-5.162,.141,.504],[-6.146,.848,.731],.043,brass,.027,5);
  f.rod([-6.146,.848,.731],[-7.019,1.206,.921],.027,pine,.012,5);
  f.rod([-7.019,1.206,.921],[-7.019,-.128,.921],.005,stone);
  f.jewel(-7.019,-.092,.921,.061,.168,'#f76442');
  f.spire(-5.071,.065,.527,.162,.336,oak,.226);
  f.spire(-5.071,.401,.527,.236,.044,slate,.236);
  f.spire(-5.071,.399,.527,.231,.008,green);
  for(let i=0;i<2;i++) {
    const box=f.at(-2.869-.49*i,-.426,.147-i*.312);
    box.box(0,.063,0,.465,.356,.467,oak);
    for(let j=0;j<5;j++)box.box(0,.077+.074*j,0,.477,.049,.48,pine);
    for(const k of [-1,1])box.box(k*.17,.064,0,.043,.409,.489,brass);
  }
}

function mine(b) {
  const f=frame(b,13.89,2,-PI/2),rng=dice(7811);
  function boulder(x,y,z,w,h,d) {
    const n=7,angle=rng()*.9;
    const edges=Array.from({length:n},(_,i)=>{
      const a=angle+i*tau/n, k=.55+rng()*.36;
      return [[x+w*sin(a),y,z+d*cos(a)],[x+w*k*sin(a),y+h*(.63+rng()*.31),z+d*k*cos(a)]];
    });
    for(let i=0;i<n;i++){
      const [A,B]=edges[i],[C,D]=edges[(i+1)%n];
      f.tri(A,C,D,['#555462','#626273','#646777'][i%3]);
      f.tri(D,B,A,['#706a72','#494956','#777681'][i%3]);
      f.tri(B,D,[x,y+h,z],rng()<.38?'#7f8c5c':'#918f88');
    }
  }
  // A real, open portal. The gold seam is on the west approach and the
  // descent is in the middle of the tunnel. The road continues east.
  for(const k of [-1,1]){
    for(let i=0;i<5;i++)boulder(k*(2.63+rng()*.369),-.163,1.27-i*1.19,1.35,4.74+rng()*2.22,1.58);
    for(let i=0;i<6;i++)boulder(k*(2.217+rng()*1.273),-.103,.471+rng()*.621,.897,1.017+rng()*2.281,1.11);
    f.box(k*1.693,0,-1.14,.294,3.54,4.13,'#53465b');
    f.box(k*1.49,0,-3.03,.537,3.1,.484,rock);
    lantern(f,k*1.296,2.376,-3.246,1.23);
  }
  for(let j=0;j<4;j++)boulder(0,3.312,.319-j*1.06,2.291,1.612+rng()*1.36,1.021);
  f.box(0,3.178,-1.19,3.36,.552,4.24,slate);
  for(let j=0;j<4;j++){
    const W=1.418,Z=-2.961+j*1.157;
    f.box(0,2.869,Z,W*2+.379,.319,.243,beam);
    for(const k of [-1,1]){
      f.box(k*W,0,Z,.193,2.901,.235,oak);
      f.rod([k*W,2.057,Z],[k*(W-.614),2.939,Z],.122,oak);
      f.box(k*1.428,.458,Z,.235,.211,.297,brass);
    }
  }
  for(let j=0;j<22;j++){
    const z=-3.29+j*.322;
    f.box(0,.01,z,1.39,.009,.154,j%2?oak:beam);
  }
  for(let j=0;j<2;j++)b.disc(15,.02+j*.005,2,1.062-j*.082,j?slate:blue,36);
  f.box(0,.03,-1.11,.474,.01,.474,blue);
  for(const k of [-1,1]){
    f.box(k*.447,.021,.033,.058,.018,6.828,slate);
    f.box(k*.447,.04,.033,.074,.005,6.828,stone);
    for(let j=0;j<6;j++){
      f.box(k*1.597,j*.312,.595,.545,.287,.71,[rock,stone,'#93817b'][j%3]);
    }
    f.box(k*1.597,1.781,.596,.644,.134,.798,brass);
    f.box(k*1.577,1.76,1.102,.072,.081,.524,beam);
    lantern(f,k*1.577,1.375,1.32,1.22);
    f.box(k*1.261,.071,.89,.088,1.807,.107,oak);
  }
  // Each voussoir has its own front face, radial joints and intrados.
  for(let i=0;i<13;i++){
    const A=PI*(i+.017)/13,B=PI*(i+.983)/13;
    const inner=i===6?1.142:1.304,outer=i===6?2.016:1.89;
    const p=(a,r,z)=>[cos(a)*r,1.876+sin(a)*r,z];
    const z=i===6?1.161:1.004;
    f.quad(p(A,inner,z),p(A,outer,z),p(B,outer,z),p(B,inner,z),i===6?brass:[stone,'#998e84',rock][i%3]);
    f.quad(p(A,inner,z),p(B,inner,z),p(B,inner,-.008),p(A,inner,-.008),slate);
    f.quad(p(A,outer,-.008),p(B,outer,-.008),p(B,outer,z),p(A,outer,z),stone);
    for(const a of [A,B])f.quad(p(a,inner,-.008),p(a,outer,-.008),p(a,outer,z),p(a,inner,z),rock);
  }
  f.jewel(0,3.446,1.199,.216,.668,lamp,4);
  f.ring(0,3.446,1.235,.391,.041,gold,4);
  function crystals(x,y,z,n,s){
    for(let i=0;i<n;i++){
      const a=tau*i/n,v=[x+.156*s*sin(a),y,z+.184*s*cos(a)];
      const h=s*(.319+rng()*.683);
      const t=[x+h*.52*sin(a),y+h,z+h*.522*cos(a)],mid=mix(v,t,.727);
      f.rod(v,mid,s*.094,i%2?gold:brass,s*.142,5);
      f.rod(mid,t,s*.142,i%3?lamp:glint,s*.001,5);
    }
  }
  crystals(-1.084,.016,3.622,9,1.517);
  crystals(1.278,.057,3.469,7,1.247);
  crystals(-.616,3.63,.49,8,1.39);
  crystals(.903,3.421,.288,6,.976);
  for(let i=0;i<8;i++)cascade(f,1.355+i*.157,3.413,.937,1.29*rng(),rng,false);
}

// Each booth has a different silhouette and counter display. The merchant's
// awning faces east, the forge and the ranger's board face the central road.
function market(b,x,z,kind) {
  const f=frame(b,x,z,x<0?PI/2:-PI/2);
  const dye=['#773da4','#215478','#168b9b'][kind];
  const trim=['#ff8768','#849bb2','#81c893'][kind];
  const rng=dice(778+kind);
  const w=1.073;
  f.box(0,.012,0,w*2,.123,1.352,beam);
  for(let j=0;j<9;j++){
    const u=(j-4)*.23;
    f.box(u,.132,-.557,.221,1.432,.079,j%2?pine:oak);
    f.box(u,.142,.504,.221,.594,.082,j%2?oak:beam);
  }
  f.box(0,.723,.149,2*w+.098,.123,1.141,pine);
  f.box(0,.695,.702,2*w+.049,.079,.078,brass);
  f.box(0,1.562,-.551,2*w+.111,.11,.114,beam);
  for(const k of [-1,1]){
    f.box(k*w,0,-.492,.144,2.567,.144,beam);
    f.box(k*w,0,.569,.112,2.249,.114,oak);
    f.rod([k*w,1.769,.57],[k*w,2.276,.054],.082,brass);
    f.rod([k*w,2.299,.416],[k*w,2.299,.993],.051,beam);
    f.rod([k*w,2.23,.933],[k*w,2.024,.933],.022,brass);
    lantern(f,k*w,1.789,.933,.896);
    f.jewel(k*w,2.719,-.519,.124,.432,gold);
    f.box(k*w,.503,.567,.155,.144,.145,brass);
  }
  for(let i=0;i<11;i++){
    const u=(i-5.5)*.231,v=u+.231,m=(u+v)/2;
    const Y=2.233-.108*cos(m*1.239), col=i%2?shell:dye;
    const a=[u,Y,.892],d=[v,Y,.892];
    f.quad([u,2.46,-.896],[u,2.573,-.414],[v,2.573,-.414],[v,2.46,-.896],col,up);
    f.quad([u,2.573,-.414],[u,Y+.217,.244],[v,Y+.217,.244],[v,2.573,-.414],col,up);
    f.quad([u,Y+.217,.244],a,d,[v,Y+.217,.244],col,up);
    f.tri(a,[m,Y-.201,.945],d,col,[0,.2,.98]);
    f.tri([u+.058,Y-.024,.905],[m,Y-.13,.937],[v-.058,Y-.024,.905],i%2?trim:gold,[0,.23,.97]);
  }
  if(kind===0){
    for(let i=0;i<6;i++){
      const u=.318*(i-2.5),h=.172+rng()*.191,c=[blue,lamp,'#ed61a3'][i%3];
      f.spire(u,.842,.294,.092,h*.601,c,.117,6);
      f.spire(u,.842+h*.601,.294,.117,h*.236,c,.052,6);
      f.spire(u,.842+h*.837,.294,.056,h*.189,bronze,.054,6);
      f.spire(u,.842+h,.294,.069,.054,gold,.069,6);
      for(let j=0;j<2;j++)f.jewel(u,.148*j+.92,-.272,.164,.204,['#ea7139','#ffc93d','#acd343'][i%3],5);
    }
    pot(f,-1.24,-.137,0,rng);
  }else if(kind===1){
    f.spire(.37,.834,.11,.384,.213,'#292943',.34,8);
    f.spire(.37,1.055,.11,.372,.099,brass,.373,8);
    for(let i=0;i<9;i++){
      const a=i*tau/9;
      f.jewel(.37+.206*sin(a),1.162,.11+.206*cos(a),.117,.219+rng()*.393,i%3?honey:lamp,5);
    }
    for(let i=0;i<3;i++){
      const u=-.866+i*.181;
      f.box(u,.852,.225,.162,.095,.224,rock);
      f.box(u,.942,.225,.133,.093,.199,gold);
    }
    f.box(-.713,.311,-.479,.342,2.646,.338,rock);
    f.box(-.713,2.91,-.479,.441,.186,.411,slate);
  }else{
    f.box(0,1.094,-.249,1.816,.906,.162,ink);
    for(let j=0;j<5;j++){
      const u=(j-2)*.324,h=.322+.267*rng();
      f.box(u,1.817-h,-.148,.285,h,.025,shell);
      f.jewel(u,1.798,-.118,.043,.074,'#ea4f41',5);
      for(let k=0;k<3;k++)f.box(u,1.702-.064*k,-.129,.192-.025*k,.018,.008,oak);
    }
    for(let i=0;i<4;i++)f.rod([i*.418-.67,.942,.432],[i*.418-.67,.903,-.184],.107,i%2?stone:shell,.104,6);
  }
  for(let i=0;i<5;i++)cascade(f,-1.083+.53*i,.668,.787,.164+rng()*.234,rng,i%2===1);
}
function festival(b) {
  const f=frame(b,0,0);
  // Paired tension lines keep the center of the road and the sightline to
  // the stag clear. Smaller lights can be seen from around the bend.
  for(const k of [-1,1]){
    const p=t=>[k*(3.2+.37*sin(PI*t)),3.842-.74*sin(PI*t),11.92+t*6.25];
    for(const z of [11.92,18.17]){
      f.spire(k*3.2,0,z,.098,3.864,oak,.054,6);
      f.jewel(k*3.2,3.93,z,.106,.338,blue,6);
    }
    for(let i=0;i<13;i++){
      const A=p(i/13),D=p((i+1)/13),[x,y,z]=p((i+.5)/13);
      f.rod(A,D,.021,brass);
      if(i%3===0){
        f.rod([x,y,z],[x,y-.17,z],.018,bronze);
        lantern(f,x,y-.364,z,.811);
      }else{
        f.tri(A,[x-.044,y-.383,z+.033],D,['#e05946','#e7bc66','#438489','#c03c60'][i%4],[k*.77,.31,.549]);
      }
    }
  }
}

// A moored packet skiff in the channel. The hull arcs and billowed lateen
// panels are authored as geometry so they also appear in the reflection pass.
function skiff(b){
  const f=frame(b,-19.55,-4.35,-.61);
  const rim=(u,k,h)=>[u*2.34,.294+u*u*.383+h,k*(1-u*u)*.69];
  for(const k of [-1,1]){
    for(let i=0;i<10;i++){
      const u=i*.2-1,v=u+.2;
      const bottom=t=>[t*2.1,-.49+t*t*.234,k*(1-t*t)*.414];
      f.quad(rim(u,k,0),rim(v,k,0),bottom(v),bottom(u),i%2?oak:beam,[0,.15,k*.982]);
      f.quad(rim(u,k,0),rim(v,k,0),rim(v,k,.083),rim(u,k,.083),gold,[0,.19,.978*k]);
      f.quad(rim(u,k,0),rim(v,k,0),rim(v,0,0),rim(u,0,0),pine,up);
    }
    f.rod([k*2.257,.468,0],[k*2.48,.977,0],.091,brass,.047);
    f.jewel(k*2.48,1.008,0,.074,.184,lamp);
    f.rod([k*2.232,.689,0],[0,3.885,0],.016,stone);
  }
  f.spire(0,.204,0,.076,3.941,beam,.043,5);
  f.rod([-1.936,1.137,0],[.171,.933,0],.056,oak);
  const sail=(k,u,v)=>[k*(1-v)*u*1.94,1+v*2.723+.15*u*(1-v),.37*sin(PI*u)*(1-v)+.038];
  for(const k of [-1,1])for(let i=0;i<7;i++){
    const a=i/7,d=(i+1)/7,t=k>0?.83:1;
    const p=(u,v)=>sail(k,u,v*t);
    f.quad(p(a,0),p(d,0),p(d,.082),p(a,.082),gold,[0,.3,.954]);
    f.quad(p(a,.082),p(d,.082),p(d,.957),p(a,.957),k>0?shell:i===6?gold:i%2?'#b5243c':'#d04444',[k*(a-.45),.28,.93]);
    f.tri(p(a,.957),p(d,.957),p(0,1),brass,[0,.34,.94]);
  }
  f.tri([0,4.15,0],[0,3.8,0],[1.087,4.05,-.217],'#db3036',[0,.148,.989]);
  f.jewel(0,4.146,0,.069,.181,star);
}
export function village(add) {
  // Broadside from the trail, with the gables angled towards the lake road.
  for(const [x,z,angle,style] of [[-6,7,1.224,0],[6,10,-1.328,1],[6,-4,-.908,2]]){
    add(b=>cottage(b,x,z,angle,style),x,z,2.1);
  }
  add(bellTower,-5,-6,1.7);
  add(mine,15,2,2.97);
  add(landing,-13,2,0);
  add(skiff,-19.55,-4.35,3.06,'chunk');
  for(const [i,[x,z,r]] of stalls.entries())add(b=>market(b,x,z,i),x,z,r);
  add(festival,0,15,7.6,'chunk');
  add(insignia,0,8,5.2,'chunk');
  for(const [i,[x,z,r]] of quayHouses.entries()){
    add(b=>pavilion(b,x,1.88,z,Math.atan2(49-x,2-z),r,i),x,z,r)
  }
}

// The two port towns share a circular, fluted building kit. Only the main
// door and upper gallery use fine detail. Color bands read across the inlet.
export {frame,lantern}
export function pavilion(b,x,y,z,a,R,index,port=false){
  const f=frame(b,x,z,a,y), rng=dice(824+index*61)
  const wall=port?'#fff1d5':'#f2d7cb',shade=port?'#667597':'#5e4471'
  const tile=(port?['#2e74b1','#198c9e','#377dc4']:['#6e52a4','#925bb1','#375d9d'])[index%3]
  const lit=port?[.44,1.35,1.46]:[1.38,.62,1.84]
  const h=index===4?6.1:3.1+1.26*(index%3),n=10
  const section=(Y,w,H,W,col)=>f.spire(0,Y,0,w*R,H,col,W*R,n)
  section(-1,.894,1.22,.894,shade)
  section(.22,.91,.214,.81,stone)
  section(.434,.8,h-.434,.78,wall)
  for(let i=0;i<n;i++) {
    const face=f.rotate(i*tau/n+PI/n)
    const d=R*.77
    face.spire(0,.41,d,.093,h-.39,port?'#cc9878':shade,.059,5)
    const g=f.rotate(i*tau/n)
    if(i>0)arch(g,0,.87,d+.011,.202,1.215,i%2===1?lit:tile,brass,.049)
    if(h>3.5) {
      arch(g,0,h-1.596,d+.014,.224,1.16,lit,shade,.053)
      g.facing(0,h-1.661,d,.613,.107,.176,gold)
    }
    g.tri([-.303,h-.25,d+.006],[0,h-.532,d+.01],[.303,h-.25,d+.006],tile,[0,0,1])
  }
  arch(f,0,.053,.777*R,.47,2.17,shade,brass,.073)
  arch(f,0,.063,.788*R,.375,2.04,tile,ink,.042)
  f.ring(0,1.429,.789*R+.01,.192,.194,star,4)
  f.ring(0,1.429,.789*R+.018,.185,.04,gold,4)
  f.box(0,.032,.834*R,1.18,.121,.459,stone)
  section(h-.245,.827,.258,.916,shade)
  section(h,.92,.097,.92,gold)
  section(h+.097,.892,.16,.892,tile)
  for(let j=0;j<5;j++){
    const a=j*PI/10,d=(j+1)*PI/10
    const cap=R*(port?.843:1.25)
    section(h+.257+cap*sin(a),.899*cos(a),cap*(sin(d)-sin(a)),j===4?0:.899*cos(d),j===1?copper:tile)
  }
  const apex=h+.257+R*(port?.843:1.25)
  f.spire(0,apex-.14,0,.195,1.17,gold,.012)
  f.jewel(0,apex+.326,0,.179,.643,lit)
  const ledge=h>3.5?h-1.779:h-.14
  section(ledge,.839,.107,.894,brass)
  for(let j=0;j<5;j++){
    const g=f.rotate(j*1.203),D=R*.832
    for(let i=-1;i<2;i++)cascade(g,.167*i,ledge+.1,D,.27+rng()*.613,rng,!port||j%2===0)
  }
}

function insignia(b){
  const f=frame(b,0,0)
  // The pennants form an arch over the first fork. At ground level the
  // open middle frames the guardian under a suspended four-point sundial.
  for(const k of [-1,1]){
    const p=t=>[k*(4.67-4.67*t),4.98-1.16*sin(PI*t)-.24*t,8.11-.71*t]
    for(let j=0;j<12;j++){
      const A=p(j/12),B=p((j+1)/12),[u,h,z]=p((j+.5)/12)
      f.rod(A,B,.019,brass)
      if(j%3!==1){
        f.tri(A,[u,h-.336,z+.092],B,j%3===0?'#2ac8d2':'#904fc1',[0,.1,.995])
        f.tri([u-.126,h-.018,z+.036],[u,h-.23,z+.083],[u+.126,h-.018,z+.036],j%3?gold:blue,[0,.1,.995])
      }else f.jewel(u,h-.153,z,.092,.368,lamp)
    }
  }
  f.ring(0,4.678,7.4,.422,.054,gold,16)
  f.ring(0,4.678,7.4,.306,.026,blue,8)
  for(const k of [-1,1]){
    f.tri([0,4.678+k*.638,7.404],[.137,4.678,7.404],[-.137,4.678,7.404],star,[0,.1,.995])
    f.tri([k*.614,4.678,7.408],[0,4.811,7.408],[0,4.548,7.408],star,[0,.1,.995])
  }
  f.jewel(0,4.678,7.421,.107,.424,blue,5)
}
