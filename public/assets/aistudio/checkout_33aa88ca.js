// Checkout (slides 60–71, 80): 3 steps with the summary always visible → approve payment → StayPass.
import { esc, ic, $, $$, photo, money, fmtDate, tzs, usd, toast } from './ui.js';
import { quote, createHold, confirmHold, releaseHold, addDays, PASSES } from './engine.js';

const STEPS = ['Your selection', 'Your details', 'Final step: pay'];
const METHODS = [['mpesa', 'M-Pesa', 'Vodacom'], ['airtel', 'Airtel Money', 'Airtel'], ['mixx', 'Mixx by Yas', 'Yas (Tigo)'], ['halo', 'HaloPesa', 'Halotel'], ['card', 'Card', 'Visa · Mastercard → nTZS']];

const q = (ctx) => quote(ctx.S, { ...ctx.co, member: ctx.S.me.signedIn, now: ctx.today });

function summary(ctx, qt) {
  const S = ctx.S, p = qt.property;
  return `<aside class="card pad stack16 sum"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div style="width:96px;flex:none">${photo(p, 0)}</div><div><b class="o" style="font-size:17px">${esc(p.name)}</b><div class="xs muted">${esc(qt.room.name)} · ${esc(qt.room.unitNo)}</div><div class="xs muted">${esc(p.area)}, ${esc(p.city)}</div></div></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px"><div class="card pad16" style="box-shadow:none"><div class="lab">Check-in</div><b class="small">${fmtDate(qt.lines[0]?.date || ctx.co.checkIn)}</b><div class="xs muted">from ${p.checkIn[0]}</div></div><div class="card pad16" style="box-shadow:none"><div class="lab">Check-out</div><b class="small">${fmtDate(ctx.co.checkOut)}</b><div class="xs muted">by ${p.checkOut[1]}</div></div></div>
    <div class="small">${qt.nights} night${qt.nights > 1 ? 's' : ''} · ${qt.adults} adult${qt.adults > 1 ? 's' : ''}${qt.children.length ? ` · ${qt.children.length} child` : ''} · ${esc(qt.plan.name)}</div>
    <hr style="margin:0"><div class="stack small" style="gap:6px">
      <div class="row between"><span>${qt.currency === 'TZS' ? tzs(qt.baseNight) : usd(qt.baseNight)} × ${qt.nights} nights</span><span>${qt.currency === 'TZS' ? tzs(qt.baseNight * qt.nights) : usd(qt.baseNight * qt.nights)}</span></div>
      ${qt.steps.map((s) => `<div class="row between"><span>${esc(s.label)}</span><span class="badge rd">−${s.pct}%</span></div>`).join('')}
      ${qt.children.length ? `<div class="row between muted"><span>Children (${qt.children.join(', ')} yrs)</span><span>by age band</span></div>` : ''}
      <div class="row between muted"><span>VAT and levies</span><span>Included</span></div>
      <div class="row between muted"><span>City tax, paid at property</span><span>${usd(qt.cityTaxUSD)}</span></div></div>
    <hr style="margin:0"><div class="row between" style="align-items:flex-end"><b class="o" style="font-size:20px">Total</b><div style="text-align:right"><div class="price">${tzs(qt.subtotalTZS)}</div><div class="xs muted">≈ ${usd(qt.subtotalUSD)}</div></div></div>
    <div class="xs muted">Paid in nTZS at 1 nTZS = 1 TZS. You can pay with mobile money or card.</div>
    <div class="xs ${qt.plan.type === 'nonref' ? '' : 'ok'}">${ic(qt.plan.type === 'nonref' ? 'lock' : 'check')} ${qt.plan.type === 'nonref' ? 'Non-refundable: full price on any cancellation (free within 24 h of booking).' : `Free cancellation until ${fmtDate(qt.freeUntil)}, 14:00. After that 50%; no-show pays in full.`}</div></aside>`;
}

export function checkout(ctx) {
  const S = ctx.S, co = ctx.co;
  if (!co) return `<div class="wrap sec"><div class="card empty"><h2>Nothing selected yet</h2><p>Pick a stay and press “I'll reserve”.</p><a class="btn p" href="#search">Find a stay</a></div></div>`;
  const qt = q(ctx), p = qt.property, step = co.step;
  const n = qt.nights;
  let body = '';
  if (step === 0) body = `<div class="stack24"><div class="stack"><div class="lab">Pass type</div><div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${Object.entries(PASSES).map(([k, v]) => `<label class="rc"><input type="radio" name="pass" value="${k}" ${co.pass === k ? 'checked' : ''}><div class="card" style="text-align:center"><b>${v.label}</b><div class="xs muted">${v.pct ? '−' + (k === 'week' ? p.weeklyPct ?? v.pct : p.monthlyPct ?? v.pct) + '%' : 'per night'}${v.min > 1 ? ` · ${v.min}+ nights` : ''}</div></div></label>`).join('')}</div></div>
    <div class="grid g2" style="gap:12px"><label class="f"><span>Check-in</span><input type="date" id="cIn" value="${co.checkIn}" min="${ctx.today}"></label><label class="f"><span>Check-out</span><input type="date" id="cOut" value="${co.checkOut}" min="${addDays(co.checkIn, 1)}"></label></div>
    <div class="stack"><div class="lab">Room and rate</div>${p.rooms.flatMap((r) => p.ratePlans.map((pl) => `<label class="rc"><input type="radio" name="rate" value="${r.id}|${pl.id}" ${co.roomTypeId === r.id && co.ratePlanId === pl.id ? 'checked' : ''}><div class="card row between"><div><b>${esc(r.name)}</b><div class="xs muted">${esc(pl.name)} · ${esc(pl.meals)} · sleeps ${r.maxGuests}</div></div><span class="badge ${pl.type === 'nonref' ? 'rd' : 'gr'}">${pl.type === 'nonref' ? '−' + pl.discount + '% non-refundable' : 'Free cancellation'}</span></div></label>`)).join('')}</div>
    ${!qt.ok ? `<div class="card pad16 err">${qt.reason === 'unavailable' ? `Sorry — ${fmtDate(qt.unavailableDate)} was just taken. Choose other dates.` : qt.reason === 'too_long' ? 'Stays are limited to ' + p.maxNights + ' nights here.' : 'These dates can’t be booked.'}</div>` : ''}
    <button class="btn p w" id="next" ${qt.ok ? '' : 'disabled'}>Next: your details</button></div>`;
  if (step === 1) { const g = co.guest; body = `<form id="det" class="stack16">
    ${S.me.signedIn ? `<div class="card pad16 row" style="background:var(--tint);border:0">${ic('badge')}<span class="small"><b>Signed in as ${esc(S.users[0].name)}</b> — member price applied (−${S.config.memberPct}%).</span></div>` : `<div class="card pad16 row between"><span class="small">Sign in to book faster and get <b>member prices (−${S.config.memberPct}%)</b>.</span><button type="button" class="btn s sm" id="coSign">Sign in</button></div>`}
    <div class="grid g2" style="gap:12px"><label class="f"><span>First name *</span><input name="first" required value="${esc(g.first ?? (S.me.signedIn ? 'Amina' : ''))}" autocomplete="given-name"></label><label class="f"><span>Last name *</span><input name="last" required value="${esc(g.last ?? (S.me.signedIn ? 'Juma' : ''))}" autocomplete="family-name"></label>
    <label class="f"><span>Email *</span><input name="email" type="email" required value="${esc(g.email ?? (S.me.signedIn ? 'amina@example.co.tz' : ''))}" autocomplete="email"><small class="xs muted">Confirmation goes here</small></label>
    <label class="f"><span>Phone (mobile money) *</span><input name="phone" type="tel" required pattern="\\+?255\\s?[67]\\d{2}\\s?\\d{3}\\s?\\d{3}" placeholder="+255 7XX XXX XXX" value="${esc(g.phone ?? (S.me.signedIn ? '+255 712 345 678' : '+255 '))}" autocomplete="tel"><small class="xs muted">Format +255 7XX XXX XXX</small></label>
    <label class="f"><span>Country</span><select name="country">${['Tanzania', 'Kenya', 'Uganda', 'Rwanda', 'United Kingdom', 'United States', 'Other'].map((c) => `<option ${g.country === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <div class="f"><span>Who is the booking for?</span><div class="row"><label class="row small" style="gap:6px"><input type="radio" name="for" value="me" ${g.for !== 'other' ? 'checked' : ''} style="width:20px;min-height:20px">I'm the main guest</label><label class="row small" style="gap:6px"><input type="radio" name="for" value="other" ${g.for === 'other' ? 'checked' : ''} style="width:20px;min-height:20px">Someone else</label></div></div></div>
    <h3>Add requests (optional)</h3><div class="grid g2" style="gap:12px">
    <label class="f"><span>Arrival time</span><select name="arrival">${['I don’t know', ...Array.from({ length: 11 }, (_, i) => `${String(12 + i).padStart(2, '0')}:00 – ${String(13 + i).padStart(2, '0')}:00`)].map((t) => `<option ${g.arrival === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span>Bed preference</span><select name="bed">${['No preference', 'Large bed', 'Twin beds'].map((t) => `<option>${t}</option>`).join('')}</select></label></div>
    <label class="f"><span>Special requests to the host</span><textarea name="req" maxlength="500" placeholder="e.g. late arrival, baby cot, quiet room">${esc(g.req || '')}</textarea></label>
    <div class="grid g2" style="gap:8px"><label class="rc"><input type="checkbox" name="taxi" ${co.extras.taxi ? 'checked' : ''}><div class="card row">${ic('car')}<div><b>Airport taxi</b><div class="xs muted">Julius Nyerere Int'l → stay · pay driver</div></div></div></label><label class="rc"><input type="checkbox" name="car" ${co.extras.car ? 'checked' : ''}><div class="card row">${ic('car')}<div><b>Car rental</b><div class="xs muted">We’ll send local options</div></div></div></label></div>
    <div class="row"><button type="button" class="btn g" id="back">${ic('left')}Back</button><button class="btn p" style="flex:1">Next: final details</button></div></form>`; }
  if (step === 2) body = `<form id="payF" class="stack16"><h3>How do you want to pay?</h3>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">${METHODS.map(([k, l, s]) => `<label class="rc"><input type="radio" name="m" value="${k}" ${(co.method || 'mpesa') === k ? 'checked' : ''}><div class="card"><b>${l}</b><div class="xs muted">${s}</div></div></label>`).join('')}</div>
    <label class="f"><span>Mobile money number</span><input name="mm" type="tel" value="${esc(co.guest.phone || '+255 ')}"><small class="xs muted">We send a payment prompt to this number. You enter your PIN on your phone — never on this site.</small></label>
    <div class="card pad16 stack" style="background:var(--mist);border:0;box-shadow:none"><div class="row between"><b>Pay now</b><b class="price">${tzs(qt.subtotalTZS)}</b></div><div class="xs muted">Converted 1:1 to nTZS and held in escrow until check-in. The host is paid at check-in; ShortStay keeps a ${S.config.commissionPct}% commission from the host, not from you.</div></div>
    <label class="row small" style="gap:10px"><input type="checkbox" required style="width:20px;min-height:20px"> I agree to the booking conditions, house rules and the cancellation policy shown.</label>
    <div class="row"><button type="button" class="btn g" id="back">${ic('left')}Back</button><button class="btn p" style="flex:1">${ic('lock')}Complete booking</button></div></form>`;
  return `<style>.co{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:32px}.sum{position:sticky;top:84px;align-self:start}@media(max-width:900px){.co{grid-template-columns:1fr}.sum{position:static;order:-1}}</style>
  <div class="wrap sec" style="max-width:1100px"><div style="margin-bottom:20px">${progressBar(step)}</div>
  <div class="co"><section class="card pad">${body}</section>${summary(ctx, qt)}</div></div>`;
}
const progressBar = (step) => `<div class="prog">${[...STEPS, 'Done'].map((s, i) => `<span class="${i < step ? 'done' : i === step ? 'cur' : ''}">${i < step ? ic('check') : `<b>${i + 1}</b>`} ${s}</span>`).join('<span aria-hidden="true" style="color:var(--ink3)">—</span>')}</div>`;

// ---------- approve payment (slide 69) ----------
export function pay(ctx) {
  const co = ctx.co, S = ctx.S;
  const h = co && S.holds.find((x) => x.id === co.holdId);
  if (!co || (!h && !co.fail)) return `<div class="wrap sec"><div class="card empty stack"><h2>${ic('clock')} Your hold has ended</h2><p>The dates were released after ${S.config.holdMinutes} minutes so other guests could book them.</p><div class="row" style="justify-content:center"><a class="btn p" href="#checkout">Try again</a><a class="btn g" href="#search">Back to search</a></div></div></div>`;
  const qt = q(ctx); const m = METHODS.find((x) => x[0] === co.method) || METHODS[0];
  const st = co.payState || 1;
  const steps = ['Payment requested', 'Waiting for your approval', 'Converting to nTZS, into escrow', 'Issuing your StayToken pass'];
  const fail = co.fail && { declined: ['Payment declined', 'The prompt was declined or the PIN was wrong. Nothing was charged.'], timeout: ['Payment timed out', 'We didn’t get an answer from your phone in time. Nothing was charged.'], taken: ['Those dates were just taken', 'Another guest completed a booking first. Nothing was charged — pick new dates.'] }[co.fail];
  return `<style>.ap{max-width:480px;margin:0 auto}.stp{display:flex;gap:12px;align-items:center;padding:10px 0}.stp i{width:26px;height:26px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;flex:none;font-style:normal}.stp.done i{background:var(--green);border-color:var(--green);color:#fff}.stp.cur i{border-color:var(--red);border-top-color:transparent;animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}.clock{font:700 40px Outfit;font-variant-numeric:tabular-nums}</style>
  <div class="wrap sec"><div class="ap card pad stack16" style="text-align:center">
   ${fail ? `<div style="width:64px;height:64px;border-radius:50%;background:var(--tint);color:var(--red);display:grid;place-items:center;margin:0 auto">${ic('x')}</div><h2>${fail[0]}</h2><p class="muted">${fail[1]}</p>
     ${co.fail === 'taken' ? `<a class="btn p w" href="#stay-${esc(co.propertyId)}">Choose new dates</a>` : `<button class="btn p w" id="retry">Try again</button><button class="btn g w" id="chg">Change payment method</button>`}`
    : `<div style="width:64px;height:64px;border-radius:50%;background:var(--night);color:#fff;display:grid;place-items:center;margin:0 auto">${ic('phone')}</div>
   <h2>Check your phone</h2><p class="muted">We sent a ${esc(m[1])} prompt to <b>${esc(co.mm || co.guest.phone)}</b>. Enter your PIN to pay <b>${tzs(qt.subtotalTZS)}</b>.</p>
   <div class="card pad16" style="text-align:left;box-shadow:none">${steps.map((s, i) => `<div class="stp ${i < st ? 'done' : i === st ? 'cur' : ''}"><i>${i < st ? ic('check') : ''}</i><span class="${i > st ? 'muted' : ''}">${s}</span></div>`).join('')}</div>
   <div><div class="lab">Your dates are held for</div><div class="clock" id="clock" aria-live="polite">--:--</div><div class="xs muted">Keep this screen open; it updates on its own.</div></div>
   ${st <= 1 ? `<button class="btn d w" id="approved">I've approved it</button><button class="btn g w" id="chg">Resend prompt or change method</button>` : '<p class="small muted">Almost done…</p>'}
   <details class="xs muted" style="text-align:left"><summary>Demo: simulate a failure</summary><div class="row" style="margin-top:8px"><button class="btn g sm" data-fail="declined">Prompt declined</button><button class="btn g sm" data-fail="timeout">Timed out</button><button class="btn g sm" data-fail="taken">Dates taken</button></div></details>`}
  </div></div>`;
}

// ---------- booked (slide 70) ----------
export function booked(ctx, ref) {
  const S = ctx.S, b = S.bookings.find((x) => x.ref === ref);
  if (!b) return `<div class="wrap sec"><div class="card empty"><h2>Booking not found</h2><a class="btn p" href="#trips">My trips</a></div></div>`;
  return `<div class="wrap sec" style="max-width:560px"><div class="stack16">${stayPass(ctx, b, true)}</div></div>`;
}
export function stayPass(ctx, b, fresh) {
  const S = ctx.S, p = S.properties.find((x) => x.id === b.propertyId), r = p.rooms.find((x) => x.id === b.roomTypeId);
  const first = (b.guest.name || '').split(' ')[0];
  return `<style>.pass{background:#0E2A33;color:#fff;border-radius:24px;padding:20px;position:relative;overflow:hidden}.pass .qr{background:#fff;border-radius:14px;padding:12px;width:200px;height:200px;margin:12px auto;display:grid;place-items:center}.pass .qr img,.pass .qr canvas{width:176px!important;height:176px!important}.pass .lab{color:#9DB7BF}</style>
   ${fresh ? `<span class="badge gr" style="align-self:flex-start">${ic('check')}Payment received</span><h1 style="font-size:32px">You're booked, ${esc(first)}</h1><p class="muted small">We've also sent your pass by WhatsApp, SMS and email.</p>` : ''}
   <div class="pass" style="margin-top:12px"><div class="row between"><span class="lab">StayToken · ${esc(PASSES[b.pass]?.label || 'Night')} pass</span><span class="xs" style="color:#9DB7BF">#${esc(b.ref.slice(3, 7))}</span></div>
    <h3 style="color:#fff;margin-top:4px">${esc(p.name)} · ${esc(r.code)}</h3>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px;margin-top:12px"><div><div class="lab">Check-in</div><b class="small">${fmtDate(b.checkIn)}, from ${p.checkIn[0]}</b></div><div><div class="lab">Check-out</div><b class="small">${fmtDate(b.checkOut)}, by ${p.checkOut[1]}</b></div></div>
    <div class="qr" id="qr" data-code="SSPASS:${esc(b.ref)}:${esc(p.number)}"></div><p class="xs" style="text-align:center;color:#9DB7BF">${b.status === 'cancelled' ? 'This pass was cancelled' : 'Show this code at reception or the door lock'}</p></div>
   <div class="card"><table style="table-layout:fixed"><colgroup><col style="width:36%"><col></colgroup><tbody>
    <tr><td class="muted">Paid</td><td style="text-align:right;overflow-wrap:anywhere"><b>${tzs(b.totalTZS)}</b> via ${esc(b.payment.method)}</td></tr>
    <tr><td class="muted">Funds</td><td style="text-align:right;overflow-wrap:anywhere">${b.payment.escrow === 'held' ? 'In escrow until check-in' : b.payment.escrow === 'released' ? 'Released to host' : b.payment.escrow === 'refunded' ? 'Refunded' : 'Partly refunded'}</td></tr>
    <tr><td class="muted">Free cancellation</td><td style="text-align:right;overflow-wrap:anywhere">${b.nonref ? 'Non-refundable' : b.freeUntil ? 'Until ' + fmtDate(b.freeUntil) + ', 14:00' : '—'}</td></tr>
    <tr><td class="muted">Booking ref</td><td style="text-align:right;overflow-wrap:anywhere"><b>${esc(b.ref)}</b></td></tr>
    <tr><td class="muted">Property no.</td><td style="text-align:right;overflow-wrap:anywhere">${esc(p.number)} · ${esc(r.unitNo)}</td></tr>
    <tr><td class="muted">Address</td><td style="text-align:right;overflow-wrap:anywhere">${esc(p.address)}</td></tr>
    <tr><td class="muted">Key collection</td><td class="small" style="text-align:right">${esc(p.keyCollection)}</td></tr>
    <tr><td class="muted">Status</td><td style="text-align:right;overflow-wrap:anywhere">${b.status === 'confirmed' ? '<span class="badge gr">Confirmed</span>' : `<span class="badge rd">Cancelled</span> refund ${tzs(b.refundTZS || 0)}`}</td></tr></tbody></table></div>
   ${b.status === 'confirmed' ? `<div class="grid g2" style="gap:8px"><button class="btn g" id="xfer">${ic('swap')}Transfer pass</button><button class="btn g" data-cancel="${esc(b.ref)}">${ic('x')}Cancel booking</button><a class="btn g" href="#messages">${ic('msg')}Message the host</a><button class="btn g" id="ics">${ic('cal')}Add to calendar</button></div>` : ''}
   <div class="row" style="justify-content:center"><a class="link" href="https://basescan.org" rel="noopener">View pass on Base</a><span class="muted">·</span><a class="link" href="#trips">My trips</a><span class="muted">·</span><a class="link" href="#home">Back to start</a></div>`;
}
export function drawQR() {
  const el = document.getElementById('qr'); if (!el) return;
  el.innerHTML = '';
  try { new window.QRCode(el, { text: el.dataset.code, width: 176, height: 176, colorDark: '#0E2A33', colorLight: '#ffffff' }); }
  catch { el.innerHTML = `<div style="color:#0E2A33;font:700 14px Outfit;text-align:center">${ic('qr')}<br>${esc(el.dataset.code)}</div>`; }
}

export function bind(ctx, name) {
  const S = ctx.S, co = ctx.co;
  clearInterval(window.__payT);
  if (name === 'checkout' && co) {
    $$('input[name=pass]').forEach((i) => i.addEventListener('change', () => { co.pass = i.value; const min = PASSES[i.value].min; if (min > 1) co.checkOut = addDays(co.checkIn, min); ctx.render(); }));
    $('#cIn')?.addEventListener('change', (e) => { co.checkIn = e.target.value; if (co.checkOut <= co.checkIn) co.checkOut = addDays(co.checkIn, 1); ctx.render(); });
    $('#cOut')?.addEventListener('change', (e) => { co.checkOut = e.target.value; ctx.render(); });
    $$('input[name=rate]').forEach((i) => i.addEventListener('change', () => { [co.roomTypeId, co.ratePlanId] = i.value.split('|'); ctx.render(); }));
    $('#next')?.addEventListener('click', () => { co.step = 1; ctx.render(); scrollTo(0, 0); });
    $('#back')?.addEventListener('click', () => { co.step--; ctx.render(); });
    $('#coSign')?.addEventListener('click', () => { S.me.signedIn = true; toast('Signed in — member price applied'); ctx.render(); });
    $('#det')?.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target);
      co.guest = { first: f.get('first'), last: f.get('last'), name: `${f.get('first')} ${f.get('last')}`, email: f.get('email'), phone: f.get('phone'), country: f.get('country'), for: f.get('for'), arrival: f.get('arrival'), bed: f.get('bed'), req: f.get('req') };
      co.extras = { taxi: !!f.get('taxi'), car: !!f.get('car') }; co.step = 2; ctx.render(); scrollTo(0, 0); });
    $('#payF')?.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target);
      co.method = f.get('m'); co.mm = f.get('mm');
      if (co.method !== 'card' && !/^\+?255\s?[67]\d{2}\s?\d{3}\s?\d{3}$/.test(co.mm.trim())) { toast('Enter a Tanzanian mobile number: +255 7XX XXX XXX'); return; }
      const r = createHold(S, { ...co, member: S.me.signedIn, now: ctx.today, requests: [co.guest.req, co.guest.arrival].filter(Boolean).join(' · ') });
      if (!r.ok) { co.step = 0; toast(r.reason === 'unavailable' ? 'Those dates were just taken — please choose again' : 'These dates can’t be booked'); ctx.render(); return; }
      co.holdId = r.hold.id; co.payState = 1; co.fail = null; ctx.go('pay'); });
  }
  if (name === 'pay' && co) {
    const tick = () => { if (location.hash !== '#pay') return clearInterval(window.__payT); const h = S.holds.find((x) => x.id === co.holdId); const c = $('#clock'); if (!h) { clearInterval(window.__payT); if (!co.fail && co.payState < 4) { co.fail = 'timeout'; ctx.render(); } return; } const s = Math.max(0, Math.round((h.expiresAt - Date.now()) / 1000)); if (c) c.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; if (s === 0) { ctx.E.releaseExpiredHolds(S); co.fail = 'timeout'; ctx.render(); } };
    tick(); window.__payT = setInterval(tick, 1000);
    const advance = () => { co.payState = 2; ctx.render(); setTimeout(() => { co.payState = 3; ctx.render(); setTimeout(() => {
      const m = METHODS.find((x) => x[0] === co.method);
      const r = confirmHold(S, co.holdId, { name: co.guest.name, email: co.guest.email, phone: co.guest.phone, country: co.guest.country }, { method: m[1] });
      if (!r.ok) { co.fail = r.reason === 'hold_expired' ? 'timeout' : 'taken'; ctx.render(); return; }
      r.booking.guestId = S.me.signedIn ? 'g-amina' : null; co.payState = 4;
      S.threads.push({ id: 't' + Date.now(), ref: r.booking.ref, propertyId: r.booking.propertyId, guest: r.booking.guest.name, unread: 1, messages: [{ from: 'platform', text: `New booking ${r.booking.ref} confirmed and paid in nTZS.`, at: ctx.today }].concat(co.guest.req ? [{ from: 'guest', text: co.guest.req, at: ctx.today }] : []) });
      ctx.save(); ctx.go('booked-' + r.booking.ref); }, 1300); }, 1300); };
    $('#approved')?.addEventListener('click', advance);
    $('#chg')?.addEventListener('click', () => { if (co.holdId) releaseHold(S, co.holdId); co.fail = null; co.step = 2; ctx.go('checkout'); });
    $('#retry')?.addEventListener('click', () => { const r = createHold(S, { ...co, member: S.me.signedIn, now: ctx.today }); if (!r.ok) { co.fail = 'taken'; ctx.render(); return; } co.holdId = r.hold.id; co.fail = null; co.payState = 1; toast('New prompt sent'); ctx.render(); });
    $$('[data-fail]').forEach((b) => b.addEventListener('click', () => { const f = b.dataset.fail; if (co.holdId) releaseHold(S, co.holdId); co.fail = f; ctx.render(); }));
  }
  if (name === 'booked') bindPass(ctx);
}
export function bindPass(ctx) {
  const S = ctx.S; drawQR();
  $('#xfer')?.addEventListener('click', () => toast('Transfer: enter the new guest’s +255 number — the pass moves to them, the old QR stops working'));
  $('#ics')?.addEventListener('click', () => toast('Added to calendar (download is disabled in this preview)'));
  $$('[data-cancel]').forEach((btn) => btn.addEventListener('click', () => {
    const b = S.bookings.find((x) => x.ref === btn.dataset.cancel); const f = ctx.E.cancellationFee(b, Date.now(), ctx.today);
    import('./ui.js').then(({ sheet }) => sheet(`<h3>Cancel ${esc(b.ref)}?</h3><p class="muted" style="margin:8px 0 16px">${esc(f.why)}. Fee <b>${tzs(b.totalTZS * f.pct / 100)}</b>, refund <b class="ok">${tzs(b.totalTZS * (100 - f.pct) / 100)}</b> to your ${esc(b.payment.method)}.</p><div class="row"><button class="btn g" data-close>Keep booking</button><button class="btn p" id="cx" data-close>Cancel booking</button></div>`, (el) => {
      el.querySelector('#cx').addEventListener('click', () => { const r = ctx.E.cancelBooking(S, b.ref, Date.now(), ctx.today); toast(`Cancelled. Refund ${tzs(r.refund)}`); ctx.render(); }); }));
  }));
}
