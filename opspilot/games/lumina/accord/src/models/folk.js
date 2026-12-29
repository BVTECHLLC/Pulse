// Low-poly accessories are merged in bone-local coordinates. Every hat,
// coat or tool is a single mesh, regardless of the decorative detail.
import * as T from 'three';
import {soloOutfit} from './raiment.js';
import {resident} from './portrait-rig.js';

const cream=0xfff0cf, white=0xfff9ed, honey=0xffc452, navy=0x213858, spruce=0x147465, cherry=0xbe334d;
const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.08});
const cache=new Map();

function mount(actor,bone,key,build){
  const anchor=actor.getObjectByName('Knight__'+bone);
  if(!anchor)return;
  if(!cache.has(key)){
    const positions=[], normals=[],colors=[];
    function piece(geometry,color,x,y,z,rx=0,ry=0,rz=0){
      const g=geometry.index?geometry.toNonIndexed():geometry;
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      positions.push(...g.attributes.position.array);
      normals.push(...g.attributes.normal.array);
      const c=new T.Color(color);
      for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b);
      g.dispose();if(g!==geometry)geometry.dispose();
    }
    const pill=(c,x,y,z,w,h,d,...r)=>piece(new T.SphereGeometry(1,w>.12?12:6,w>.12?7:4).scale(w,h,d),c,x,y,z,...r);
    const ring=(c,x,y,z,top,bottom,h,...r)=>piece(new T.CylinderGeometry(top,bottom,h,14),c,x,y,z,...r);
    const box=(c,x,y,z,w,h,d,...r)=>piece(new T.BoxGeometry(w,h,d),c,x,y,z,...r);
    const gem=(c,x,y,z,w,h,d,...r)=>piece(new T.OctahedronGeometry(1).scale(w,h,d),c,x,y,z,...r);
    build({pill,ring,box,gem});
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    cache.set(key,geometry);
  }
  const mesh=new T.Mesh(cache.get(key),fabric);mesh.name=key;mesh.castShadow=mesh.receiveShadow=true;
  anchor.add(mesh);return mesh;
}

function hat({pill,ring,box,gem,blossom,rod},n){
    const c=n.coat
    switch(n.hat){
    case 'tricorn':
      ring(navy,0,.847,0,.649,.72,.567)
      ring(cherry,0,.71,0,.681,.689,.122)
      for(const s of [-1,1]){
        pill(navy,s*.37,.687,0,.716,.162,.789,0,s*.32,s*.274)
        box(navy,s*.362,.825,.584,.814,.389,.092,0,s*.353,-s*.261)
        box(honey,s*.362,1.012,.584,.826,.051,.116,0,s*.353,-s*.261)
        rod(honey,[0,.961,.785],[s*.095,.823,.778],.022)
      }
      gem(cream,.644,1.207,.163,.116,.426,.086,0,0,-.406)
      gem(cherry,.754,1.177,.137,.116,.311,.082,0,0,-.746)
      break
    case 'sentry':
      pill(navy,0,.766,0,.687,.425,.686)
      ring(honey,0,.62,0,.711,.723,.12)
      gem(honey,0,.786,.679,.136,.249,.062)
      for(let j=0;j<6;j++)pill(cherry,0,1.26-j*j*.019,-.137*j,.094,.212,.131)
      break
    case 'diver':
      pill(navy,0,.72,0,.73,.459,.725)
      for(const x of [-.671,.671]){
        pill(0xb97039,x,.212,0,.149,.256,.294)
        pill(honey,x*1.149,.233,.029,.104,.187,.203)
      }
      ring(0xb97039,0,.655,0,.739,.743,.164)
      pill(honey,0,.795,.68,.226,.226,.117)
      pill(0x9bf3ed,0,.795,.742,.167,.169,.091)
      break
    case 'luna':
      gem(honey,0,.65,.487,.097,.149,.085)
      gem(cream,0,.65,.531,.056,.092,.063)
      break
    case 'tide':
      for(const x of [-1,1])for(let j=0;j<4;j++)
        gem(j%2?0x278298:0x67f6e8,x*(.161+.102*j),.639-j*.021,-.034,.134,.271,.083,0,0,-x*.442)
      break
    case 'clockmaker':
      pill(c,0,.77,0,.685,.417,.66)
      ring(navy,0,.71,0,.69,.69,.13)
      for(const x of [-.18,.18]){
        pill(honey,x,.71,.664,.19,.174,.08)
        pill(0x9de7ef,x,.71,.724,.141,.121,.04)
        pill(white,x-.04,.76,.76,.028,.033,.015)
      }
      // Eight gilded teeth on the escapement form a diadem above the
      // clockmaker's goggles. The four tall points face the compass.
      ring(honey,0,.964,0,.597,.658,.159)
      ring(navy,0,.967,0,.628,.659,.067)
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,x=Math.sin(a),z=Math.cos(a)
        gem(honey,x*.562,1.151,z*.562,.217,i%2?.233:.356,.082,0,a)
        gem(i%2?cream:0x66ffeb,x*.621,1.148,z*.621,.083,i%2?.088:.181,.053,0,a)
      }
      break;
    case 'bonnet':
      pill(c,0,.71,.028,.708,.405,.713);
      ring(cream,0,.59,0,.666,.731,.095);
      ring(cherry,0,.66,.021,.739,.731,.075);
      blossom(.33,.655,.684,white);break;
    case 'straw':
      ring(0xf3bb5c,0,.656,0,.59,.89,.098);
      ring(0xe2a847,0,.881,0,.487,.66,.395);
      ring(c,0,.793,0,.624,.665,.107);
      gem(spruce,.33,1.053,.379,.093,.25,.078,0,0,-.6);
      gem(c,.22,1.105,.392,.08,.214,.067,0,0,.3);break;
    case 'chef':
      ring(cream,0,.739,0,.66,.721,.321);ring(c,0,.62,0,.728,.733,.093);
      for(let i=0;i<7;i++){
        const a=i*Math.PI*2/7;
        pill(white,.373*Math.cos(a),.975,.373*Math.sin(a),.294,.29,.294);
      }
      pill(cream,0,1.043,0,.441,.29,.441);break;
    case 'cap':
      pill(navy,0,.762,0,.676,.355,.675);
      pill(c,0,.59,.445,.48,.065,.35,.085);
      ring(0x855437,0,.724,0,.69,.693,.112);
      for(const x of [-.147,.147]){
        pill(0xb97846,x,.733,.667,.157,.149,.069);
        pill(0x68cce3,x,.735,.716,.115,.111,.041);
      }break;
    case 'crown':
      ring(honey,0,.72,0,.615,.617,.213);
      for(let i=0;i<7;i++){
        const a=i*Math.PI*2/7, x=Math.sin(a)*.554,z=Math.cos(a)*.554;
        gem(honey,x,.85,z,.207,i===0?.285:.21,.093,0,a);
        gem(c,x*1.112,.8,z*1.112,.078,.111,.06,0,a);
      }break;
    case 'sailor':
      ring(navy,0,.666,0,.655,.622,.175);
      ring(white,0,.839,0,.73,.631,.23);
      pill(cream,0,.951,0,.724,.148,.714);
      pill(navy,0,.598,.417,.463,.042,.34,.1);
      gem(honey,0,.739,.666,.115,.135,.043);
      box(c,-.28,.589,-.48,.112,.48,.047,.09,0,-.34);break;
    case 'flower':
      ring(spruce,0,.616,0,.671,.683,.087);
      for(let i=0;i<9;i++){
        const a=i*2*Math.PI/9;
        blossom(Math.sin(a)*.651,.622+.047*Math.cos(3*a),Math.cos(a)*.667,i%2?c:cream);
      }break;
    case 'hood':
      pill(c,0,.64,-.073,.736,.518,.74);
      ring(navy,0,.582,0,.682,.697,.104);
      gem(honey,0,.602,.565,.125,.188,.075);gem(c,0,.602,.611,.092,.149,.07);
      for(const x of [-1,1])gem(c,.445*x,.77,.134,.088,.285,.066,0,0,-x*.49);
      break;
    case 'wizard':
      ring(c,0,.596,0,.693,.912,.115);ring(navy,0,.977,0,.084,.614,.729);
      gem(cream,0,1.391,-.048,.079,.197,.079);
      gem(honey,0,1.395,-.048,.151,.063,.055);
      for(let i=-2;i<=2;i++)gem(i?cream:c,i*.15,.666,.572-Math.abs(i)*.049,.041,i?.063:.147,.042);
      break;
    }
}

// Each trade has its own hand prop, rather than the generic class weapon.
function tradeTool({ring,pill,box,gem,rod,loop},n){
    switch(n.symbol||n.id){
    case 'Sailboat':
      ring(0x996638,0,.269,0,.034,.044,.98)
      ring(honey,0,.669,0,.046,.046,.079)
      pill(navy,0,.882,0,.117,.284,.046)
      box(cream,0,.884,.043,.049,.267,.022)
      break
    case 'Swords':
      ring(navy,0,.064,0,.051,.053,.481)
      box(honey,0,.238,0,.427,.067,.082)
      gem(0xbeedf9,0,.634,0,.114,.477,.062)
      break
    case 'Shield':
      pill(navy,0,.119,.104,.316,.366,.081)
      loop(honey,0,.117,.147,.265)
      gem(n.coat,0,.113,.208,.152,.251,.081)
      break
    case 'Shirt':
    case 'Flower2':
      ring(n.accent,0,.147,0,.151,.157,.523)
      for(const y of [-.117,.429])ring(honey,0,y,0,.171,.176,.049)
      for(let j=0;j<4;j++)ring(n.coat,0,j*.09,0,.159,.167,.033)
      break
    case 'FlaskConical':
    case 'ash':
      pill(n.id==='ash'?honey:0x79e7cf,0,.199,0,.173,.176,.172)
      ring(navy,0,.399,0,.075,.084,.167)
      ring(honey,0,.484,0,.107,.108,.065)
      gem(white,-.056,.223,.153,.036,.057,.016)
      break
    case 'sable':
    case 'Gem':
      loop(honey,0,.388,0,.211)
      gem(0x65ede1,0,.388,0,.124,.191,.101)
      ring(navy,0,.029,0,.032,.041,.362)
      break
    case 'warden':
      ring(0x835536,0,.145,0,.041,.043,1.714)
      gem(honey,0,1.183,0,.135,.272,.093)
      for(const x of [-.158,.158])gem(cream,x,.999,0,.11,.227,.056,0,0,-x*2.7)
      break
    case 'ShoppingBag':
      box(0x965931,0,.162,0,.381,.332,.144)
      box(0xd59755,0,.226,.082,.394,.147,.042)
      box(honey,0,.148,.111,.086,.091,.025)
      loop(navy,0,.347,0,.111)
      break
    case 'iona':
      // Both faces of the key are finished. The player normally sees the
      // reverse of the dial while following the same bearing as Iona.
      ring(navy,0,.031,0,.046,.042,1.221)
      for(const y of [-.532,.181,.525])ring(honey,0,y,0,.066,.066,.085)
      gem(0x66ffeb,0,-.641,0,.088,.157,.083)
      loop(honey,0,.8,0,.283)
      pill(navy,0,.8,0,.264,.264,.057)
      for(const s of [-1,1]){
        box(cream,0,.885,.06*s,.028,.17,.021)
        rod(cream,[0,.8,.061*s],[s*.132,.723,.061*s],.018)
        gem(0x66ffeb,0,.8,.078*s,.046,.046,.035)
        for(let j=0;j<3;j++)gem(j===1?cream:honey,s*(.307+j*.083),.69+j*.089,0,.062,.21-j*.024,.052,0,0,-s*.637)
      }
      gem(honey,0,1.141,0,.119,.196,.093)
      gem(0x66ffeb,0,1.159,.028,.075,.133,.083)
      break;
    case 'Hammer':
    case 'flint':
      ring(0x814423,0,.22,0,.047,.05,.845);box(navy,0,.615,0,.493,.253,.212);box(0xb4864a,0,.618,0,.113,.261,.229);break;
    case 'Fish':
    case 'finch':
      ring(0xb58449,0,.766,0,.015,.041,1.912);
      for(const y of [.25,1.631])ring(cherry,0,y,0,.04,.04,.083);
      rod(cream,[0,1.697,0],[-.145,1.137,.173],.009)
      pill(cherry,-.15,1.104,.176,.073,.119,.072)
      ring(navy,-.15,1.126,.176,.074,.076,.036)
      pill(0x31526a,0,.076,.091,.091,.097,.055);break;
    case 'pearl':
      box(honey,0,.316,0,.202,.314,.21);
      ring(navy,0,.107,0,.188,.137,.104);ring(navy,0,.546,0,.06,.192,.151);
      for(const x of [-.108,.108])for(const z of [-.108,.108])box(navy,x,.324,z,.026,.342,.026);
      break;
    case 'ivo':
      ring(0x855437,0,.1,0,.047,.049,1.611);
      gem(honey,0,.855,0,.14,.27,.14);gem(0x8ce4fe,0,1.1,0,.183,.256,.183);break;
    case 'clove':
      ring(0xbb7d42,0,.167,0,.041,.032,.631);
      pill(0xe8b774,0,.552,0,.128,.209,.049);break;
    case 'rosie':
      pill(cherry,0,.115,0,.168,.163,.171);gem(spruce,.042,.301,0,.058,.111,.064,0,0,-.53);break;
    case 'lark':
      box(0x79334f,0,.146,0,.363,.443,.131);box(cream,.017,.147,0,.33,.384,.146);
      box(honey,-.121,.147,0,.056,.461,.166);break;
    case 'Sprout':
    case 'pipkin':
      ring(0xff8e42,0,.157,0,.115,.01,.478);
      gem(spruce,.033,.486,0,.093,.185,.071,0,0,-.31);break;
    default:
      loop(cream,-.133,.146,0,.069)
      ring(0xb56054,0,.135,0,.133,.112,.21);ring(cream,0,.255,0,.144,.135,.041);
      ring(0x74432c,0,.272,0,.112,.112,.013);
    }
}

export function villager(n,i=0,reduceMotion=false){
  return resident(n,i,reduceMotion,hat,tradeTool)
}

export function dress(actor,p){
  soloOutfit(actor,p,mount);
  const rank=Math.min(3,Math.max(0,p.gear|0));
  if(rank>0){
    const metal=[0,0xc37a48,0x98caea,0xffbc4b][rank];
    const jewel=[0,0xca5634,0x64dcff,0xbe6cff][rank];
    mount(actor,'chest','binding-'+rank,({pill,gem,ring})=>{
      ring(metal,0,-.208,0,.405,.427,.097);
      for(const x of [-1,1]){
        pill(metal,x*.401,.124,0,.221,.192,.254);
        pill(navy,x*.414,.173,0,.221,.168,.253);
        for(let i=0;i<rank;i++)gem(metal,x*(.41+i*.064),.262-i*.045,.13,.054,.139,.061,0,0,-x*.58);
      }
      gem(metal,0,-.217,.422,.114,.145,.067);gem(jewel,0,-.217,.479,.082,.098,.049);
    });
  }
  if(p.id===-2&&p.zone==='sea'){
    mount(actor,'head','blackwake-captain',({pill,box,ring,gem})=>{
      const felt=0x282137,brass=0xeda452
      ring(felt,0,.773,0,.588,.649,.422)
      ring(cherry,0,.691,0,.653,.675,.132)
      for(const side of [-1,1]){
        pill(felt,side*.439,.63,.045,.675,.154,.83,0,side*.34,side*.37)
        box(felt,side*.39,.803,.639,.881,.418,.095,0,side*.27,-side*.203)
        box(brass,side*.39,1.014,.638,.906,.063,.113,0,side*.27,-side*.203)
      }
      gem(cream,0,.888,.792,.143,.166,.045)
      for(const s of [-1,1])gem(navy,.05*s,.908,.826,.028,.036,.026)
      gem(cherry,.647,1.231,.11,.141,.487,.09,0,0,-.49)
      gem(brass,.888,1.317,.103,.091,.328,.082,0,0,-.776)
    })
  }else if(p.zone==='sea'){
    mount(actor,'chest','navigator',({box,gem,ring})=>{
      ring(navy,0,.136,0,.48,.527,.21)
      ring(honey,0,.102,0,.521,.526,.051)
      for(const s of [-1,1]){
        box(navy,.23*s,-.115,-.446,.391,.48,.112,-.21,0,-s*.228)
        box(honey,.265*s,-.312,-.488,.403,.049,.118,-.21,0,-s*.228)
      }
      gem(cream,0,.135,.546,.112,.128,.048)
      gem(0x56dedd,0,.135,.586,.078,.087,.037)
    })
  }
  if(p.outfit==='winter'){
    mount(actor,'chest','winter-collar',({pill,box,gem})=>{
      pill(0x1e5287,0,.153,0,.511,.14,.487);
      for(let i=0;i<15;i++){
        const a=i*Math.PI*2/15;
        pill(white,Math.sin(a)*.435,.076,Math.cos(a)*.428,.119,.113,.122);
      }
      for(const dir of [-1,1]){
        box(0x1e5287,dir*.213,-.182,.427,.193,.582,.083,.135,0,dir*.16);
        box(white,dir*.253,-.401,.395,.194,.081,.095,.135,0,dir*.16);
      }
      gem(honey,0,.07,.558,.134,.155,.068);gem(0x4bd9cb,0,.07,.614,.087,.102,.037);
    });
    mount(actor,'head','midnight-star',({gem,pill})=>{
      for(let i=0;i<4;i++)gem(honey,-.442,.691,.481,.051,i%2?.177:.255,.048,0,0,i*Math.PI*.25)
      pill(0x82eeff,-.442,.691,.535,.092,.092,.074)
    });
  }
  return actor;
}
