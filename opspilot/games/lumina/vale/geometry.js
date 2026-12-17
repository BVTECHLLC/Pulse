/* SIGNAL 199X / v3 — original WebGL2 engine. No third-party JS, no remote assets.
   Server is the sole authority on gameplay. Everything in this module is presentation. */
const C=(hex)=>{if(Array.isArray(hex))return hex;const n=parseInt(hex.replace('#',''),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
const V=(a,b,c)=>[a,b,c];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const normalize=(p)=>{const l=Math.hypot(...p)||1;return p.map(v=>v/l)};
const hash=(x,y,n=0)=>{let z=(x*374761393+y*668265263+n*1274126177)|0;z=Math.imul(z^(z>>>13),1274126177);return ((z^(z>>>16))>>>0)/4294967295};
function builder(){const data=[];return {data,
 tri(a,b,c,color,normal){const n=normal||normalize(cross(sub(b,a),sub(c,a)));const col=C(color);for(const v of [a,b,c])data.push(v[0],v[1],v[2],n[0],n[1],n[2],col[0],col[1],col[2]);},
 paint(a,b,c,ca,cb,cc,n){
   for(const [v,color] of [[a,ca],[b,cb],[c,cc]]){
     const rgb=C(color)
     data.push(v[0],v[1],v[2],n[0],n[1],n[2],rgb[0],rgb[1],rgb[2])
   }
 },
 smooth(a,b,c,col,na,nb,nc){
   const [r,g,v]=C(col)
   data.push(a[0],a[1],a[2],na[0],na[1],na[2],r,g,v,
     b[0],b[1],b[2],nb[0],nb[1],nb[2],r,g,v,
     c[0],c[1],c[2],nc[0],nc[1],nc[2],r,g,v)
 },
 quad(a,b,c,d,col,n){this.tri(a,b,c,col,n);this.tri(a,c,d,col,n);},
 box(x,y,z,w,h,d,col){const l=x-w/2,r=x+w/2,b=y,t=y+h,near=z-d/2,far=z+d/2;this.quad(V(l,t,near),V(r,t,near),V(r,t,far),V(l,t,far),col,[0,1,0]);this.quad(V(l,b,far),V(r,b,far),V(r,b,near),V(l,b,near),col,[0,-1,0]);this.quad(V(l,b,near),V(r,b,near),V(r,t,near),V(l,t,near),col,[0,0,-1]);this.quad(V(r,b,far),V(l,b,far),V(l,t,far),V(r,t,far),col,[0,0,1]);this.quad(V(r,b,near),V(r,b,far),V(r,t,far),V(r,t,near),col,[1,0,0]);this.quad(V(l,b,far),V(l,b,near),V(l,t,near),V(l,t,far),col,[-1,0,0]);},
 disc(x,y,z,r,col,segments=10){for(let i=0;i<segments;i++){const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;this.tri(V(x,y,z),V(x+Math.cos(a)*r,y,z+Math.sin(a)*r),V(x+Math.cos(b)*r,y,z+Math.sin(b)*r),col,[0,1,0]);}},
 cone(x,y,z,r,h,col,steps=7,topR=0){for(let i=0;i<steps;i++){const a=i*Math.PI*2/steps,b=(i+1)*Math.PI*2/steps,ra=V(x+Math.cos(a)*r,y,z+Math.sin(a)*r),rb=V(x+Math.cos(b)*r,y,z+Math.sin(b)*r),ta=V(x+Math.cos(a)*topR,y+h,z+Math.sin(a)*topR),tb=V(x+Math.cos(b)*topR,y+h,z+Math.sin(b)*topR);const n=normalize(cross(sub(ta,ra),sub(rb,ra)));this.quad(ra,rb,tb,ta,col,n);}},
 sphere(x,y,z,r,col,sy=5,sx=9){
   // Shade the rim continuously. Do not emit zero-area faces at either pole.
   let row
   const color=C(col)
   for(let j=0;j<=sy;j++){
     const lat=Math.PI*(j/sy-.5),w=Math.cos(lat),h=Math.sin(lat),ring=[]
     for(let i=0;i<sx;i++){
       const u=i*2*Math.PI/sx,n=[w*Math.cos(u),h,w*Math.sin(u)]
       ring.push({n,p:[x+r*n[0],y+r*n[1],z+r*n[2]]})
     }
     if(row)for(let i=0;i<sx;i++){
       const k=(i+1)%sx,a=row[i],b=row[k],c=ring[k],d=ring[i]
       if(j>1)this.smooth(a.p,b.p,c.p,color,a.n,b.n,c.n)
       if(j<sy)this.smooth(a.p,c.p,d.p,color,a.n,c.n,d.n)
     }
     row=ring
   }
 },
 roof(x,y,z,w,h,d,col){ // four-sided tall hip roof
 const l=x-w/2,r=x+w/2,n=z-d/2,f=z+d/2,a=V(l,y,n),b=V(r,y,n),c=V(r,y,f),dd=V(l,y,f),e=V(x-w*.3,y+h,z),g=V(x+w*.3,y+h,z);this.quad(a,b,g,e,col);this.tri(b,c,g,col);this.quad(c,dd,e,g,col);this.tri(dd,a,e,col);
 }};}
function matPerspective(fov,asp,near,far){const f=1/Math.tan(fov/2),k=1/(near-far);return new Float32Array([f/asp,0,0,0,0,f,0,0,0,0,(far+near)*k,-1,0,0,2*far*near*k,0]);}
function matLook(eye,focus){const z=normalize(sub(eye,focus)),x=normalize(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-x[0]*eye[0]-x[1]*eye[1]-x[2]*eye[2],-y[0]*eye[0]-y[1]*eye[1]-y[2]*eye[2],-z[0]*eye[0]-z[1]*eye[1]-z[2]*eye[2],1]);}
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let i=0;i<4;i++)o[c*4+r]+=a[i*4+r]*b[c*4+i];return o;}
function translate(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);}

export {builder, matPerspective, matLook, mul, translate, C, normalize, cross, sub, hash}
export function model(x,y,z,angle=0,s=1){
 const c=Math.cos(angle)*s,h=Math.sin(angle)*s;
 return new Float32Array([c,0,-h,0,0,s,0,0,h,0,c,0,x,y,z,1]);
}
export function random(seed){
 let k=seed;
 return ()=>{k=(Math.imul(k,1664525)+1013904223)>>>0;return k/4294967296}
}
export function ring(b,x,y,z,r,thick,col,n=64){
 for(let i=0;i<n;i++){
   let uv=(k,t)=>[x+t*Math.cos(k*6.2831853/n),y,z+t*Math.sin(k*6.2831853/n)]
   b.quad(uv(i,r),uv(i+1,r),uv(i+1,r+thick),uv(i,r+thick),col,[0,1,0]);
 }
}
