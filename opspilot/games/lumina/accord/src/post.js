import * as T from 'three'
// One optional pass at native render resolution. Reuse the same target for
// edge contrast, highlights and a small amount of directional light scatter.
export class Post {
 constructor(renderer,scene,camera){
  this.renderer=renderer;this.scene=scene;this.camera=camera
  this.size=new T.Vector2()
  this.screen=new T.Scene();this.flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
 }
 resize(){
  this.renderer.getDrawingBufferSize(this.size)
  if(this.target)this.target.setSize(this.size.x,this.size.y)
 }
 init(){
  this.target=new T.WebGLRenderTarget(this.size.x,this.size.y,{samples:2})
  const mat=new T.ShaderMaterial({uniforms:{page:{value:this.target.texture},resolution:{value:this.size}},depthTest:false,depthWrite:false,
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`uniform sampler2D page;uniform vec2 resolution;varying vec2 v;
   void main(){
    vec2 u=1./resolution;
    vec3 col=texture2D(page,v).rgb;
    vec3 blurred=(texture2D(page,v+u).rgb+texture2D(page,v-u).rgb+texture2D(page,v+vec2(u.x,-u.y)).rgb+texture2D(page,v+vec2(-u.x,u.y)).rgb)*.25;
    col=clamp(col+.14*(col-blurred),0.,1.);
    vec2 ray=(vec2(.23,1.12)-v)*.021;
    vec3 scatter=vec3(0.);
    for(int i=1;i<=5;i++)scatter+=max(texture2D(page,v+ray*float(i)).rgb-vec3(.69),0.)*.035;
    col+=scatter+max(blurred-.72,0.)*.15;
    col=mix(vec3(dot(col,vec3(.21,.72,.07))),col,1.08);
    col*=1.035-.22*dot(v-.5,v-.5);
    gl_FragColor=vec4(max(col,vec3(0.)),1.);
    #include <colorspace_fragment>
   }`})
  this.screen.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 }
 draw(high){
  const r=this.renderer
  if(!high){if(this.target){this.target.dispose();this.target=null;this.screen.children.forEach(c=>{c.geometry.dispose();c.material.dispose()});this.screen.clear()}r.render(this.scene,this.camera);return}
  if(!this.target)this.init()
  r.setRenderTarget(this.target);r.render(this.scene,this.camera)
  r.setRenderTarget(null);r.render(this.screen,this.flat)
 }
}
