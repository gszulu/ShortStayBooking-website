// Admin console (slides 55, 56, 84, 85): moderation queues, bookings & disputes, content, settings, audit — role-gated.
import { esc, ic, $, $$, fmtDate, tzs, usd, toast, sheet } from './ui.js';
import { issuePropertyNumber, unitNumber, releasePayout, cancelBooking, audit, normName } from './engine.js';
import { content } from './public.js';

const ROLES = { super: 'Super admin', operations: 'Operations', finance: 'Finance', trust: 'Trust & safety', support: 'Support agent', content: 'Content editor' };
const CAN = {
  listing: ['super', 'operations'], rename: ['super', 'operations'], kyc: ['super', 'trust'], claim: ['super', 'finance'], review: ['super', 'trust'],
  payout: ['super', 'finance'], refund: ['super', 'finance'], cancel: ['super', 'operations'], content: ['super', 'content'], settings: ['super'], pii: ['super', 'operations', 'finance', 'trust', 'support'],
};
const can = (S, a) => CAN[a].includes(S.me.adminRole);
const NAV = [['admin', 'badge', 'Moderation desk'], ['admin-bookings', 'book', 'Bookings & disputes'], ['admin-content', 'tag', 'Homepage & deals'], ['admin-settings', 'gear', 'Platform config'], ['admin-audit', 'lock', 'Audit log']];
const city3 = (c) => ({ 'Dar es Salaam': 'DAR', Zanzibar: 'ZNZ', Arusha: 'ARK', Moshi: 'MOS' })[c] || (c || 'TZA').slice(0, 3).toUpperCase();
const actor = (S) => 'admin:' + S.me.adminRole;

function layout(ctx, cur, body) {
  const S = ctx.S;
  return `<style>.al{display:grid;grid-template-columns:230px minmax(0,1fr);gap:24px}.an{position:sticky;top:84px;align-self:start;display:flex;flex-direction:column;gap:2px}.an a{display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;text-decoration:none;font:600 14px Inter;color:var(--ink2)}.an a.on{background:var(--night);color:#fff}.an a:hover:not(.on){background:var(--mist)}@media(max-width:860px){.al{grid-template-columns:1fr}.an{position:static;flex-direction:row;overflow-x:auto}.an a{flex:none}}</style>
  <div class="wrap sec" style="padding-top:20px"><div class="card pad16 row between" style="margin-bottom:20px"><div class="row"><span class="lab">Signed in as</span><select id="role" style="width:auto;min-height:40px">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${S.me.adminRole === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="xs muted">Firebase custom claim: adminRole=${esc(S.me.adminRole)}</span></div><div class="row"><span class="lab">View as</span><a class="btn g sm" href="#host">${ic('eye')}Inspect host mode</a><a class="btn g sm" href="#home">${ic('eye')}Inspect guest mode</a></div></div>
  <div class="al"><nav class="an" aria-label="Admin">${NAV.map(([h, i, l]) => `<a href="#${h}" class="${cur === h ? 'on' : ''}">${ic(i)}${l}</a>`).join('')}</nav><section class="stack24">${body}</section></div></div>`;
}
const deny = (what) => `<div class="card pad16 row" style="background:var(--mist);border:0;box-shadow:none">${ic('lock')}<span class="small">Your role can’t ${what}. Switch role above to try another permission set.</span></div>`;

export function queue(ctx) {
  const S = ctx.S; const pend = (k) => S.applications.filter((a) => a.kind === k && a.status === 'pending');
  const held = S.bookings.filter((b) => b.status === 'confirmed' && b.payment.escrow === 'held');
  const q = [['kyc', 'Host KYC applications', 'People applying to become hosts', 'badge'], ['listing', 'Listing moderation', 'Properties waiting to go live', 'home'], ['rename', 'Name-change requests', 'Unique names, admin-approved', 'tag'], ['claim', 'Damage claims', 'Settle from held funds or dismiss', 'shield'], ['review', 'Reported reviews', 'Keep or remove', 'flag']];
  return layout(ctx, 'admin', `<div><h1 style="font-size:32px">Moderation desk</h1><p class="muted">Queues, plus payouts held in escrow. Every action is written to the audit log.</p></div>
  <div class="grid g4">${[...q.map(([k, l, , i]) => [l, pend(k).length, i]), ['Payouts in escrow', held.length, 'wallet']].map(([l, n, i]) => `<div class="card pad16"><div class="row between"><span class="lab">${l}</span>${ic(i)}</div><div class="kpi" style="margin-top:6px">${n}</div></div>`).join('')}</div>
  ${q.map(([k, l, sub]) => `<div class="card pad stack"><div><h3>${l}</h3><p class="xs muted">${sub}</p></div>${!can(S, k) ? deny('act on ' + l.toLowerCase()) : ''}${pend(k).length ? pend(k).map((a) => item(ctx, a, can(S, k))).join('') : '<p class="small muted">Queue empty.</p>'}</div>`).join('')}
  <div class="card pad stack"><h3>Payouts owed to hosts</h3><p class="xs muted">Released automatically at check-in; finance can force one through.</p>${!can(S, 'payout') ? deny('move money') : ''}<div class="scroll"><table class="tstack"><thead><tr><th>Booking</th><th>Host / property</th><th>Check-in</th><th class="n">Amount due</th><th></th></tr></thead><tbody>${held.map((b) => { const p = S.properties.find((x) => x.id === b.propertyId); return `<tr><td>${esc(b.ref)}</td><td>${esc(p.hostId)} · ${esc(p.number)}</td><td>${fmtDate(b.checkIn)}</td><td class="n"><b>${tzs(b.hostNetTZS)}</b></td><td><button class="btn d sm" data-release="${esc(b.ref)}" ${can(S, 'payout') ? '' : 'disabled'}>Release funds</button></td></tr>`; }).join('')}</tbody></table></div></div>`);
}
function item(ctx, a, ok) {
  const d = a.data, dis = ok ? '' : 'disabled';
  const body = a.kind === 'listing' ? `<div class="small">${esc(d.type)} · ${esc(d.area || '')}, ${esc(d.city)} · ${usd(d.price)}/night · sleeps ${d.guests} · ${d.bedrooms} bedroom(s) · ${d.bathrooms} bath · <b class="${d.photos < 10 ? 'err' : 'ok'}">${d.photos} photos</b></div>`
    : a.kind === 'kyc' ? `<div class="small">BRELA ${esc(d.brela)} · TIN ${esc(d.tin)} · ${esc(d.phone)}<br><span class="muted">Proof: ${esc(d.docs)}</span></div>`
      : a.kind === 'claim' ? `<div class="small">Booking ${esc(d.ref)} · claimed ${tzs(d.amountTZS)} · ${esc(d.evidence)}</div>`
        : a.kind === 'rename' ? `<div class="small">“${esc(d.from)}” → “${esc(d.name)}”</div>` : `<div class="small">${esc(ctx.S.reviews[d.idx]?.liked || '')} / ${esc(ctx.S.reviews[d.idx]?.disliked || '')}</div>`;
  const [yes, no] = { listing: ['Approve & publish', 'Deny'], kyc: ['Approve (grant claim)', 'Reject'], claim: ['Approve (settle hold)', 'Dismiss claim'], rename: ['Approve name', 'Reject'], review: ['Remove review', 'Keep review'] }[a.kind];
  const block = a.kind === 'listing' && d.photos < 10;
  return `<div class="card pad16 row between" style="box-shadow:none"><div class="stack" style="gap:4px;flex:1 1 320px"><div class="row"><b>${esc(d.name)}</b><span class="badge">${esc(a.id)}</span><span class="xs muted">${esc(a.hostName)} · ${esc(a.hostType)} · submitted ${fmtDate(a.submitted)}</span></div>${body}${block ? '<div class="xs err">10 photos are needed before a listing goes live.</div>' : ''}</div>
   <div class="row">${a.kind === 'listing' ? `<button class="btn g sm" data-prev="${a.id}">${ic('eye')}Preview</button>` : ''}<button class="btn d sm" data-yes="${a.id}" ${dis} ${block ? 'disabled' : ''}>${yes}</button><button class="btn g sm" data-no="${a.id}" ${dis}>${no}</button></div></div>`;
}

const BQ = { q: '' };
export function bookings(ctx) {
  const S = ctx.S; const pii = can(S, 'pii');
  const rows = S.bookings.filter((b) => !BQ.q || normName(b.ref + b.guest.name + b.propertyId).includes(normName(BQ.q)));
  const gmv = S.bookings.filter((b) => b.status === 'confirmed').reduce((s, b) => s + b.totalTZS, 0); const take = S.bookings.filter((b) => b.status === 'confirmed').reduce((s, b) => s + b.commissionTZS, 0);
  return layout(ctx, 'admin-bookings', `<h1 style="font-size:32px">Bookings & disputes</h1>
  <div class="grid g4">${[['Bookings', S.bookings.length], ['GMV (nTZS)', tzs(gmv)], ['Commission', tzs(take)], ['Take rate', gmv ? (take / gmv * 100).toFixed(1) + '%' : '—']].map(([l, v]) => `<div class="card pad16"><div class="lab">${l}</div><div class="kpi" style="font-size:${String(v).length > 6 ? 20 : 28}px;margin-top:6px">${v}</div></div>`).join('')}</div>
  <label class="f"><span>Search any booking</span><input id="bq" value="${esc(BQ.q)}" placeholder="Reference, guest or property"></label>
  <div class="card scroll"><table class="tstack"><thead><tr><th>Ref</th><th>Guest</th><th>Property</th><th>Dates</th><th class="n">Total</th><th>Escrow</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((b) => `<tr><td><b>${esc(b.ref)}</b></td><td>${pii ? esc(b.guest.name) + `<div class="xs muted">${esc(b.guest.phone || '')}</div>` : '<span class="muted">Hidden for your role</span>'}</td><td>${esc(S.properties.find((p) => p.id === b.propertyId)?.number)}</td><td>${fmtDate(b.checkIn)} → ${fmtDate(b.checkOut)}</td><td class="n">${tzs(b.totalTZS)}</td><td>${esc(b.payment.escrow)}</td><td>${esc(b.status)}</td><td>${b.status === 'confirmed' ? `<button class="btn g sm" data-acancel="${esc(b.ref)}" ${can(S, 'cancel') ? '' : 'disabled'}>Cancel & refund</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
  <div class="card pad stack"><h3>Payment reconciliation</h3><p class="small muted">Every booking pairs an nTZS escrow transaction (Neda Labs) with a Selcom payout. Mismatches appear here.</p><div class="row"><span class="badge gr">${ic('check')}${S.bookings.length} collections matched</span><span class="badge gr">${ic('check')}${S.payouts.length} payouts matched</span><span class="badge">0 mismatches</span></div></div>`);
}

export function content_(ctx) {
  const S = ctx.S, C = content(S); const ok = can(S, 'content');
  return layout(ctx, 'admin-content', `<h1 style="font-size:32px">Homepage & deals</h1>${ok ? '' : deny('edit homepage content')}
  <div class="card pad stack16"><h3>Offers</h3>${C.offers.map((o, i) => `<div class="grid g3" style="gap:8px"><input data-of="${i}.title" value="${esc(o.title)}" ${ok ? '' : 'disabled'} aria-label="Offer title"><input data-of="${i}.text" value="${esc(o.text)}" ${ok ? '' : 'disabled'} aria-label="Offer text"><select data-of="${i}.dest" ${ok ? '' : 'disabled'}>${['Dar es Salaam', 'Zanzibar', 'Arusha', 'Moshi'].map((c) => `<option ${o.dest === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>`).join('')}</div>
  <div class="card pad stack16"><h3>Deals for the weekend</h3><p class="xs muted">Featured on the homepage with was/now prices (launch deals and promotions).</p><div class="grid g3" style="gap:8px">${S.properties.map((p) => `<label class="row small" style="gap:8px"><input type="checkbox" data-wk="${esc(p.id)}" ${C.weekend.includes(p.id) ? 'checked' : ''} ${ok ? '' : 'disabled'} style="width:20px;min-height:20px">${esc(p.name)}</label>`).join('')}</div></div>
  <div class="card pad stack16"><h3>Unique stays</h3><div class="grid g3" style="gap:8px">${S.properties.map((p) => `<label class="row small" style="gap:8px"><input type="checkbox" data-un="${esc(p.id)}" ${C.unique.includes(p.id) ? 'checked' : ''} ${ok ? '' : 'disabled'} style="width:20px;min-height:20px">${esc(p.name)}</label>`).join('')}</div></div>`);
}
export { content_ as content };

export function settings(ctx) {
  const S = ctx.S, c = S.config; const ok = can(S, 'settings');
  return layout(ctx, 'admin-settings', `<h1 style="font-size:32px">Platform config</h1>${ok ? '' : deny('change commission, taxes or currency')}
  <form id="cfg" class="card pad stack16" style="max-width:640px"><label class="f"><span>Standard marketplace commission (%)</span><input name="commissionPct" type="number" min="1" max="9" step="0.5" value="${c.commissionPct}" ${ok ? '' : 'disabled'}><small class="xs muted">Single digit by policy (1–9%). Applies to new bookings.</small></label>
   <label class="f"><span>FX rate (TZS per US$)</span><input name="fx" type="number" min="1000" max="5000" value="${c.fx}" ${ok ? '' : 'disabled'}></label>
   <label class="f"><span>City tax (US$ per person per night)</span><input name="cityTaxUSD" type="number" step="0.1" min="0" value="${c.cityTaxUSD}" ${ok ? '' : 'disabled'}></label>
   <label class="f"><span>Member price discount (%)</span><input name="memberPct" type="number" min="0" max="30" value="${c.memberPct}" ${ok ? '' : 'disabled'}></label>
   <label class="f"><span>Payment hold (minutes)</span><input value="${c.holdMinutes}" disabled><small class="xs muted">Fixed at 14 minutes to match the mobile-money prompt window.</small></label>
   <button class="btn p" ${ok ? '' : 'disabled'}>Save configuration settings</button></form>
  <div class="card pad stack"><h3>Roles</h3><div class="scroll"><table class="tstack"><thead><tr><th>Role</th><th>Can</th><th>Cannot</th></tr></thead><tbody>${[['Super admin', 'Everything, including roles and commission', 'Skip the audit log'], ['Operations', 'Approve listings, manage bookings, rebook guests', 'Change payouts or fees'], ['Finance', 'Reconcile collections, run Selcom payouts, refunds', 'Edit listings or reviews'], ['Trust & safety', 'KYC checks, suspend users, moderate reviews', 'Move money'], ['Support agent', 'View bookings, reply to tickets, request refunds', 'Approve refunds alone'], ['Content editor', 'Homepage offers, destinations, vibes, banners', 'See guest personal data']].map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`);
}

export function auditLog(ctx) {
  const S = ctx.S;
  return layout(ctx, 'admin-audit', `<h1 style="font-size:32px">Audit log</h1><p class="muted small">Append-only. Every admin action, with who, what and when.</p><div class="card scroll"><table class="tstack"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead><tbody>${S.audit.map((a) => `<tr><td>${new Date(a.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(a.actor)}</td><td>${esc(a.action)}</td><td>${esc(a.target)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No actions yet. Approve something on the moderation desk.</td></tr>'}</tbody></table></div>`);
}

function approveListing(ctx, a) {
  const S = ctx.S, d = a.data; const c3 = city3(d.city); const number = issuePropertyNumber(S, c3);
  const id = normName(d.name).slice(0, 40) + '-' + number.slice(-3);
  const vibe = d.city === 'Zanzibar' ? 'beach' : d.city === 'Arusha' || d.city === 'Moshi' ? 'safari' : 'city';
  const beds = (d.bedrooms_list || d.bedroomsArr || []);
  S.properties.push({ id, name: d.name, number, type: d.type || 'Apartment', city: d.city, region: d.city, area: d.area || d.city, address: [d.street, d.city, d.postcode].filter(Boolean).join(', ') || `${d.area}, ${d.city}`, lat: d.lat ?? -6.77, lng: d.lng ?? 39.27, quality: 3, seedScore: 0, seedCount: 0, vibe, palette: S.properties.length % 9, status: 'open', currency: 'USD', groupPricing: d.group ?? true, singlePct: d.single ?? 10, weeklyPct: d.weekly === false ? 0 : d.weeklyPct ?? 10, monthlyPct: 20, memberPrices: true, maxNights: d.long === 'no' ? 30 : d.maxNights || 90,
    childPolicy: [{ from: 0, to: 2, type: 'free' }, { from: 3, to: 17, type: 'free' }], instant: d.instant !== 'request', languages: d.langs || ['Swahili', 'English'], hostId: 'h-vsg', checkIn: d.ci || ['14:00', '20:00'], checkOut: d.co || ['08:00', '11:00'], smoking: !!d.smoking, pets: d.pets === 'yes' || d.pets === 'request', parties: !!d.parties,
    ratePlans: [{ id: 'flex', name: `Flexible – ${d.cancel || 5} days`, type: 'standard', freeCancelDays: d.cancel || 5, payNow: true, meals: d.breakfast === 'yes' ? 'Breakfast included' : 'Room only' }].concat(d.nonref === false ? [] : [{ id: 'nr', name: 'Non-refundable', type: 'nonref', discount: d.nonrefPct || 10, payNow: true, meals: d.breakfast === 'yes' ? 'Breakfast included' : 'Room only' }]),
    highlights: (d.amen || []).slice(0, 3).concat(d.parking === 'free' ? ['Free parking'] : []).slice(0, 3).concat(['New on ShortStay']), facilities: { General: (d.amen || ['Free WiFi']).length ? d.amen || ['Free WiFi'] : ['Free WiFi'], 'Parking and transport': d.parking === 'no' ? [] : [d.parking === 'free' ? 'Free private parking' : 'Paid parking'] },
    about: d.about || `${d.name} — a ${String(d.type || 'apartment').toLowerCase()} in ${d.area}, ${d.city}.`, neighbourhood: d.hood || '', host: d.hostTxt || a.hostName, openSince: fmtDate(ctx.today, { month: 'long', year: 'numeric' }), built: '—', hostOnSite: false, keyCollection: 'Details sent after booking.', availableFrom: d.start === 'date' ? d.startDate : undefined,
    launchDeal: { on: d.launch !== false, pct: 20, left: 3, until: ctx.E.addDays(ctx.today, 90) }, payout: { method: { ntzs: 'nTZS wallet', mm: 'Mobile money · Selcom', bank: 'Bank · Selcom' }[d.payout] || 'nTZS wallet', acct: d.payNo },
    rooms: [{ id: id + '-u1', code: 'U1', name: d.type === 'Hotel' ? 'Standard Room' : `${d.bedrooms || 1}-Bedroom ${d.type || 'Apartment'}`, unitNo: unitNumber(number, 0), count: d.multi === 'multi' ? 3 : 1, base: +d.price || 50, maxGuests: d.guests || 2, maxAdults: d.guests || 2, maxChildren: d.children === 'no' ? 0 : 2, maxInfants: 1, size: +d.size || 50, beds: beds.length ? beds : [`${d.bedrooms || 1} bedroom(s)`], bathrooms: `${d.bathrooms || 1} bathroom(s)`, amenities: (d.amen || []).slice(0, 5) }] });
  return { id, number };
}

export function bind(ctx, name) {
  const S = ctx.S; const rr = () => { const y = scrollY; ctx.render(); scrollTo(0, y); };
  $('#role')?.addEventListener('change', (e) => { S.me.adminRole = e.target.value; audit(S, 'admin:' + e.target.value, 'Switched role (demo)', ''); rr(); });
  const app = (id) => S.applications.find((a) => a.id === id);
  $$('[data-yes]').forEach((b) => b.addEventListener('click', () => { const a = app(b.dataset.yes); a.status = 'approved';
    if (a.kind === 'listing') { const r = approveListing(ctx, a); audit(S, actor(S), 'Approved & published listing', `${a.data.name} → ${r.number}`); toast(`Live: ${a.data.name} · ${r.number}`); }
    if (a.kind === 'kyc') { S.users.push({ id: 'h-' + a.id, name: a.hostName, role: 'host', kyc: 'approved', type: a.hostType }); audit(S, actor(S), 'Approved KYC — granted host claim', a.hostName); toast('Host verified'); }
    if (a.kind === 'claim') { const bk = S.bookings.find((x) => x.ref === a.data.ref); if (bk) bk.claimSettledTZS = a.data.amountTZS; audit(S, actor(S), 'Settled damage claim from hold', `${a.data.ref} · ${tzs(a.data.amountTZS)}`); toast('Claim settled'); }
    if (a.kind === 'rename') { const p = S.properties.find((x) => x.id === a.data.propertyId); audit(S, actor(S), 'Approved name change', `${p.number}: ${p.name} → ${a.data.name}`); p.name = a.data.name; toast('Name updated; property number unchanged'); }
    if (a.kind === 'review') { S.reviews.splice(a.data.idx, 1); audit(S, actor(S), 'Removed reported review', a.data.name); toast('Review removed'); }
    rr(); }));
  $$('[data-no]').forEach((b) => b.addEventListener('click', () => { const a = app(b.dataset.no); a.status = 'denied'; audit(S, actor(S), `Rejected ${a.kind}`, a.data.name); toast('Rejected — host notified with the reason'); rr(); }));
  $$('[data-prev]').forEach((b) => b.addEventListener('click', () => { const a = app(b.dataset.prev), d = a.data; sheet(`<h3>${esc(d.name)}</h3><p class="small muted">${esc(d.type)} · ${esc(d.street || d.area)}, ${esc(d.city)}</p><table style="margin-top:12px"><tbody>${[['Nightly price', usd(d.price)], ['Max guests', d.guests], ['Bedrooms / bathrooms', `${d.bedrooms} / ${d.bathrooms}`], ['Photos', d.photos], ['Host', `${a.hostName} (${a.hostType})`], ['Payout', d.payout || '—']].map(([k, v]) => `<tr><td class="muted">${k}</td><td class="n">${esc(v)}</td></tr>`).join('')}</tbody></table><button class="btn g w" data-close style="margin-top:16px">Close</button>`); }));
  $$('[data-release]').forEach((b) => b.addEventListener('click', () => { const po = releasePayout(S, b.dataset.release, 'manual override'); if (po) { audit(S, actor(S), 'Released funds (manual override)', `${po.ref} · ${tzs(po.netTZS)}`); toast('Funds released to host'); } rr(); }));
  $('#bq')?.addEventListener('input', (e) => { BQ.q = e.target.value; clearTimeout(window.__bq); window.__bq = setTimeout(() => { rr(); $('#bq')?.focus(); const v = $('#bq'); if (v) v.selectionStart = v.selectionEnd = v.value.length; }, 300); });
  $$('[data-acancel]').forEach((b) => b.addEventListener('click', () => { const r = cancelBooking(S, b.dataset.acancel, Date.now(), ctx.today); if (r.ok) { audit(S, actor(S), 'Cancelled booking with refund', `${b.dataset.acancel} · refund ${tzs(r.refund)}`); toast(`Cancelled · refund ${tzs(r.refund)}`); } rr(); }));
  $('#cfg')?.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target); const pct = +f.get('commissionPct'); if (pct < 1 || pct > 9) { toast('Commission must stay single-digit (1–9%)'); return; }
    const before = JSON.stringify(S.config); Object.assign(S.config, { commissionPct: pct, fx: +f.get('fx'), cityTaxUSD: +f.get('cityTaxUSD'), memberPct: +f.get('memberPct') }); audit(S, actor(S), 'Changed platform config', `${before} → ${JSON.stringify(S.config)}`); toast('Configuration saved'); rr(); });
  const C = content(S);
  $$('[data-of]').forEach((i) => i.addEventListener('change', () => { const [n, k] = i.dataset.of.split('.'); C.offers[+n][k] = i.value; audit(S, actor(S), 'Edited homepage offer', C.offers[+n].title); ctx.save(); toast('Saved'); }));
  $$('[data-wk]').forEach((i) => i.addEventListener('change', () => { C.weekend = i.checked ? [...C.weekend, i.dataset.wk] : C.weekend.filter((x) => x !== i.dataset.wk); audit(S, actor(S), 'Edited weekend deals', i.dataset.wk); ctx.save(); }));
  $$('[data-un]').forEach((i) => i.addEventListener('change', () => { C.unique = i.checked ? [...C.unique, i.dataset.un] : C.unique.filter((x) => x !== i.dataset.un); ctx.save(); }));
}
