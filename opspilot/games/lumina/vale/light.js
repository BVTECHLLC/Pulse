// WebGL2 materials. Colors are authored in display space. Bright accents exceed 1.
export const vert=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
uniform mat4 vp,model,light;
uniform int mat;
uniform float time;
out vec3 world,n,col,sc,local;
void main(){
 vec4 p=model*vec4(pos,1.);
 if(mat==9)p.y+=.018*sin(time*1.71+p.x*1.9)*pos.y;
 if(mat==10){
    p.y+=.34*sin(p.x*27.+time*1.35+pos.z*4.);
    p.x+=.17*sin(time*1.21+pos.y*7.);
 }
 if(mat==1) p.x+=.047*sin(p.x*.82+p.z*2.+time*2.2)*smoothstep(.015,.19,p.y);
 if(mat==6){
   p.x+=.81*sin(time*.32+p.z*.4+p.y);
   p.y+=.38*cos(time*.78+p.z);
 }
 if(mat==4){
   p.x+=sin(time*.51+p.y*1.37)*.59;
   p.y+=.4*sin(time+p.z*1.4);
 }
 local=pos;world=p.xyz;
 n=normalize(mat3(model)*normal);
 col=tint;
 sc=(light*p).xyz*.5+.5;
 gl_Position=vp*p;
}`
export const fragment=`#version 300 es
precision highp float; precision highp int;
precision highp sampler2DShadow;
in vec3 world,n,col,sc,local;
uniform vec3 tintFx,sourceA,sourceB,hueA,hueB,ambientTint;
uniform float stage;
uniform float time,lit,cave,detail;
uniform int mat;
uniform vec3 eye,sun,focus;
uniform sampler2DShadow shade,movingShade;
out vec4 color;
float shadow(float bias){
 if(any(lessThan(sc,vec3(.002)))||any(greaterThan(sc,vec3(.998))))return 1.;
 if(detail<.7)return texture(shade,sc-vec3(0.,0.,bias));
 return .25*(textureOffset(shade,sc-vec3(0,0,bias),ivec2(-1,-1))
   +textureOffset(shade,sc-vec3(0,0,bias),ivec2(1,-1))
   +textureOffset(shade,sc-vec3(0,0,bias),ivec2(1,1))
   +textureOffset(shade,sc-vec3(0,0,bias),ivec2(-1,1)));
}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
// Soft highlight roll-off keeps the pale rooftops, skin and stone readable.
vec3 shoulder(vec3 c){
 vec3 excess=max(c-.71,vec3(0.));
 return min(c,vec3(.71))+excess/(1.+excess*2.65);
}
void main(){
 vec3 view=world-eye;
 float dist=length(view);vec3 v=view/dist;
 if(mat==16){
   // Broad penumbra with a darker core at the foot of each actor.
   float r=dot(local.xz,local.xz);
   color=vec4(.032,.024,.109,.4*pow(max(1.-r,0.),2.)+.18*max(0.,1.-6.*r));return;
 }
 if(mat==15){
   float strength=max(tintFx.r,max(tintFx.g,tintFx.b));
   color=vec4((.11+1.03*tintFx/max(.001,strength))*col.rgb,min(.91,.82*strength)*col.g);return;
 }
 // Fade the occluding part of the canopy, stone wall or crystal along the camera ray.
 if((mat==0||mat==8||mat==9) && focus.y> -50.){
   vec3 axis=focus-eye;
   float along=dot(view,axis)/max(dot(axis,axis),.01);
   if(along<(mat==9?.83:.982) && (world.y>focus.y-1.24||dist<1.7)){
     float r=length(view-axis*max(along,0.));
     float fade=mat==8?smoothstep(.51,.89,r):smoothstep(1.08,1.52,r);
     if(noise(gl_FragCoord.xy)>=fade)discard;
   }
 }
 if(mat>=9){
   float pulse=.87+.13*sin(time*2.+world.x*1.71+world.z*.71);
   if(mat==11){float r=max(0.,1.-dot(local.xy,local.xy));color=vec4(tintFx,r*r*r*.21*pulse);return;}
   if(mat==10){color=vec4((tintFx+.19)*1.16,1.);return;}
   if(mat==14){color=vec4(tintFx,.56*(1.-local.y/12.));return;}
   float edge=pow(max(0.,1.-abs(dot(v,n))),2.5);
   float slice=.5+.5*cos(world.y*14.-time*2.+sin(world.x*5.));
   if(mat>=12){
      float a=mat==12?.27:.035;
      color=vec4(tintFx*(1.1+.5*slice)+edge*.34,a+edge*.42+.07*slice);return;
   }
   float g=.43+.68*abs(dot(n,normalize(vec3(.62,.31,-.73))));
   vec3 crystal=tintFx*vec3(.55,.79,1.)*g*(.52+col.g)*pulse;
   crystal+=vec3(.32,.4,.58)*edge+.32*smoothstep(.8,.99,col.r);
   color=vec4(mix(crystal,tintFx*1.24+.24,step(.94,col.g)),1.);return;
 }
 vec3 da=world-sourceA,db=world-sourceB;
 vec3 lightPool=(hueA*max(0.,1.-dot(da,da)*.075)+hueB*max(0.,1.-dot(db,db)*.075))*(.165+.022*sin(time*1.61));
 if(stage>.5 && mat!=5){
   vec3 c=col*vec3(.42,.59,.91)*(.72+max(0.,n.y)*.8)+lightPool;
   if(any(greaterThan(col,vec3(1.))))c=col;
   c=mix(c,vec3(.20,.24,.53),smoothstep(5.,34.,dist)*.87);
   color=vec4(c,1.);return;
 }
 // The smallest budget skips procedural surface noise and extra shadow taps.
 if(detail<.1 && cave<.5){
   float lam=clamp(dot(n,vec3(.406,.631,-.66)),0.,1.);
   float sunlit=shadow(.0015);
   vec3 c=col*(vec3(.42,.48,.60)+.11*n.y+vec3(.80,.58,.38)*lam*sunlit);
   if(mat==5||mat==8)c=col*(vec3(.79,.79,.90)+.47*lam)+vec3(.16,.10,.058)*pow(max(0.,1.-abs(dot(n,v))),3.);
   if(mat==7||any(greaterThan(col,vec3(1.))))c=col;
   float lightShaft=pow(max(0.,dot(v,sun)),6.);
   c=mix(c,mix(vec3(.48,.63,.78),vec3(.88,.70,.58),lightShaft),smoothstep(9.,68.,dist)*.88);
   color=vec4(shoulder(c+lightPool),1.);return;
 }
 float dayGlow=pow(max(dot(v,sun),0.),6.);
 float lam=max(0.,dot(n,normalize(vec3(.42,.65,-.68))));
 float sky=.5+.5*n.y;
 float shadeAmt=shadow(.00052+(1.-lam)*.001);
 if(detail>.1 && mat!=5 && mat!=8 && all(lessThan(abs(sc-.5),vec3(.498))) && world.y<15.){
   shadeAmt*=.16+.84*texture(movingShade,sc-vec3(0,0,.00004));
 }
 // Broad, warm bands in full light. Cool bounced sky in the shadows.
 vec3 fill=mix(vec3(.37,.29,.49),vec3(.45,.59,.76),sky);
 float cloud=sin(world.x*.31+.041*time)*sin(world.z*.21+world.x*.09+time*.09);
 lam=(.28*smoothstep(.01,.24,lam)+.72*lam)*(.91+.13*cloud);
 vec3 ice=vec3(.5,.84,1.);
 vec3 gold=vec3(1.,.52,.15);
 vec3 light=fill+vec3(.835,.586,.365)*lam*shadeAmt;
 float edge=pow(max(0.,1.-abs(dot(v,n))),4.);
 vec3 c=col*light+vec3(.014,.014,.038)+.06*edge*dayGlow*shadeAmt;
 if(mat==0||mat==1){
   c+=vec3(.014,.016,.013)*sin(1.41*world.x-.19*world.z)*cos(world.z*.87);
   c+=vec3(.023,.017,.009)*sin(world.x*5.28+world.z)*cos(world.z*7.37);
 }
 if(mat==5||mat==8){
   float soft=smoothstep(.58,.85,lam);
   c=col*(vec3(.714,.71,.82)+vec3(.40,.319,.202)*smoothstep(.0,.45,lam)+.16*soft);
   // A cool overhead bounce, gold edge and violet undersides define the silhouette.
   c*=mix(vec3(.79,.77,.87),vec3(1.09,1.08,1.11),sky);
   c+=vec3(.23,.159,.078)*edge+vec3(.019,.012,.038);
   if(stage>.5)c+=.057*col+.075*max(0.,n.y)+vec3(.04,.014,.079)*edge;
 }
 if(mat==1)c+=.058*vec3(.68,.87,.18);
 if(mat==7){color=vec4(col,1.);return;}
 float lamp=length(vec3(-5.,8.,-6.)-world);
 c+=vec3(1.,.38,.1)*.7/(.52+lamp*lamp*.5);
 c+=lit*vec3(.08,.68,.52)/(1.+lamp*lamp*.19);
 if(any(greaterThan(col,vec3(1.)))) c=col;
 if(mat==4)c*=.75+.44*sin(time*2.+world.z);
 float haze=1.-exp(-max(0.,dist-8.)*(.012+.006*exp(-.34*max(0.,world.y))));
 if(cave>.5){
   // The mine is lit from the crystal seams and the traveler's lantern.
   vec3 lantern=world-eye+vec3(0.,2.1,-.5);
   float lampLight=1./(1.+dot(lantern,lantern)*.017);
   float band=.5+.5*sin(world.z*.47+world.x*.32);
   vec3 shine=mix(vec3(.1,.68,.83),vec3(.68,.24,.87),band);
   vec3 mineral=col*(vec3(.16,.20,.36)+mix(shine,ambientTint,.67)*(.53+.39*sky)+gold*lampLight*.76);
   if(mat!=5&&mat!=8&&mat!=4&&!any(greaterThan(col,vec3(1.))))c=mineral;
   else if(mat==5||mat==8)c+=.24*edge*ice;
   c=mix(c+lightPool,vec3(.05,.052,.123)+ambientTint*.082,1.-exp(-max(0.,dist-6.)*.038));
   color=vec4(shoulder(c),1.);return;
 }
 vec3 air=mix(vec3(.42,.60,.778),vec3(.914,.708,.613),dayGlow*.71);
 air=mix(air,vec3(.86,.726,.711),smoothstep(41.,94.,dist)*(.18+dayGlow*.32));
 c=mix(c+lightPool,air,haze);
 c+=vec3(1.,.55,.21)*(.046*dayGlow+.142*pow(max(dot(v,sun),0.),64.))*smoothstep(6.,34.,dist);
 float rays=sin(dot(v,vec3(141.,11.,23.))+time*.10)+.8*sin(dot(v,vec3(80.,-22.,12.))+time*.09);
 c+=vec3(.040,.031,.015)*max(0.,rays)*dayGlow*smoothstep(8.,36.,dist);
 c+=(noise(gl_FragCoord.xy)-.5)*.009;
 color=vec4(shoulder(c),1.);
}`
export const flatVert=`#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=p;gl_Position=vec4(p*2.-1.,.999999,1.);
}`
const skyFunctions=`
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-b*2.);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float fbm(vec2 p){
 mat2 m=mat2(1.73,-1.11,1.11,1.73);
 float f=.54*noise(p);
 p=m*p+27.;f+=.26*noise(p);
 p=m*p+19.;f+=.135*noise(p);
 p=m*p+6.;return f+.065*noise(p);
}
`
export const sky=`#version 300 es
precision highp float; precision highp int;
in vec2 uv;
uniform vec3 look,right,up,sun;
uniform float stage;
uniform float cave;
uniform float time;
out vec4 color;
`+skyFunctions+`
void main(){
 vec3 d=normalize(look+right*(uv.x*2.-1.)+up*(uv.y*2.-1.));
 float v=max(d.y,.0), l=length(d-sun);
 if(stage>.5){
   vec2 p=uv*vec2(1.5,1.);
   float band=fbm(p*2.6+time*.018);
   vec3 c=mix(vec3(.15,.093,.37),vec3(.015,.044,.137),uv.y);
   c+=vec3(.24,.07,.46)*smoothstep(.31,.78,band);
   float a=.34+.095*sin(p.x*5.+time*.15)+.08*band;
   c+=vec3(.037,.68,.92)*exp(-abs(uv.y-a)*6.)*(.27+.83*band);
   float star=hash(floor(p*340.));
   if(star>.997)c+=.91*(.72+.28*sin(2.*time+star*41000.));
   color=vec4(c,1.);return;
 }
 if(cave>.5){color=vec4(.067,.067,.145,1.);return;}
 vec3 c=mix(vec3(.885,.737,.648),vec3(.212,.53,.774),smoothstep(.017,.46,v));
 c=mix(c,vec3(.055,.216,.57),smoothstep(.3,.94,v));
 vec2 p=d.xz/(.085+v)*1.62;
 float clouds=fbm(p+vec2(.009*time,2.4));
 float core=fbm(2.5*p+.012*time)*.17;
 float density=clouds+core;
 vec3 cl=mix(vec3(.96,.903,.834),vec3(.51,.647,.86),smoothstep(.54,.76,density));
 c=mix(c,cl,smoothstep(.525,.566,density)*smoothstep(.04,.14,v)*.94);
 c+=vec3(1.,.62,.27)*(.193*exp(-l*3.8)+.49*exp(-l*14.));
 c+=vec3(1.2,.92,.68)*(1.-smoothstep(.059,.062,l));
 c+=vec3(.71,.44,.21)*(.6*exp(-abs(l-.108)*440.)+.32*exp(-abs(l-.133)*490.));
 float q=hash(floor(uv*550.));
 if(q>.9994)c+=smoothstep(.23,.78,v)*(.55+.38*sin(time+q*6900.));
 color=vec4(c,1.);
}`
export const water=`#version 300 es
precision highp float; precision highp int;
in vec3 world;
uniform vec3 eye,sun;
uniform float time;
uniform vec2 size;
uniform sampler2D reflection;
uniform float reflectMix;
out vec4 color;
`+skyFunctions+`
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec3 dir=normalize(world-eye);
 vec2 p=world.xz;
 float n=noise(p*vec2(1.1,4.)+vec2(.25,-.4)*time);
 float ridge=noise(p*vec2(.8,2.)+vec2(-.1,.62)*time);
 vec2 offset=vec2(n-.5,ridge-.5);
 vec3 sky=texture(reflection,clamp(uv+offset*vec2(.018,.076),.001,.999)).rgb;
 sky=mix(vec3(.43,.74,.895),sky,reflectMix);
 float fres=pow(1.-abs(dir.y),3.);
 vec3 c=mix(vec3(.014,.35,.432),vec3(.055,.79,.726),smoothstep(.2,.8,n)*.46);
 c=mix(c,sky,.28+fres*.59);
 float align=dot(dir.xz/max(.001,length(dir.xz)),normalize(sun.xz));
 float shine=smoothstep(.944,1.,align);
 c+=vec3(1.,.67,.22)*shine*pow(max(0.,n-.19),5.)*3.;
 float spark=smoothstep(.821,.90,n)*smoothstep(.64,.88,ridge);
 c+=vec3(1.,.94,.72)*spark*1.8;
 color=vec4(c,1.);
}`
// Light spill from bright areas and subtle edge darkening.
export const finish=`#version 300 es
precision highp float; precision highp int;
uniform sampler2D picture;
uniform highp sampler2D distanceMap;
uniform float ambient;
in vec2 uv;
out vec4 color;
// Approximate contact occlusion. Paired taps cancel smooth depth gradients,
// and samples separated by a large view-space distance cannot cast a shadow.
float rangeAt(vec2 st){
 return .09/(1.-texture(distanceMap,st).r*(1.-.09/195.));
}
float obscured(float z,vec2 offset){
 float nearZ=rangeAt(uv+offset),farZ=rangeAt(uv-offset);
 float rise=z-min(nearZ,farZ);
 float cavity=z+z-nearZ-farZ;
 return smoothstep(.004,.062,cavity)*(1.-smoothstep(.12,.74,rise));
}
void main(){
 vec3 c=texture(picture,uv).rgb;
 vec2 texel=1./vec2(textureSize(picture,0));
 vec3 a=texture(picture,uv+vec2(texel.x,0.)).rgb;
 vec3 b=texture(picture,uv-vec2(texel.x,0.)).rgb;
 vec3 d=texture(picture,uv+vec2(0.,texel.y)).rgb;
 vec3 e=texture(picture,uv-vec2(0.,texel.y)).rgb;
 float change=clamp(length((a+b+d+e)*.25-c),0.,1.);
 c=mix(c,(a+b+d+e)*.25,.35*smoothstep(.08,.55,change));
 if(ambient>.5){
   float z=rangeAt(uv);
   if(z<30.){
     vec2 span=texel*clamp(.043/texel.y/max(z,1.),1.,12.);
     float occ=obscured(z,vec2(span.x,0.))+obscured(z,vec2(0.,span.y))
              +obscured(z,span*.45)+obscured(z,span*vec2(.45,-.45));
     c*=1.-vec3(.064,.057,.047)*occ*(1.-smoothstep(19.,30.,z));
   }
 }
 vec3 glow=vec3(0.);
 for(int i=0;i<5;i++){
   float a=float(i)*2.39996;
   vec2 o=vec2(cos(a)*.62,sin(a))*(.003+float(i)*.0037);
   vec3 p=texture(picture,uv+o).rgb;
   glow+=p*smoothstep(.72,.96,dot(p,vec3(.35,.53,.12)));
 }
 c+=.018*glow;
 c=1.032*(c-.5)+.5;
 c=mix(vec3(dot(c,vec3(.27,.61,.12))),c,1.078);
 c*=1.-.255*dot(uv-.5,uv-.5);
 color=vec4(c,1.);
}`
