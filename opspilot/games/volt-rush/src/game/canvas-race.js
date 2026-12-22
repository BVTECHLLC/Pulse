// Lightweight chase camera for devices without WebGL2. The racing line, drivers,
// pickups and hazards use the exact same world coordinates as the 3D game.
import {RACERS,KART_COLORS,ITEM_GATES} from '../shared/sim.js';

const TAU=2*Math.PI,ink='#101932',white='#f7fdff',sides=[-1,1];
const paint=n=>'#'+n.toString(16).padStart(6,'0');
const pictures=new Map(),circuits=new WeakMap();
function picture(i){
  const id=(RACERS[i]||RACERS[0]).id;
  if(!pictures.has(id)){
    const img=new Image();
    img.src=import.meta.env.BASE_URL+'art/portraits/'+id+'.webp';
    pictures.set(id,img);
  }
  return pictures.get(id);
}
function oval(c,color,x,y,w,h=w){
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=color;c.fill();
}
function box(c,color,x,y,w,h){
  c.fillStyle=color;c.fillRect(x,y,w,h);
}
function shape(c,color,...points){
  c.beginPath();c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();c.fillStyle=color;c.fill();
}
function gradient(c,y,h,...colors){
  const fill=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((s,i)=>fill.addColorStop(i/(colors.length-1),s));
  return fill;
}
function label(c,text,color,x,y,size,width){
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.font='900 '+size+'px Outfit, sans-serif';c.fillText(text,x,y,width);
}

// Cartoon body in local coordinates, with a portrait in a chromed cockpit.
function racer(c,k,yaw,time,display=false){
  const kit=k.kit||{},body=kit.body||0,trim=KART_COLORS[kit.trim]||white;
  const color=KART_COLORS[k.color]||'#57efff',side=Math.sin(yaw),front=Math.cos(yaw)<0;
  const tires=[ink,'#ffb95d','#9be9ff','#76ffce'][kit.wheels||0];
  const exhaust=['#ffd36b','#49ffd7','#ff53ce','#98ddff'][kit.trail||0];
  oval(c,'#0817347a',0,-2,60,11);
  c.save();
  c.transform(1-.12*Math.abs(side),0,-side*.28,1,0,0);
  if(k.shieldTimer>0){
    oval(c,'#78ffff55',0,-40,69);c.strokeStyle='#68ffff';c.lineWidth=2;c.stroke();
  }
  for(const s of sides){
    if(k.boostTimer>0||k.overdriveTimer>0||k.drifting||display){
      const z=(k.drifting?22:40)+Math.sin(time*32+s)*6;
      shape(c,exhaust+'9e',s*20,-15,s*34,-15,s*(36+side*8),z);
      shape(c,white,s*21,-14,s*30,-14,s*31,z*.65);
    }
    const x=s*41;
    box(c,ink,x-13,-33,26,31);oval(c,ink,x,-33,13,6);oval(c,ink,x,-2,13,5);
    box(c,'#344363',x-9,-32,18,27);box(c,tires,x-3,-32,6,27);
    for(let y=-32;y<-5;y+=9)box(c,ink,x-10,y,20,2);
    if(body===3){
      box(c,trim,x-2,-64,4,43);
      shape(c,color,x,-65,x+24*s,-61,x,-49);
    }
    const tx=s*32;
    box(c,ink,tx-7,-51,14,21);oval(c,trim,tx,-51,7,5);
    if(kit.turret===1)for(const j of sides)oval(c,ink,tx+j*3,-51,2.4);
    else if(kit.turret===3)label(c,'★',ink,tx,-51,13,14);
    else oval(c,kit.turret===2?'#f2ffff':ink,tx,-51,4,3);
  }
  oval(c,ink,0,-61,30);oval(c,trim,0,-61,28);
  const img=picture(k.avatar);
  if(img.complete&&img.naturalWidth){
    c.save();c.beginPath();c.arc(0,-61,25,0,TAU);c.clip();c.drawImage(img,-25,-86,50,50);c.restore();
  }else label(c,(RACERS[k.avatar]||RACERS[0]).name[0],ink,0,-61,24,38);
  const span=body===1?52:body===2?31:38;
  shape(c,ink,-span,-35,-24,-43,24,-43,span,-35,32,-6,-32,-6);
  shape(c,gradient(c,-40,27,white,color,color,'#142751'),-span+2,-34,-20,-41,20,-41,span-2,-34,30,-11,-30,-11);
  for(const s of sides){
    if(body===2)shape(c,trim,s*23,-23,s*46,-48,s*41,-20);
    box(c,ink,s*23-10,-29,20,10);box(c,front?white:'#ff316b',s*23-8,-28,16,6);
    box(c,white,s*23-8,-28,16,2);
    if(body===1)oval(c,'#ffe58c',s*40,-29,5);
  }
  shape(c,ink,-13,-37,13,-37,9,-15,-9,-15);
  shape(c,trim,-1,-35,7,-35,1,-28,6,-28,-6,-17,-2,-26,-7,-26);
  box(c,ink,-34,-13,68,8);box(c,trim,-30,-12,60,3);
  c.restore();
}

export function drawGarage(canvas,state,turn=0,time=0){
  const c=canvas.getContext('2d'),a=document.querySelector('.showcase')?.getBoundingClientRect();
  if(!c||!a?.width||!a.height)return;
  const w=a.width,h=a.height,r=Math.min(w*.33,h*.36),x=w*.5,y=h*.58;
  c.save();c.setTransform(canvas.width/innerWidth,0,0,canvas.height/innerHeight,0,0);
  box(c,ink,0,0,innerWidth,innerHeight);c.translate(a.x,a.y);
  const glow=c.createRadialGradient(x,y,0,x,y,Math.max(w,h)*.62);
  glow.addColorStop(0,'#4585b8');glow.addColorStop(.53,'#243866');glow.addColorStop(1,'#101833');
  box(c,glow,0,0,w,h);
  const accent=KART_COLORS[state.kit?.trim]||white;
  for(let i=-8;i<=8;i++){
    const q=x+i*r*.47;
    shape(c,'#94fff425',x+i*r*.2,y-r*.22,x+i*r*.2+1,y-r*.22,q+2,h,q,h);
  }
  for(const [k,color] of [[1,ink],[.98,accent],[.95,'#203550'],[.8,'#142344']])
    oval(c,color,x,y+r*.05,k*r,k*r*.23);
  c.translate(x,y);c.scale(r/74,r/74);
  racer(c,state,Math.PI+turn,time,true);
  c.restore();
}

// Precompute track strips once. All boundaries share vertices, including the seam.
function mesh(track){
  if(circuits.has(track))return circuits.get(track);
  const n=Math.ceil(track.length/12)*4,rows=[];
  for(let i=0;i<n;i++){
    const p=track.sample(track.length*i/n);
    const cross=u=>({x:p.x+p.nx*u,z:p.z+p.nz*u});
    const r=track.width/2;
    rows.push({p,lines:[-r-.95,-r,-r+.27,-.11,.11,r-.27,r,r+.95].map(cross),
      posts:[cross(-r-1.4),cross(r+1.4)],tree:cross((i%16===0?1:-1)*(r+5+(i*7%9)))});
  }
  circuits.set(track,rows);
  return rows;
}
function sky(c,t,w,h,angle){
  const night=['lumina','neon','speedway','moon'].includes(t.id);
  box(c,gradient(c,0,h,paint(t.sky),paint(t.fog),night?'#ffb2ce':'#fff4cf'),0,0,w,h+1);
  const sun=w*.6+Math.sin(angle)*w*.28;
  for(const [r,shade] of [[.28,'#fffde125'],[.22,'#fffde142'],[.16,'#fff9dc']])oval(c,shade,sun,h*.57,r*h);
  const unit=h*.4;
  const offset=angle*unit*20/TAU;
  const city=t.environment==='neon';
  for(let i=Math.floor(-offset/unit)-1;i*unit+offset<w+unit;i++){
    const x=i*unit+offset,y=h*(.63+.18*Math.cos(i*TAU*7/20));
    if(city){
      box(c,'#192147',x,y,unit,h-y);
      for(let a=0;a<3;a++)box(c,'#ff8cef',x+unit*.15,y+unit*(a*.18+.1),unit*.55,2);
    }else{
      shape(c,night?'#363859':'#5894ad',x-unit,h,x,y,x+unit,h);
      if(t.id==='glacier'||t.environment==='forest')shape(c,white,x-unit*.35,y+(h-y)*.35,x,y,x+unit*.35,y+(h-y)*.35,x,y+(h-y)*.25);
    }
    if(night)oval(c,white,x+9,h*(.27+.18*Math.sin(i*TAU*9/20)),1.2);
  }
}
function scenery(c,t,accent){
  if(t.environment==='neon'||t.environment==='moon'||t.id==='lumina'){
    box(c,ink,-.24,-7,.48,7);box(c,accent,-.1,-6,.2,4);
    oval(c,accent+'55',0,-6.5,1.6);oval(c,accent,0,-6.5,.84);oval(c,white,0,-6.5,.47);
  }else if(t.id==='dunes'||t.id==='volcano'||t.id==='glacier'){
    shape(c,t.id==='glacier'?'#ecffff':'#974536',-3,0,-2,-4,-.5,-6,1,-4,3,0);
    shape(c,t.id==='glacier'?'#77beed':'#713937',0,0,-.5,-6,1,-4,3,0);
  }else{
    box(c,'#673e44',-.32,-6,.64,6);
    oval(c,'#184557',0,-6,2.4,3.6);oval(c,t.id==='candy'?'#fa76aa':t.id==='grove'?'#ffc35f':'#30bb83',-.27,-6.5,2.27,3.3);
    oval(c,'#ffffff55',-1,-8,.73,1.1);
  }
}

export function drawRace(canvas,state,me,time=0){
  const c=canvas.getContext('2d'),t=state.track;
  if(!c||!me||!t)return;
  const w=canvas.width,h=canvas.height,portrait=h>w;
  const wide=state.cameraMode===1,bumper=state.cameraMode===2;
  const back=bumper?1.2:wide?18:12,focus=Math.min(.84*h,.79*w)*(me.boostTimer>0?.94:1);
  const horizon=h*(portrait?.37:.31),lift=bumper?1.9*focus:back*(h*(portrait?.69:.79)-horizon);
  const sin=Math.sin(me.heading),cos=Math.cos(me.heading);
  const accent=paint(t.accent),road=paint(t.surface),near=bumper?1.5:back*.33;
  function view(p){
    const x=p.x-me.x,z=p.z-me.z;
    return {u:z*sin-x*cos,d:x*sin+z*cos+back};
  }
  const sx=p=>w*.5+p.u*focus/p.d, sy=p=>horizon+lift/p.d;
  c.save();c.setTransform(1,0,0,1,0,0);
  sky(c,t,w,horizon,me.heading);
  box(c,paint(t.ground),0,horizon,w,h-horizon);
  const rows=mesh(t),pavement=[],sprites=[];
  function sprite(point,kind,data){
    const p=view(point);
    if(p.d<near||p.d>155||Math.abs(p.u)>p.d*w/(focus*2)+6)return;
    sprites.push({...p,kind,data});
  }
  for(let i=0;i<rows.length;i++){
    const a=rows[i],b=rows[(i+1)%rows.length],center=view(a.p);
    if(center.d<-18||center.d>165||Math.abs(center.u)>w*Math.max(0,center.d)/(2*focus)+25)continue;
    pavement.push({a,b,i,d:center.d});
    if(i%4===0)for(const post of a.posts)sprite(post,'post');
    if(i%8===0)sprite(a.tree,'tree');
  }
  // Clip each quadrilateral in camera space before perspective division.
  function strip(color,a,b,m,n){
    const points=[a[m],a[n],b[n],b[m]];
    c.beginPath();
    let prev=points[3];
    for(const p of points){
      if((prev.d<near)!==(p.d<near)){
        const f=(near-prev.d)/(p.d-prev.d);
        c.lineTo(w*.5+(prev.u+(p.u-prev.u)*f)*focus/near,horizon+lift/near);
      }
      if(p.d>=near)c.lineTo(sx(p),sy(p));
      prev=p;
    }
    c.closePath();c.fillStyle=color;c.fill();
  }
  pavement.sort((a,b)=>b.d-a.d);
  for(const seg of pavement){
    const a=seg.a.lines.map(view),b=seg.b.lines.map(view),i=seg.i;
    strip(road,a,b,0,7);c.strokeStyle=road;c.lineWidth=1.2;c.stroke();
    if(i%4<2)strip('#ffffff0a',a,b,1,6);
    const kerb=i%2?accent:ink;
    strip(kerb,a,b,0,1);strip(kerb,a,b,6,7);
    strip(white,a,b,1,2);strip(white,a,b,5,6);
    if(i%3===0)strip('#ffffff96',a,b,3,4);
    if(i===0){
      const grid=[];
      for(let r=0;r<3;r++){
        const line=[];
        for(let j=0;j<=16;j++){
          const u=(j/16-.5)*t.width,p=t.sample(r*.92);
          line.push(view({x:p.x+u*p.nx,z:p.z+u*p.nz}));
        }
        grid.push(line);
      }
      for(let r=0;r<2;r++)for(let j=0;j<16;j++)strip((j+r)%2?white:ink,grid[r],grid[r+1],j,j+1);
    }
  }
  const timers=state.mode==='online'?state.gates:state.gateTimers;
  ITEM_GATES.forEach((s,i)=>{
    if(timers?.[i]>0)return;
    const p=t.sample(s*t.length);
    for(let j=-2;j<=2;j++){
      const u=t.width*.18*j;
      sprite({x:p.x+p.nx*u,z:p.z+p.nz*u},'item',j);
    }
  });
  for(const o of state.obstacles||[])sprite(o,o.type,o);
  for(const k of state.players){
    const p=k.id===me.id?me:state.mode==='online'?state.targets.get(k.id)?.current||k:k;
    if(p.id!==me.id||!bumper)sprite(p,'kart',p);
  }
  sprites.sort((a,b)=>b.d-a.d);
  for(const p of sprites){
    const scale=focus/p.d,x=sx(p),y=sy(p),v=p.data;
    if(y>h+11*scale)continue;
    c.save();c.translate(x,y);c.scale(scale,scale);
    if(p.kind==='post'){
      box(c,ink,-.15,-1.4,.3,1.4);box(c,accent,-.2,-1.4,.4,.68);
    }else if(p.kind==='tree')scenery(c,t,accent);
    else if(p.kind==='kart'){
      c.scale(.036,.036);
      racer(c,v,v.id===me.id?(v.steer||0)*.38:me.heading-v.heading,time);
      if(v.id!==me.id&&p.d<48&&scale>6){
        const sz=Math.min(33,Math.max(13,320/scale));
        box(c,'#091629ca',-sz*3.2,-101-sz*1.1,sz*6.4,sz*1.28);
        label(c,v.name,white,0,-101-sz*.45,sz,sz*6);
      }
    }else if(p.kind==='item'){
      oval(c,'#12467788',0,0,1.25,.32);
      c.translate(0,-1.74+Math.sin(time*3+v)*.22);
      c.rotate(.11*Math.cos(time*3+v));
      shape(c,'#59fff2',0,-1.6,1.5,0,0,1.6,-1.5,0);
      shape(c,'#573acc',0,-1.3,1.23,0,0,1.3,-1.23,0);
      c.scale(.05,.05);label(c,'?',white,0,0,32,26);
    }else if(p.kind==='oil'){
      oval(c,'#b475ff',0,0,v.radius||3.1,.91);oval(c,'#100d25',0,0,(v.radius||3.1)*.9,.75);
      oval(c,'#b2c4e5',-.9,-.31,.62,.1);
    }else if(p.kind==='rocket'){
      oval(c,'#ff572a77',0,-1.35,1.4);oval(c,'#ed3825',0,-1.35,.86);oval(c,'#fff078',0,-1.35,.56);
    }
    c.restore();
  }
  const roadPoint=t.sample(me.s??t.nearest(me.x,me.z).s);
  if(roadPoint.tx*sin+roadPoint.tz*cos<-.15&&me.spinTimer<=0){
    const unit=Math.min(w*.05,h*.055);
    box(c,'#641731ed',w*.5-4*unit,horizon-1.4*unit,8*unit,1.35*unit);
    label(c,'TURN AROUND',white,w*.5,horizon-.73*unit,unit*.84,7*unit);
  }
  c.restore();
}
