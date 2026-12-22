// Section navigation is local to this page. It never stores client or user data.
(() => {
  'use strict';
  const by=id=>document.getElementById(id);
  const nav=by('bv-panel'), toggle=by('bv-open'), filter=by('bv-filter'), title=by('bv-title');
  const links=Array.from(nav.querySelectorAll('[data-tab]'));
  const groups=Array.from(nav.querySelectorAll('[data-workgroup]'));
  const shortcuts=Array.from(document.querySelectorAll('#bv-shortcuts [data-work]'));
  function search(){
    const term=filter.value.toLowerCase().trim();
    let count=0;
    for(const a of links){
      const t=[a.textContent,a.dataset.keywords,a.dataset.tab,a.closest('[data-workgroup]').dataset.workgroup].join(' ').toLowerCase();
      a.hidden=!term.split(/\s+/).every(part=>t.includes(part));
      if(!a.hidden)count++;
    }
    for(const group of groups)group.hidden=!group.querySelector('a:not([hidden])');
    by('bv-count').textContent=count?(count+' '+(count===1?'section':'sections')):'No matches. Try a shorter name.';
  }
  let expanded=window.matchMedia('(min-width: 1000px)').matches;
  function show(visible,focus=false){
    nav.hidden=!visible;toggle.setAttribute('aria-expanded',String(visible));
    filter.value='';search();if(visible&&focus)filter.focus({preventScroll:true});
  }
  toggle.addEventListener('click',()=>{expanded=nav.hidden;show(expanded,expanded)});
  nav.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();expanded=false;show(false);toggle.focus()}
    if(e.target===filter&&e.key==='Enter'){e.preventDefault();links.find(a=>!a.hidden)?.click()}
  });
  filter.addEventListener('input',search);
  for(const a of links){
    a.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();a.click()}});
  }
  for(const a of shortcuts)a.addEventListener('click',()=>{
    const target=links.find(t=>t.dataset.tab===a.dataset.work);
    if(target&&!target.classList.contains('hidden')&&target.style.display!=='none')target.click();
  });
  document.addEventListener('click',e=>{
    if(!nav.hidden&&!by('bv-work').contains(e.target)&&!window.matchMedia('(min-width: 1000px)').matches){expanded=false;show(false)}
  });
  function matchTab(name,move){
    const old=links.find(a=>a.dataset.tab===name);
    if(!old)return;
    for(const n of [...links,...shortcuts]){
      if((n.dataset.work||n.dataset.tab)===name)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')
    }
    const tag=document.createElement('span');tag.textContent=old.closest('[data-workgroup]').dataset.workgroup;
    title.replaceChildren(tag,document.createTextNode(old.textContent.trim()));
    if(move&&!window.matchMedia('(min-width: 1000px)').matches)expanded=false;
    show(expanded);
    if(move){
      title.focus({preventScroll:true});
      const y=by('bv-work').getBoundingClientRect().top;
      if(y<0)by('bv-work').scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  window.bvMatchTab=name=>matchTab(name,true);
  matchTab(links.find(x=>x.classList.contains('active'))?.dataset.tab||'overview',false);
  // Scroll wide tables independently without pinching the rest of the dashboard.
  for(const t of document.querySelectorAll('section .card table')){
    if(t.parentElement.matches('.bv-scroll,[style*="overflow"]')||t.parentElement.closest('table'))continue;
    const wrap=document.createElement('div');wrap.className='bv-scroll';
    t.before(wrap);wrap.appendChild(t);
  }
})();

// Load the owner review panel only while Outreach is open. The API checks RBAC.
(() => {
  const area = document.getElementById('outreach');
  if (!area) return;
  const source = new URL('outreach_board.js', document.currentScript.src);
  source.search = new URL(document.currentScript.src).search;
  source.searchParams.set('research','6');
  let panel;
  function changed() {
    panel?.remove();
    panel = null;
    if (area.classList.contains('hidden') || typeof prefUser === 'undefined' || prefUser !== 'owner') return;
    const node = panel = document.createElement('div');
    node.className = 'obx';
    node.style.marginBottom = '16px';
    node.textContent = 'Loading outreach review…';
    area.prepend(node);
    import(source.href).then(module => {
      if (node.isConnected) module.mount(node, api, post);
    }).catch(() => { node.textContent = 'Review unavailable. Reopen Outreach to retry.'; });
  }
  new MutationObserver(changed).observe(area, {attributes: true, attributeFilter: ['class']});
  changed();
})();

// Wait for the requested connection tile. Query parameters never prove a grant.
(() => {
  const params=typeof prefQuery==='undefined'?new URLSearchParams(location.search):prefQuery;
  const panel=params.get('panel');
  if(params.get('tab')!=='settings'||!['gbp','gbp_personal'].includes(panel))return;
  const grid=document.getElementById('cc-grid');
  if(!grid)return;
  const hints=new Map([
    ['missing_refresh_token','Google did not provide offline access. Reconnect and grant ongoing access.'],
    ['insufficient_scope','Reconnect and allow Google Business Profile management.'],
    ['app_changed','The publishing app changed. Start a new connection.'],
    ['save_failed','The connection could not be saved. Check its status before reconnecting.'],
    ['state_expired','This sign-in expired. Start a new connection.'],
    ['access_denied','Check that the account can manage the listing and use this Google app.'],
    ['invalid_client','Verify the client ID and secret belong to the same Google web app.'],
    ['invalid_grant','Start a fresh authorization from this listing.'],
    ['redirect_uri_mismatch','Copy the callback address below to the Google web app.']
  ]);
  const provider='google_'+panel;
  const error=params.get('oauth_provider')===provider&&params.get('oauth_error');
  const message=error?(hints.get(error)||'Google authorization failed. Check the app configuration and try again.'):
    params.get('oauth_connected')===provider?'Back from Google. Verify the connection below and choose your location.':
    'Listing managers can schedule directly in Google. Weekly posting from Pulse also requires approved Business Profile API access.';
  let focused=false;
  function show(){
    const card=grid.querySelector('[data-cc="'+panel+'"]')?.closest('.card');
    if(!card||card.querySelector('[data-google-return]'))return;
    const note=document.createElement('p');
    note.dataset.googleReturn=panel;
    note.setAttribute('role','status');
    note.tabIndex=-1;
    note.textContent=message+' ';
    const link=document.createElement('a');
    link.href='https://business.google.com/';
    link.textContent='Open Business Profile Manager ↗';
    link.target='_blank';link.rel='noopener noreferrer';
    note.append(link);card.prepend(note);
    if(!focused)requestAnimationFrame(()=>{
      if(focused||!note.isConnected||!card.getClientRects().length)return;
      focused=true;
      note.focus({preventScroll:true});
      note.scrollIntoView({block:'center'});
    });
  }
  new MutationObserver(show).observe(grid,{childList:true});
  show();
})();
