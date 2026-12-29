// Adapted from Pulse opspilot/games/lumina/vale/village.js for the Three.js scene compiler.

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
      if(n>=7&&r&&top&&h>0){
        const side=i=>normal(unit([sin(tau*i/n)*h,r-top,cos(tau*i/n)*h]))
        const a=side(j),c=side(j+1)
        b.smooth(p(A),p(B),p(C),col,a,c,c)
        b.smooth(p(A),p(C),p(D),col,a,c,a)
      }
      else if(!r)tri(A,C,D,col);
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
  // Store contiguous runs of triangles so crowns can flex as a unit after
  // batching. The stems and masonry in the same draw remain rigid.
  function foliage(draw){
    const start=b.data.length/27
    draw()
    ;(b.foliage??=[]).push([start,b.data.length/27])
  }
  return {tri,quad,box,facing,spire,jewel,rod,chain,edging,plane,ring,foliage,
    halo:(x,y,z,size,tint=[1,.39,.065])=>(b.halos??=[]).push([p([x,y,z]),size,tint]),
    rotate:(ang)=>frame(b,x,z,a+ang,y0),
    at:(u,w,ang=0)=>{const [X,,Z]=p([u,0,w]);return frame(b,X,Z,a+ang,y0)}};
}

function lantern(f,x,y,z,scale=1) {
  f.halo(x,y,z,scale)
  const R=.136*scale;
  f.spire(x,y-.22*scale,z,R*.45,.07*scale,bronze,R,5);
  f.spire(x,y-.15*scale,z,R,.073*scale,[1.41,.64,.18],R*1.15,6)
  f.spire(x,y-.077*scale,z,R*1.15,.144*scale,[1.8,1.38,.66],R,6)
  f.spire(x,y+.067*scale,z,R,.063*scale,[1.44,.77,.25],R*.78,6)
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
  f.halo(u,y+h*.56,w+.055,1.45*r+.47,tint[0]>tint[2]?[.77,.34,.08]:[.19,.58,.78])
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

function skiff(b){
  const f=frame(b,-15.55,25.35,-.61,-.56);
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


export {frame,lantern,market,skiff,windowLight,pot}
