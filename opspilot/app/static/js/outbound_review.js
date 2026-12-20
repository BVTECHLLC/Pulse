// Business listings and observer permissions never share a form or a recipient set.
const endpoint = '/api/campaigns/outbound/review';
const guardMessages = {
  mailbox_restricted: 'Microsoft reported a sending restriction. Outreach is paused for 48 hours. Check Restricted entities before resuming.',
  missing_history: 'Mailbox history has not been verified.',
  incomplete_history: 'Mailbox history is incomplete.',
  stale_history: 'Mailbox history needs a fresh check.',
  history_unavailable: 'Mailbox history is unavailable.',
  send_spacing: 'The minimum interval between messages is still in effect.',
  daily_limit: 'The daily limit has been reached.'
};

function add(parent, tag, value, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value) node.textContent = value;
  parent.append(node);
  return node;
}

function button(parent, label, action) {
  const node = add(parent, 'button', label, 'btn sm ghost');
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function source(parent, href) {
  let url;
  try { url = new URL(href); } catch { return; }
  if (url.protocol !== 'https:' || url.username || url.password) return;
  const link = add(parent, 'a', url.hostname + url.pathname + ' ↗');
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.color = '#9de3ff';
}

function business(root, data, load, post) {
  const {rows, more, offset, page_size: size} = data.business;
  add(root, 'p', 'These businesses need owner review. A public mailbox alone does not grant permission to contact it.');
  add(root, 'p', 'Verify each source and choose a basis below. This saves one CRM decision and changes Review to New. Only tagged records with New, Lead, Prospect or Approved status can pass the remaining mailbox checks.', 'muted');
  const guard = data.guard;
  const status = guard.ready ? 'Mailbox history check passed.' : guardMessages[guard.reason] || 'Mailbox check unavailable.';
  add(root, 'p', status + (guard.checked_at ? ' Last checked ' + new Date(guard.checked_at).toLocaleString() + '.' : ''), 'muted');
  if (!rows.length) add(root, 'p', offset ? 'No more records. Return to the previous page.' :
    'No businesses are waiting for review. Verified listings with a contact page and local business evidence will appear here after collection.');
  else add(root, 'h3', 'Ranked by fit · ' + (offset + 1) + '–' + (offset + rows.length));
  const list = add(root, 'div');
  list.style.cssText = 'display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr))';
  for (const r of rows) {
    const item = add(list, 'article', '', 'ac-ch');
    const title = add(item, 'div', '', 'flex');
    add(title, 'strong', r.company);
    add(title, 'span', 'Fit ' + r.score + '/100', 'pill');
    add(item, 'p', [r.market, r.industry, 'CRM #' + r.id].filter(Boolean).join(' · '), 'muted');
    add(item, 'div', r.email);
    source(item, r.source_url);
    const details = add(item, 'details');
    details.style.marginTop = '10px';
    add(details, 'summary', 'Why it matched').style.cursor = 'pointer';
    const reasons = add(details, 'ul');
    for (const reason of [...r.reasons, r.size].filter(Boolean)) add(reasons, 'li', reason);
    add(item, 'small', [r.provider, r.date].filter(Boolean).join(' · '), 'muted');
    const action = add(item, 'details');
    action.style.marginTop = '10px';
    add(action, 'summary', 'Review this CRM record').style.cursor = 'pointer';
    const form = add(action, 'form');
    const basis = add(add(form, 'label', 'Basis for business contact'), 'select');
    basis.required = true;
    basis.style.cssText = 'width:100%;padding:8px;background:#0c1430;color:inherit;border:1px solid var(--line)';
    basis.add(new Option('Choose a basis', ''));
    basis.add(new Option('Owner approval for outreach', 'outreach:approved'));
    basis.add(new Option('Documented email opt-in', 'email:opt_in'));
    const explanation = add(form, 'p', '', 'muted');
    const row = add(form, 'label', '', 'flex');
    row.style.cssText = 'margin:12px 0;align-items:flex-start;flex-wrap:nowrap';
    const verified = add(row, 'input');
    verified.type = 'checkbox';
    verified.style.width = 'auto';
    verified.required = true;
    add(row, 'span', 'I checked the company, public mailbox and selected basis. I understand enabled campaigns may contact this business later.');
    basis.onchange = () => {
      verified.checked = false;
      explanation.textContent = !basis.value ? '' : basis.value === 'email:opt_in'
        ? 'Use email:opt_in only when you hold evidence that this business requested email.'
        : 'The outreach:approved tag records your decision. It makes no claim of recipient consent.';
    };
    const save = add(form, 'button', 'Save one CRM decision', 'btn sm');
    save.type = 'submit';
    const result = add(form, 'p');
    result.setAttribute('role', 'status');
    form.onsubmit = async e => {
      e.preventDefault();
      if (save.disabled || !confirm('Move ' + r.company + ' to New with ' + basis.value + '? This can make the business eligible for later outreach.')) return;
      save.disabled = true;
      try {
        const response = await post(endpoint + '/business/' + r.id, {
          revision: r.revision, basis: basis.value, verified: verified.checked
        });
        const decision = await response.json();
        if (response.ok && decision.ok) {
          action.replaceChildren();
          action.open = true;
          add(action, 'summary', 'Saved in CRM · New · ' + decision.basis);
          return;
        }
        result.textContent = typeof decision.detail === 'string' ? decision.detail : 'Refresh to review the current record.';
      } catch {
        result.textContent = 'Decision unconfirmed. Refresh before trying again.';
      }
    };
  }
  const controls = add(root, 'p', '', 'flex');
  if (offset) button(controls, 'Previous', () => load(Math.max(0, offset - size)));
  if (more) button(controls, 'Next', () => load(offset + size));
}

function observers(root, records, post) {
  add(root, 'p', 'Only independent organizations that requested public trial observation invitations belong here. This directory is separate from the business CRM.');
  const draft = add(root, 'details', '', 'ac-ch');
  add(draft, 'summary', 'Preview the invitation draft').style.cursor = 'pointer';
  add(draft, 'p', records.subject);
  add(draft, 'div', records.body, 'muted').style.whiteSpace = 'pre-wrap';
  if (records.status === 'unavailable') {
    add(root, 'p', 'The permission directory is unavailable. Refresh before making changes.');
    return;
  }
  const editor = add(root, 'details');
  editor.style.marginTop = '16px';
  add(editor, 'summary', 'Record an existing opt-in').style.cursor = 'pointer';
  add(editor, 'p', 'Use the organization’s public role inbox and a receipt ID. Leave out personal names, case details and correspondence.', 'muted');
  const form = add(editor, 'form');
  form.autocomplete = 'off';
  const fields = add(form, 'div', '', 'grid2');
  function field(place, label, name, type, max) {
    const input = add(add(place, 'label', label), 'input');
    input.name = name;
    input.type = type;
    input.required = true;
    if (max) input.maxLength = max;
    return input;
  }
  field(fields, 'Organization', 'organization', 'text', 120).minLength = 2;
  field(fields, 'Public role mailbox', 'email', 'email', 320);
  field(fields, 'Official contact page', 'source_url', 'url', 500).placeholder = 'https://organization.org/contact';
  field(fields, 'Date of opt-in', 'consent_date', 'date').max = new Date().toISOString().slice(0, 10);
  const ref = field(fields, 'Receipt ID', 'consent_ref', 'text', 64);
  ref.pattern = '[A-Za-z0-9_\\-]{4,64}';
  ref.title = 'Use 4 to 64 letters, digits, underscores or hyphens.';
  for (const [name, label] of [
    ['opted_in', 'The organization explicitly requested public trial observation invitations.'],
    ['independent_organization', 'I verified the organization is independent and has no role in the proceedings.'],
    ['public_channel_verified', 'I verified this mailbox on the organization’s official website.']
  ]) {
    const row = add(form, 'label', '', 'flex');
    row.style.cssText = 'margin:12px 0;align-items:flex-start;flex-wrap:nowrap';
    const box = add(row, 'input');
    box.name = name;
    box.type = 'checkbox';
    box.required = true;
    box.style.width = 'auto';
    add(row, 'span', label);
  }
  add(form, 'button', 'Record permission', 'btn sm').type = 'submit';
  form.addEventListener('submit', e => {
    e.preventDefault();
    const payload = {scope: 'public_trial_observation'};
    for (const el of form.elements) {
      if (el.name) payload[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
    }
    update(payload, false);
  });

  const remove = add(root, 'details');
  remove.style.marginTop = '12px';
  add(remove, 'summary', 'Revoke by mailbox').style.cursor = 'pointer';
  const revoke = add(remove, 'form', '', 'flex');
  revoke.autocomplete = 'off';
  const mailbox = field(revoke, 'Organization mailbox', 'email', 'email', 320);
  add(revoke, 'button', 'Revoke permission', 'btn sm ghost').type = 'submit';
  revoke.addEventListener('submit', e => {
    e.preventDefault();
    update({email: mailbox.value.trim()}, true);
  });
  const msg = add(root, 'p');
  msg.setAttribute('role', 'status');
  const list = add(root, 'div');
  function show(data) {
    list.replaceChildren();
    if (data.status === 'unavailable') {
      editor.hidden = remove.hidden = true;
      add(list, 'p', 'The directory could not be reloaded. Refresh to check permissions.');
      return;
    }
    add(list, 'h3', 'Recorded permissions · ' + data.organizations.length);
    if (!data.organizations.length) add(list, 'p', 'No verified opt-ins yet. Record permission only after the organization explicitly requests these invitations.', 'muted');
    if (data.excluded_count) add(list, 'p', data.excluded_count + ' records excluded by validation or opt-out checks.', 'muted');
    for (const org of data.organizations) {
      const card = add(list, 'article', '', 'ac-ch');
      card.style.marginBottom = '8px';
      add(card, 'strong', org.organization);
      add(card, 'div', org.email);
      source(card, org.source_url);
      add(card, 'p', org.reason + ' ' + org.consent_date + ' · Receipt ' + org.consent_ref, 'muted');
      button(card, 'Revoke permission', () => update({email: org.email}, true));
    }
  }
  async function update(payload, deleting) {
    if (root.getAttribute('aria-busy') === 'true') return;
    if (deleting && !confirm('Revoke observation permission for ' + payload.email + '?')) return;
    root.setAttribute('aria-busy', 'true');
    msg.textContent = 'Saving permission…';
    try {
      const response = await post(endpoint + '/observers' + (deleting ? '/revoke' : ''), payload);
      const data = await response.json();
      if (!response.ok || !data.review_only) {
        msg.textContent = typeof data.detail === 'string' ? data.detail : 'Check the permission details and try again.';
        return;
      }
      form.reset();
      revoke.reset();
      editor.open = remove.open = false;
      msg.textContent = deleting ? 'Permission revoked.' : 'Permission recorded for review.';
      show(data);
    } catch {
      msg.textContent = 'Save unconfirmed. Refresh to verify the directory before retrying.';
    } finally {
      root.setAttribute('aria-busy', 'false');
    }
  }
  show(records);
}

export function mount(panel, api, post) {
  panel.style.overflowWrap = 'anywhere';
  panel.replaceChildren();
  const heading = add(panel, 'div', '', 'flex');
  add(heading, 'h2', 'Outreach review').style.margin = '0';
  add(heading, 'span', 'No email is sent here', 'pill');
  const controls = add(panel, 'p', '', 'flex');
  const businessView = add(panel, 'div');
  const observerView = add(panel, 'div');
  const businesses = button(controls, 'Business prospects', () => select(false));
  const civic = button(controls, 'Court observers', () => select(true));
  const refresh = button(controls, 'Refresh', () => load(0));
  const msg = add(panel, 'div', '', 'muted');
  msg.setAttribute('role', 'status');
  function select(observing) {
    businesses.classList.toggle('ghost', observing);
    civic.classList.toggle('ghost', !observing);
    businesses.setAttribute('aria-pressed', String(!observing));
    civic.setAttribute('aria-pressed', String(observing));
    businessView.hidden = observing;
    observerView.hidden = !observing;
  }
  async function load(offset, pageOnly = false) {
    if (refresh.disabled || observerView.getAttribute('aria-busy') === 'true') return;
    refresh.disabled = true;
    businessView.replaceChildren();
    if (!pageOnly) observerView.replaceChildren();
    msg.textContent = 'Checking review records…';
    try {
      const result = await api(endpoint + '?offset=' + offset);
      if (!panel.isConnected) return;
      if (!result?.review_only) throw new Error();
      business(businessView, result, next => load(next, true), post);
      if (!pageOnly) observers(observerView, result.observers, post);
      msg.textContent = '';
      if (pageOnly) businesses.focus();
    } catch {
      msg.textContent = 'Review unavailable. Check your owner session and refresh.';
    } finally {
      refresh.disabled = false;
    }
  }
  select(false);
  load(0);
}
