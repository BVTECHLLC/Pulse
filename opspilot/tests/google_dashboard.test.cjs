// Run with node --test tests/google_dashboard.test.cjs. No browser, network or real app.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(__dirname + '/../app/templates/dashboard.html', 'utf8');
const code = html.split('<script>')[1].split('</script>')[0];
new vm.Script(code);
function block(start, end) {
  const i = code.indexOf(start), j = code.indexOf(end, i);
  assert.ok(i >= 0 && j > i, start);
  return code.slice(i, j);
}

function dashboard(panel = 'gbp') {
  const fields = {};
  const get = key => fields[key] ??= {value:'',dataset:{},style:{},removeAttribute(k){delete this[k]}};
  const row = {key:'gbp',name:'Business',priority:2,fields:[{key:'client_id'}]};
  const grid = get('cc-grid');
  grid.querySelector = () => null;
  const ctx = vm.createContext({
    URLSearchParams, location:{origin:'https://fixture.invalid',search:'?tab=settings&panel='+panel},
    document:{getElementById:get,querySelectorAll:()=>[]}, get, row,
    requestAnimationFrame:fn=>fn(), prefIntent:()=>true, prefStatus(){},
    api:async path=>path==='/api/setup/connections'?{items:[row]}:
      {connections:[{...row,key:'google_gbp',google_state:row.app_configured?'needs_reauth':'missing_credentials'}]},
  });
  vm.runInContext([
    block('function esc(s)', '\n'),
    block('let prefSessionExpired=', 'function prefIntent('),
    block('function prefInit(me)', 'function prefStatus()'),
    block('function prefRefresh()', 'function prefJump('),
    block('async function loadOneClick()', 'async function copyRedirect('),
    block('function markSettingSaved(', 'async function postGbp('),
    block('async function loadConnCenter()', 'async function saveAiKey('),
    "function prefOpen(group){globalThis.opened=group} prefInit({role:'owner'}); globalThis.target=prefTarget;",
  ].join('\n'), ctx);
  return ctx;
}

test('Google return preserves the correct panel despite an earlier LinkedIn intent', () => {
  for (const key of ['gbp','gbp_personal']) {
    const c = dashboard(key);
    assert.equal(c.target,'/dashboard?tab=settings&panel='+key);
    assert.equal(c.opened,'connections');
  }
  assert.equal(dashboard('other').target,'/dashboard?tab=settings');
});

test('a successful save reveals Connect immediately and preserves another card’s draft', async () => {
  const c = dashboard(), grid=c.get('cc-grid');
  const input={value:'fixture',dataset:{k:'client_id',inprogress:'1'}};
  const card={querySelector:()=>input.dataset.inprogress};
  const box={querySelector:()=>c.get('status'),querySelectorAll:()=>[input]};
  const btn={closest:()=>box};
  grid.querySelector=selector=>selector==='[data-inprogress]'?true:{closest:()=>card};
  c.post=async path=>{
    assert.equal(path,'/api/setup/connections/gbp');
    c.row.app_configured=true;
    return {ok:true,json:async()=>({key:'gbp'})};
  };
  await c.ccSave('gbp',btn);
  assert.equal(input.value,'');
  assert.equal(input.dataset.inprogress,undefined);
  assert.match(card.outerHTML,/href="\/api\/oauth\/google_gbp\/connect"/);
  assert.equal(grid.innerHTML,undefined);
  assert.equal(c.get('set-gbp-connect').href,'/api/oauth/google_gbp/connect');
});

test('failed save or a later edit is retained', async () => {
  const c=dashboard(), input={value:'first',dataset:{k:'client_id',inprogress:'1'}};
  const btn={closest:()=>({querySelector:()=>c.get('status'),querySelectorAll:()=>[input]})};
  c.post=async()=>({ok:false,json:async()=>({})});
  await c.ccSave('gbp',btn);
  assert.equal(input.value,'first');
  assert.equal(input.dataset.inprogress,'1');
  c.post=async()=>({ok:true,json:async()=>({})});
  const pending=c.ccSave('gbp',btn);
  input.value='second';
  await pending;
  assert.equal(input.value,'second');
  assert.equal(input.dataset.inprogress,'1');
});

test('listing save requires a choice and only sends the selected business location', async () => {
  const c=dashboard(), sel=c.get('location'), msg=c.get('msg');
  const btn={closest:()=>({querySelector:key=>key==='[data-gbploc]'?sel:msg})};
  c.setPill=()=>{};
  let writes=0;
  c.put=async (path,body)=>{
    writes++;
    assert.equal(path,'/api/gbp/settings?listing=business');
    assert.deepEqual({...body},{account_name:'accounts/1',location_name:'locations/2'});
    return {ok:true,json:async()=>({ok:true,configured:true})};
  };
  await c.gbpApply('business',btn);
  assert.equal(writes,0);
  sel.value='accounts/1|locations/2';
  sel.dataset.inprogress='1';
  await c.gbpApply('business',btn);
  assert.equal(writes,1);
  assert.equal(sel.dataset.inprogress,undefined);
  assert.equal(c.get('set-gbp-loc').value,'locations/2');
});

// Exercise the actual request wrapper with deterministic response sequences.
function session(panel, statuses) {
  const c=dashboard(panel);
  c.calls=[];c.redirects=[];
  c.location.replace=target=>c.redirects.push(target);
  c.fetch=async (path,options={})=>{
    c.calls.push([path,options.method||'GET']);
    const status=statuses.shift();
    if(status===0)throw Error('offline');
    return {ok:status===200,status};
  };
  vm.runInContext(block('let _refreshing=', 'function _resp('),c);
  return c;
}
const settings='/api/setup/connections',me='/api/auth/me',refresh='/api/auth/refresh';

test('Billing opens directly and only a confirmed session expiry returns through staff login', async () => {
  const c=session('billing&next=https://fixture.invalid',[401,401,401,401]);
  assert.equal(c.opened,'billing');
  assert.equal(c.target,'/dashboard?tab=settings&panel=billing');
  await c._req(settings);
  assert.deepEqual(c.calls,[[settings,'GET'],[me,'GET'],[refresh,'POST'],[me,'GET']]);
  assert.deepEqual(c.redirects,['/login?as=staff&next='+encodeURIComponent(c.target)]);
  assert.equal(c.location.href,undefined);
});

test('one endpoint returning 401 does not rotate a healthy session or replay a save',async()=>{
  const c=session('gbp',[401,200]);
  assert.equal((await c._req(settings,{method:'POST'})).status,401);
  assert.deepEqual(c.calls,[[settings,'POST'],[me,'GET']]);
  assert.deepEqual(c.redirects,[]);
  assert.equal(c.location.href,undefined);
});

test('transient session check and refresh failures keep the current page',async()=>{
  for(const statuses of [[401,0],[401,503],[401,401,0],[401,401,503],[401,401,401,502]]){
    const c=session('gbp',statuses);
    await c._req(settings);
    assert.deepEqual(c.redirects,[]);
    assert.equal(c.location.href,undefined);
    assert.equal(vm.runInContext('prefSessionExpired',c),false);
  }
});

test('another tab refreshing during a failed rotation lets this tab retry once',async()=>{
  const c=session('gbp',[401,401,401,200,200]);
  assert.equal((await c._req(settings)).status,200);
  assert.deepEqual(c.redirects,[]);
  assert.equal(c.calls.filter(([path])=>path===settings).length,2);
});

test('parallel expired requests share one refresh and retry at most once',async()=>{
  const c=session('gbp',[401,401,401,200,200,401]);
  const responses=await Promise.all([c._req(settings),c._req('/api/oauth/connections')]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,401]);
  assert.equal(c.calls.filter(([path])=>path===refresh).length,1);
  assert.equal(c.calls.length,6);
  assert.deepEqual(c.redirects,[]);
});
