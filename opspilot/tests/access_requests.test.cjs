// Exercise the shipped scripts without a browser, network or mailbox.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/../app/templates/dashboard.html','utf8');
const sample={id:1,name:'A <test>',company:'BVTech LLC',email:'pilot@example.org',notice:'accepted',
  message:'<a href="other">detail</a>',created_at:'2026-12-28T02:23:40Z',status:'new'};
function fixture(){
  const els={};
  const get=id=>els[id]??={value:'',innerHTML:'',querySelector:()=>null,classList:{contains:()=>true},focus(){}};
  const ctx=vm.createContext({get,prefUser:'owner',location:{hash:''},document:{getElementById:get,addEventListener(){}},
    _req:async()=>Response.json([sample]),Response,tab:name=>ctx.tabName=name});
  const block=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to,html.indexOf(from)));
  vm.runInContext([block('function esc(s)','\n'),block('// ---- Access requests (signups)','// ---- Scripts & deployments'),
    block('async function testPortalMail','async function testMailboxCfg')].join('\n'),ctx);
  return ctx;
}
test('access queue rejects stale results, escapes submitted text and disables changes after a failed refresh',async()=>{
  const c=fixture();
  let late;
  c._req=()=>new Promise(resolve=>late=resolve);
  const pending=c.loadSignups();
  c._req=async(url,options)=>{
    assert.match(url,/^\/api\/signup-requests\?ts=\d+$/);
    assert.equal(options.cache,'no-store');
    return Response.json([sample]);
  };
  await c.loadSignups();
  late(Response.json([]));await pending;
  const list=c.get('t-signups');
  assert.match(list.innerHTML,/Staff email accepted/);
  assert.match(list.innerHTML,/&lt;a href/);
  assert.ok(!list.innerHTML.includes('<a href'));
  c._req=async()=>null;
  await c.loadSignups();
  assert.equal(list.innerHTML,'');
  assert.equal(c.get('signup-count').textContent,'Unavailable');
});
test('conflict reloads and approval only prepares a draft with no verified domain',async()=>{
  const c=fixture();
  await c.loadSignups();
  c.prepareSignup(1);
  assert.equal(c.get('ob-email').value,'');
  let calls=0;
  c.patch=async(url,data)=>{
    calls++;
    assert.equal(url,'/api/signup-requests/1');
    assert.equal(data.expected_status,'new');
    c._req=async()=>Response.json([{...sample,status:'approved'}]);
    return new Response(null,{status:409});
  };
  await c.setSignup(1,'rejected');
  assert.match(c.get('signup-status').textContent,/Another staff/);
  assert.equal(c.get('ob-email').value,'');
  c.get('ob-sso').checked=true;
  c.prepareSignup(1);
  assert.equal(c.tabName,'clients');
  assert.equal(c.get('ob-email').value,sample.email);
  assert.equal(c.get('ob-sso').checked,false);
  assert.equal(c.get('ob-domains').value,'');
  assert.equal(calls,1);
  c.get('ob-email').value='other@example.org';
  c.prepareSignup(1);
  assert.equal(c.get('ob-email').value,'other@example.org');
});
test('the mailbox check sends no parameters and ignores a second click',async()=>{
  const c=fixture(),button={disabled:false};
  let calls=0;
  c.post=async(...args)=>{
    calls++;
    assert.deepEqual(args,['/api/service/test-portal-mail']);
    return Response.json({accepted:true,reference:'CHECK'});
  };
  c.prefUser='tech';await c.testPortalMail(button);
  assert.equal(calls,0);
  c.prefUser='owner';
  await Promise.all([c.testPortalMail(button),c.testPortalMail(button)]);
  assert.equal(calls,1);
  assert.match(c.get('portal-mail-status').textContent,/CHECK/);
  assert.equal(button.disabled,false);
});

test('both previews are confined to an owner action with no recipient input',async()=>{
  const c=fixture(),button={disabled:false};
  let calls=0;
  c.post=async(...args)=>{
    calls++;assert.deepEqual(args,['/api/service/test-client-mail']);
    return Response.json({accepted:true,reference:'PAIR'});
  };
  c.prefUser='tech';await c.testPortalMail(button,true);
  assert.equal(calls,0);
  c.prefUser='owner';
  await Promise.all([c.testPortalMail(button,true),c.testPortalMail(button,true)]);
  assert.equal(calls,1);
  assert.match(c.get('preview-mail-status').textContent,/PAIR/);
  assert.equal(button.disabled,false);
});

test('pilot hides launches on stale, unverified or broken Stripe connections',async()=>{
  const c=fixture();
  c.prefBy=c.get;
  vm.runInContext(html.slice(html.indexOf('let pilotRequest='),html.indexOf('async function saveStripe(')),c);
  let resolve;
  c.fetch=()=>new Promise(ok=>resolve=ok);
  const old=c.pilotAction('status');
  c.fetch=async()=>Response.json({configured:true,destination:'disabled'});
  await c.pilotAction('status');
  resolve(Response.json({configured:true,destination:'enabled'})); await old;
  assert.equal(c.get('pilot-runs').hidden,true);
  assert.match(c.get('pilot-msg').textContent,/Enable the sandbox/);
  c.fetch=async()=>Response.json({configured:true,destination:'enabled'});
  await c.pilotAction('status');
  assert.equal(c.get('pilot-runs').hidden,false);
  assert.equal(c.get('pilot-tax').disabled,true);
  c.fetch=async()=>{throw Error('offline')};
  await c.pilotAction('status');
  assert.equal(c.get('pilot-runs').hidden,true);
  assert.equal(c.get('pilot-pill').textContent,'Unverified');
});
