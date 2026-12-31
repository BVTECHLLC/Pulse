// Run with node --test tests/invoice_flow.test.cjs. No real payments or redirects.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/../app/templates/invoice.html','utf8');
const script=html.split('<script>')[1].split('</script>')[0].replace('{{ invoice_id }}','9');
new vm.Script(script);

function fixture(search=''){
  const invoice={id:9,line_items:[{description:'<b>Visit</b>',quantity:'<img>',unit_price:100,amount:100}],
    status:'sent',total:100,currency:'USD',tax_rate:'<script>',subtotal:100,balance:85,amount_paid:15};
  const options={invoice_id:9,status:'sent',currency:'USD',total:100,balance:85,amount_paid:15,
    options:[],paid:false,staff:false,can_bill:true,can_schedule:true,stripe:true};
  const fields={},calls=[],timers=[],visits=[],redirects=[];
  const field=id=>fields[id]??={replaceChildren(){this.innerHTML=''},querySelectorAll(){return []},focus(){}};
  const ctx=vm.createContext({URL,URLSearchParams,field,calls,timers,visits,redirects,options,invoice,
    document:{getElementById:field},window:{addEventListener(){}},
    location:{search,assign:u=>redirects.push(u)},
    setTimeout:fn=>timers.push(fn),clearTimeout(){},serviceHours:id=>visits.push(id),
    fetch:async(url,opts)=>{
      calls.push(url);
      assert.equal(opts.cache,'no-store');
      assert.equal(opts.redirect,'error');
      return Response.json(url.endsWith('/options')?options:invoice);
    }});
  vm.runInContext(script.slice(0,script.lastIndexOf('load();')),ctx);
  return ctx;
}
test('only the remaining balance is payable, and invoice text is escaped',async()=>{
  const c=fixture();
  c.options.options=[{kind:'link',url:'javascript:void(0)',label:'bad link'}];
  await c.load();
  assert.equal(c.field('billing-home').href,'/portal');
  assert.match(c.field('paybox').innerHTML,/Pay USD 85.00/);
  assert.doesNotMatch(c.field('paybox').innerHTML,/bad link/);
  assert.doesNotMatch(c.field('inv').innerHTML,/<img>|<script>|<b>Visit/);
  assert.match(c.field('inv').innerHTML,/&lt;img&gt;/);
  c.options.staff=true;await c.load();
  assert.equal(c.field('billing-back').href,'/dashboard');
});
test('a return with extra parameters hides all payment links until the server confirms',async()=>{
  const c=fixture('?utm=start&checkout=cancel&checkout=return&source=receipt');
  await c.load();
  assert.match(c.field('paybox').innerHTML,/do not pay again/);
  assert.doesNotMatch(c.field('paybox').innerHTML,/pay-stripe/);
  await c.payStripe(c.field('pay-stripe'));
  assert.equal(c.calls.length,2);
  assert.equal(c.visits.length,0);
  for(const o of [c.options,c.invoice])Object.assign(o,{status:'paid',amount_paid:100,balance:0});
  c.options.paid=true;
  await c.timers.shift()();
  assert.match(c.field('paybox').innerHTML,/Paid in full/);
  assert.match(c.field('paybox').innerHTML,/portal#client-start/);
  assert.deepEqual(c.visits,[9]);
  c.options.staff=true;await c.load();
  assert.doesNotMatch(c.field('paybox').innerHTML,/portal#client-start/);
});
test('changed payment status reloads once and suppresses outdated checkout controls',async()=>{
  const c=fixture();
  c.options.balance=60;c.options.amount_paid=40;
  await c.load();
  assert.equal(c.calls.length,4);
  assert.ok(c.field('payment-error').textContent);
  assert.equal(c.visits.length,0);
  assert.equal(c.field('retry-invoice').hidden,false);
});
test('a late payment response cannot replace a more recent invoice',async()=>{
  const c=fixture();
  const fetch=c.fetch;
  let finish,ready;
  const gate=new Promise(resolve=>ready=resolve);
  c.fetch=async(url,opts)=>{
    if(url.endsWith('/options'))return new Promise(resolve=>{finish=resolve;ready()});
    return fetch(url,opts);
  };
  const pending=c.load();
  await gate;
  const stale=Response.json(c.options);
  c.fetch=fetch;
  c.options.can_bill=c.options.can_schedule=false;
  await c.load();
  finish(stale);await pending;
  assert.match(c.field('paybox').textContent,/administrator/);
  assert.equal(c.visits.length,0);
});
test('checkout requires a successful result and an exact Stripe HTTPS destination',async()=>{
  const address='https://checkout.stripe.com/c/pay/demo#fixture';
  for(const link of ['http://checkout.stripe.com/c/pay/demo','https://checkout.stripe.com.invalid/path',
    'https://name@checkout.stripe.com/test','javascript:alert(1)','https://checkout.stripe.com/']){
    assert.equal(fixture().safePaymentLink(link,true),null);
  }
  for(const [status,ok] of [[409,true],[200,false],[200,true]]){
    const c=fixture();
    await c.load();
    let writes=0;
    c.fetch=async(url,opts)=>{
      writes++;
      assert.equal(opts.method,'POST');
      return Response.json({ok,session_id:'cs_test_demo',url:address},{status});
    };
    const btn=c.field('pay-stripe');
    await Promise.all([c.payStripe(btn),c.payStripe(btn)]);
    assert.equal(writes,1);
    assert.deepEqual(c.redirects,ok&&status===200?[address]:[]);
    if(!c.redirects.length)assert.equal(c.field('retry-invoice').hidden,false);
  }
});
test('delayed settlement survives reopening the invoice without a return flag', async()=>{
  for(const state of ['pending','review']){
    const c=fixture();
    c.options.settlement=state;
    c.options.options=[{kind:'link',url:'https://example.org/pay',label:'Offline'}];
    await c.load();
    assert.match(c.field('paybox').innerHTML,/do not pay again/);
    assert.doesNotMatch(c.field('paybox').innerHTML,/pay-stripe|example.org/);
    assert.equal(c.visits.length,0);
    if(state==='review')assert.equal(c.field('retry-invoice').hidden,false);
  }
});
test('failed delayed checkout offers a fresh review without sending payment',async()=>{
  const c=fixture('?checkout=return');
  c.options.settlement='failed';
  await c.load();
  assert.match(c.field('paybox').innerHTML,/did not go through/);
  assert.match(c.field('paybox').innerHTML,/href="\/invoice\/9"/);
  assert.equal(c.timers.length,0);
  assert.equal(c.calls.length,2);
});
