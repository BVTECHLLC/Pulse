// Run with node --test tests/service_hours.test.cjs. No network or customer data.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const script=fs.readFileSync(__dirname+'/../app/static/js/service-hours.js','utf8');
const first='2026-12-31T16:00:00+00:00',next='2027-01-04T20:00:00+00:00';
const hour=(slot,ticket=null)=>({slot,ticket});
const offered={staff:false,paid:true,windows:[hour(first),hour(next)]};
const confirmed={...offered,windows:[hour(next,83)]};
const root='/api/service/invoice/4';

class Element {
  children=[];style={};textContent='';
  constructor(tag){this.tag=tag;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  setAttribute(k,v){this[k]=v;}
  reportValidity(){return !!this.value;}
  querySelectorAll(tags){
    return this.children.flatMap(child=>typeof child==='string'?[]:
      [...(tags.split(',').includes(child.tag)?[child]:[]),...child.querySelectorAll(tags)]);
  }
  text(){return [this.textContent,...this.children.map(c=>typeof c==='string'?c:c.text())].join(' ');}
}
function invoice(...replies){
  const area=new Element('section'),requests=[];
  const document={getElementById:id=>id==='service-hours'?area:null,createElement:tag=>new Element(tag)};
  const fetch=async(url,options)=>{
    requests.push({url,method:options.method||'GET',cache:options.cache,body:options.body&&JSON.parse(options.body)});
    const result=await replies.shift();
    if(result instanceof Error)throw result;
    if(!result)throw Error('Missing response');
    return {ok:!result.status,status:result.status||200,json:async()=>result};
  };
  const played=[];
  const ctx=vm.createContext({document,fetch,SiteSound:{play:name=>played.push(name)}});
  vm.runInContext(script,ctx);
  const all=tags=>area.querySelectorAll(tags);
  const inputs=type=>all('input').filter(i=>i.type===type);
  const button=()=>all('button')[0];
  function select(index){
    const radio=inputs('radio')[index];radio.checked=true;radio.onchange();
  }
  return {load:()=>ctx.serviceHours(4),area,requests,all,inputs,button,select,played};
}

test('clients select a full Central date then separately confirm without default review consent',async()=>{
  const t=invoice(offered,{ticket:83},confirmed);
  await t.load();
  assert.match(t.area.text(),/Dec 31, 2026.*10:00 AM CST/);
  assert.match(t.area.text(),/Jan 4, 2027.*2:00 PM CST/);
  assert.equal(t.button().disabled,true);
  assert.equal(t.inputs('checkbox')[0].checked,false);
  t.select(0);t.select(1);
  assert.equal(t.button().disabled,false);
  assert.match(t.area.text(),/Confirm one hour starting .*Jan 4, 2027/);
  assert.equal(t.requests.length,1);
  assert.deepEqual(t.played,[]);
  const submit=t.button();
  const run=submit.onclick();
  assert.ok(t.all('button,input').every(n=>n.disabled));
  await submit.onclick();
  await run;
  assert.deepEqual(t.requests.map(r=>r.method),['GET','POST','GET']);
  assert.deepEqual(t.requests[1].body,{slot:next,review:false});
  assert.equal(t.requests[1].url,root+'/book');
  assert.match(t.area.text(),/Appointment confirmed.*Ticket #83.*24 hours/);
  assert.deepEqual(t.played,['complete']);
  assert.deepEqual(t.all('a').map(a=>a.href),[root+'/calendar.ics','/portal#my-requests','/portal#client-start']);
  const portal=fs.readFileSync(__dirname+'/../app/templates/portal.html','utf8');
  for(const hash of ['client-start','my-requests','sec-requests'])assert.ok(portal.includes('id="'+hash+'"'));
  assert.equal(t.all('button,input').length,0);
});

test('lost POST and failed status check only permit a read, even on repeated click',async()=>{
  const t=invoice(offered,Error('lost response'),Error('offline'),confirmed);
  await t.load();t.select(1);
  t.inputs('checkbox')[0].checked=true;
  await t.button().onclick();
  assert.equal(t.all('input').length,0);
  assert.equal(t.button().textContent,'Check appointment status');
  assert.deepEqual(t.requests[1].body,{slot:next,review:true});
  const refresh=t.button();
  await Promise.all([refresh.onclick(),refresh.onclick()]);
  assert.deepEqual(t.requests.map(r=>r.method),['GET','POST','GET','GET']);
  assert.ok(t.requests.filter(r=>r.method==='GET').every(r=>r.cache==='no-store'&&r.url===root));
  assert.match(t.area.text(),/Ticket #83/);
  assert.deepEqual(t.played,[]);
});

test('no appointment cue for a prior booking or a mismatched time or ticket',async()=>{
  const existing=invoice(confirmed);
  await existing.load();
  assert.deepEqual(existing.played,[]);
  for(const window of [hour(first,83),hour(next,84)]){
    const t=invoice(offered,{ticket:83},{...offered,windows:[window]});
    await t.load();t.select(1);await t.button().onclick();
    assert.deepEqual(t.played,[]);
  }
});

test('accepted POST with a stale read never reopens booking',async()=>{
  const t=invoice(offered,{ticket:83},offered,confirmed);
  await t.load();t.select(1);await t.button().onclick();
  assert.equal(t.button().textContent,'Check appointment status');
  assert.equal(t.all('input').length,0);
  assert.deepEqual(t.played,[]);
  await t.button().onclick();
  assert.match(t.area.text(),/Ticket #83/);
  assert.deepEqual(t.played,['complete']);
  assert.equal(t.requests.filter(r=>r.method==='POST').length,1);
});

test('only a still-available selection and its consent survive a rejected booking',async()=>{
  const rejection={status:409,detail:'Review the latest openings.'};
  const t=invoice(offered,rejection,offered,rejection,{...offered,windows:[hour(first)]});
  await t.load();t.select(1);t.inputs('checkbox')[0].checked=true;
  await t.button().onclick();
  assert.equal(t.inputs('radio')[1].checked,true);
  assert.equal(t.inputs('checkbox')[0].checked,true);
  assert.equal(t.button().disabled,false);
  assert.match(t.area.text(),/Review the latest openings/);
  await t.button().onclick();
  assert.equal(t.inputs('radio')[0].checked,false);
  assert.equal(t.inputs('checkbox')[0].checked,false);
  assert.equal(t.button().disabled,true);
});

test('unpaid and unauthorized clients cannot submit, staff can offer and withdraw',async()=>{
  for(const response of [{...offered,paid:false},{status:403}]){
    const t=invoice(response);await t.load();
    assert.equal(t.all('button,input').length,0);
  }
  const staff={...offered,staff:true,paid:false};
  const t=invoice(staff,{ok:true},staff,{ok:true},staff);
  await t.load();t.inputs('datetime-local')[0].value='2027-01-04T14:00';
  await t.button().onclick();
  await t.all('button')[1].onclick();
  assert.deepEqual(t.requests.filter(r=>r.method==='POST').map(r=>[r.url,r.body]),[
    [root+'/offer',{slot:'2027-01-04T14:00',review:false}],
    [root+'/withdraw',{slot:first,review:false}]
  ]);
  assert.equal(t.inputs('checkbox').length,0);
});
