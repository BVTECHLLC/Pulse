// Run with node --test tests/first_day.test.cjs. Exercise the shipped UI with
// synthetic role, invoice, appointment and inventory responses. No network.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/../app/templates/portal.html','utf8');
const script=html.split('<script>')[1].split('</script>')[0];
new vm.Script(script);

function scenario(role='client_viewer'){
  class Element {
    children=[];value='';textContent='';classList={remove(){},add(){}};
    removeAttribute(k){delete this[k]}
    replaceChildren(...items){this.children=items}
    append(...items){this.children.push(...items)}
    focus(){this.focused=true}
    scrollIntoView(){}
  }
  const fields={};
  function el(id){
    assert.ok(html.includes('id="'+id+'"'),id);
    return fields[id]??=new Element();
  }
  el('t-prio').value='normal';
  const ctx=vm.createContext({el,ME:{role},location:{hash:'#client-start'},
    document:{createElement:()=>new Element()},
    checkExistingRequest(){},api:async()=>null});
  function block(start,end){
    const a=script.indexOf(start),b=script.indexOf(end,a);
    assert.ok(a>=0&&b>a,start);
    return script.slice(a,b);
  }
  vm.runInContext(block('async function submitTicket(','let TICKETS=')+
    block('let invoicesSeq=','async function loadInvoices(')+
    block('function beginSupport(','async function load(){'),ctx);
  return ctx;
}
const kit=()=>({
  guides:[{title:'New device handoff',body:'Check the assigned device.'}],
  docs:[{title:'Getting started',url:'/api/library/BVT-TRN-251/download'}],
  apps:[{title:'BVTech training',url:'/academy'}],
  software:{manifest_url:'/api/service/software/winget.json',
    packages:[{id:'Mozilla.Firefox',title:'Firefox',verified:true},{id:'7zip.7zip',title:'7-Zip',verified:false}],
    devices:[{hostname:'East',verified:['Mozilla.Firefox','7zip.7zip']},{hostname:'West',verified:['Mozilla.Firefox']}]}
});
test('manual refresh cues only new verified installations for the same assigned apps and devices',async()=>{
  const c=scenario(),data=kit(),played=[];
  c.SiteSound={play:name=>played.push(name)};
  c.api=async()=>data;
  const refresh=()=>c.el('pc-refresh').onclick();
  data.software.devices[1].verified=[];
  await c.setupGuide();
  await refresh();
  assert.deepEqual(played,[]);
  data.software.devices[1].verified.push('Mozilla.Firefox');
  await refresh();
  assert.deepEqual(played,['progress']);
  data.software.devices[1].verified.push('7zip.7zip');
  await refresh();await refresh();
  assert.deepEqual(played,['progress','complete']);
  data.software.devices[1].verified=[];
  await refresh();
  data.software.devices.pop();
  await refresh();
  c.api=async()=>null;await refresh();
  c.api=async()=>data;await refresh();
  assert.deepEqual(played,['progress','complete']);
});
test('clipboard confirmation is separate from installation and passive updates are silent',async()=>{
  const c=scenario(),data=kit(),played=[];
  c.SiteSound={play:name=>played.push(name)};
  c.api=async()=>data;
  await c.setupGuide();
  c.navigator={clipboard:{writeText:async()=>{throw Error('Denied')}}};
  await c.el('pc-copy').onclick();
  data.software.devices[1].verified.push('7zip.7zip');
  await c.setupGuide();
  await c.el('pc-refresh').onclick();
  assert.deepEqual(played,[]);
  c.navigator.clipboard.writeText=async()=>{};
  await c.el('pc-copy').onclick();
  assert.deepEqual(played,['saved']);
});
test('only a confirmed request number cues delivery and audio cannot invalidate a receipt',async()=>{
  const c=scenario(),played=[];
  c.SiteSound={play:name=>played.push(name)};
  c.loadTickets=c.clearContext=()=>{};
  async function submit(ok,id){
    c.el('t-subject').value='Setup help';
    c.post=async()=>({ok,json:async()=>({id})});
    await c.submitTicket();
  }
  await submit(false,10);await submit(true,null);await submit(true,-1);
  assert.deepEqual(played,[]);
  await submit(true,10);
  assert.deepEqual(played,['sent']);
  c.SiteSound.play=()=>{throw Error('Unavailable')};
  await submit(true,11);
  assert.match(c.el('t-msg').textContent,/#11 submitted/);
});
test('each assigned installation is counted once and only for a linked device',async()=>{
  const c=scenario(),data=kit();
  data.software.devices[1].verified.push('Mozilla.Firefox','unassigned');
  c.api=async()=>data;
  await c.setupGuide();
  assert.equal(c.el('pc-progress').max,4);
  assert.equal(c.el('pc-progress').value,3);
  assert.match(c.el('pc-status').textContent,/3 of 4 app installations/);
  assert.match(c.el('pc-devices').children[1].textContent,/West · Waiting for 7-Zip/);
  assert.equal(c.el('pc-instructions').open,true);
  data.software.devices[1].verified.push('7zip.7zip');
  await c.setupGuide();
  assert.equal(c.el('pc-instructions').open,false);
  assert.equal(c.el('pc-progress').value,4);
  data.software.devices=[];
  await c.setupGuide();
  assert.equal(c.el('pc-progress').hidden,true);
  assert.match(c.el('pc-status').textContent,/link your PC/);
});
test('unassigned apps, unapproved links and failed refreshes leave no access to a previous kit',async()=>{
  const c=scenario(),data=kit();
  c.api=async()=>data;
  await c.setupGuide();
  assert.equal(c.el('pc-download').href,data.software.manifest_url);
  data.apps.push({title:'Unexpected host',url:'https://example.invalid/'});
  data.docs.push({title:'Unexpected path',url:'/api/admin'});
  data.software.manifest_url='https://example.invalid/apps.json';
  await c.setupGuide();
  assert.equal(c.el('start-links').children.length,1);
  assert.equal(c.el('start-docs').children.length,1);
  assert.equal(c.el('pc-download').href,undefined);
  assert.equal(c.el('pc-setup').hidden,true);
  data.software={packages:[],devices:[],manifest_url:null};
  await c.setupGuide();
  assert.match(c.el('start-copy').textContent,/No Windows software/);
  let release;
  c.api=()=>new Promise(resolve=>release=resolve);
  const slow=c.setupGuide();
  c.api=async()=>null;
  await c.setupGuide();
  release(kit());await slow;
  assert.equal(c.el('start-links').children.length,0);
  assert.equal(c.el('pc-download').href,undefined);
  assert.equal(c.el('pc-setup').hidden,true);
});
test('employees cannot initiate a booking query from the setup panel',async()=>{
  const c=scenario();
  let calls=0;c.api=async()=>calls++;
  c.setVisitOptions([{id:5,status:'paid',total:85}]);
  await c.showVisit();
  assert.equal(c.el('start-visit').hidden,true);
  assert.equal(calls,0);
});
test('admin sees checkout, open times and calendar only for the corresponding server state',async()=>{
  const c=scenario('client_admin');
  c.el('client-start').open=false;
  const inv={id:5,status:'sent',total:85};
  const visit={staff:false,paid:false,windows:[{slot:'2099-12-10T16:00:00+00:00',ticket:null}]};
  c.api=async url=>{assert.equal(url,'/api/service/invoice/5');return visit};
  c.setVisitOptions([inv,{id:9,status:'void',total:85}]);
  assert.equal(c.el('start-invoice').children.length,1);
  await c.showVisit();
  assert.equal(c.el('start-pay').href,'/invoice/5');
  assert.equal(c.el('start-calendar').hidden,true);
  assert.match(c.el('start-time').textContent,/Once payment is recorded/);
  visit.paid=true;
  await c.showVisit();
  assert.equal(c.el('start-pay').href,undefined);
  inv.status='paid';
  await c.showVisit();
  assert.equal(c.el('start-pay').textContent,'Choose a time');
  visit.windows[0].ticket=8;
  await c.showVisit();
  assert.equal(c.el('start-calendar').href,'/api/service/invoice/5/calendar.ics');
  assert.match(c.el('start-time').textContent,/Request #8/);
  visit.windows=[];
  await c.showVisit();
  assert.equal(c.el('start-calendar').href,undefined);
  assert.equal(c.el('start-slots').hidden,false);
  c.el('start-slots').onclick();
  assert.match(c.el('t-subject').value,/invoice #5/);
});
test('a late receipt cannot override a different invoice or an unavailable billing state',async()=>{
  const c=scenario('client_admin');
  c.el('client-start').open=false;
  c.setVisitOptions([1,2].map(id=>({id,status:'paid',total:85})));
  let finish;
  c.api=()=>new Promise(resolve=>finish=resolve);
  const late=c.showVisit();
  c.el('start-invoice').value='2';
  c.api=async()=>({staff:false,paid:true,windows:[]});
  await c.showVisit();
  finish({staff:false,paid:true,windows:[{slot:'2099-12-10T16:00:00Z',ticket:8}]});
  await late;
  assert.equal(c.el('start-pay').href,'/invoice/2');
  assert.equal(c.el('start-calendar').href,undefined);
  c.setVisitOptions(null);
  assert.equal(c.el('start-pay').href,undefined);
  assert.equal(c.el('start-invoice').hidden,true);
  assert.match(c.el('start-time').textContent,/Billing unavailable/);
});
test('support actions preserve drafts and never select a review reminder',()=>{
  const c=scenario();
  c.el('start-network').onclick();
  assert.equal(c.el('t-subject').value,'Network design or build');
  c.el('t-body').value='My details';
  c.el('start-help').onclick();
  assert.equal(c.el('t-subject').value,'Network design or build');
  assert.equal(c.el('t-body').value,'My details');
  assert.match(c.el('t-msg').textContent,/current draft/);
  assert.ok(!c.el('t-review').checked);
  assert.ok(c.el('t-body').focused);
});
