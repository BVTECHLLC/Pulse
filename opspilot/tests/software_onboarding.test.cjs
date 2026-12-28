// Exercise the two inline UI panels with synthetic responses and no network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

class Field {
  constructor(text='', value='') {Object.assign(this,{text,value,children:[],style:{}})}
  get selectedOptions(){return this.children.filter(o=>String(o.value)===this.value)}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  removeAttribute(k){delete this[k]}
}
function panel(file, start, end, data){
  const html=fs.readFileSync(__dirname+'/../app/templates/'+file+'.html','utf8');
  const script=html.split('<script>')[1].split('</script>')[0];
  new vm.Script(script);
  const i=script.indexOf(start),j=script.indexOf(end,i);
  assert.ok(i>=0&&j>i);
  const fields={}, writes=[];
  const el=id=>{
    assert.ok(html.includes('id="'+id+'"'),id);
    return fields[id]??=new Field();
  };
  const ctx=vm.createContext({
    Option:Field, location:{hash:'#client-start'}, el, writes,
    document:{getElementById:el,createElement:()=>new Field()},confirm:()=>true,
    api:async()=>data,
    put:async(path,body)=>{writes.push({path,body:JSON.parse(JSON.stringify(body))});return {ok:true,json:async()=>({})}}
  });
  vm.runInContext(script.slice(i,j),ctx);
  return ctx;
}

test('staff review binds client, plan revision, actor and device',async()=>{
  const data={catalog:[{id:'7zip.7zip',title:'7-Zip'}],packages:[],admin_packages:[],revision:3,microsoft365:false,company_portal:false,
    people:[{id:11,email:'fixture@example.org',packages:[]}],
    devices:[{id:9,hostname:'Test',eligible:true,user_id:null,expected:[],verified:[]}]};
  const c=panel('dashboard','const teamApp=id=>','async function inviteRoster(',data);
  const org=c.el('roster-org'),get=id=>c.el('team-app-'+id);
  org.append(new Field('BVTech','5'));
  org.value='5';
  await c.loadTeamApps();
  get('choices').children[0].children[1].value='admin_packages';
  c.confirm=()=>false;
  get('save').onclick();
  assert.equal(c.writes.length,0);
  c.confirm=()=>true;
  get('save').onclick();
  await new Promise(setImmediate);
  assert.deepEqual(c.writes[0],{path:'/api/service/software/5',body:{approved:true,packages:[],
    admin_packages:['7zip.7zip'],revision:3,microsoft365:false,company_portal:false}});
  get('pc').value='9';
  get('pc').onchange();
  get('person').value='11';
  get('assign').onclick();
  await new Promise(setImmediate);
  assert.deepEqual(c.writes[1],{path:'/api/service/software/5/devices/9',
    body:{approved:true,user_id:11,previous_user_id:null}});
  const pending=c.loadTeamApps();
  org.value='6';
  c.clearTeamApps();
  await pending;
  assert.equal(get('plan').hidden,true);
  assert.equal(get('person').children.length,0);
});

test('client email opens the assigned kit and a failed refresh removes links',async()=>{
  const data={docs:[],apps:[],guides:[],software:{manifest_url:'/api/service/software/winget.json',
    packages:[{id:'7zip.7zip',title:'7-Zip',verified:false}],devices:[]}};
  const c=panel('portal',"el('pc-copy').onclick=", 'async function load(){',data);
  await c.setupGuide();
  assert.equal(c.el('client-start').open,true);
  assert.equal(c.el('pc-instructions').open,true);
  assert.equal(c.el('pc-download').href,data.software.manifest_url);
  assert.match(c.el('pc-status').textContent,/link your PC/);
  data.software.devices=[{hostname:'Test',verified:['7zip.7zip']}];
  data.software.packages[0].verified=true;
  await c.el('pc-refresh').onclick();
  assert.match(c.el('pc-status').textContent,/1 of 1 confirmed across Test/);
  assert.equal(c.el('pc-instructions').open,false);
  c.api=async()=>null;
  await c.setupGuide();
  assert.equal(c.el('pc-setup').hidden,true);
  assert.equal(c.el('pc-download').href,undefined);
});
