// Guest account (slide 81): trips, booking + StayPass, saved, messages, reviews, rewards, preferences.
import { esc, ic, $, $$, photo, listingCard, fmtDate, tzs, toast } from './ui.js';
import { stayPass, bindPass } from './checkout.js';
import { search, canReview } from './engine.js';

const nav = (cur) => `<div class="chips" style="margin-bottom:20px">${[['trips', 'book', 'My trips'], ['wishlist', 'heart', 'Saved'], ['messages', 'msg', 'Messages'], ['profile', 'user', 'Profile & rewards']].map(([h, i, l]) => `<a class="chip ${cur === h ? 'on' : ''}" href="#${h}" style="text-decoration:none">${ic(i)}${l}</a>`).join('')}</div>`;
const mine = (S) => S.bookings.filter((b) => b.guestId === 'g-amina');

function signedOut(ctx) {
  return `<div class="wrap sec"><div class="card empty stack16" style="max-width:520px;margin:0 auto"><h2>Sign in to see your trips</h2><p>One account for guests and hosts. Email, Google or your +255 phone number.</p><button class="btn p" id="acSign">Sign in</button></div></div>`;
}

export function trips(ctx) {
  const S = ctx.S; if (!S.me.signedIn) return signedOut(ctx);
  const bs = mine(S);
  const groups = [['Upcoming', bs.filter((b) => b.status === 'confirmed' && b.checkOut > ctx.today)], ['Past', bs.filter((b) => b.status === 'confirmed' && b.checkOut <= ctx.today)], ['Cancelled', bs.filter((b) => b.status === 'cancelled')]];
  return `<div class="wrap sec">${nav('trips')}<h1 style="font-size:36px">My trips</h1>${groups.map(([t, list]) => `<section class="sec"><h3>${t} <span class="muted small">(${list.length})</span></h3><div class="grid g2" style="margin-top:12px">${list.length ? list.map((b) => { const p = S.properties.find((x) => x.id === b.propertyId);
    return `<a class="card row" href="#trip-${esc(b.ref)}" style="text-decoration:none;padding:12px;flex-wrap:nowrap"><div style="width:120px;flex:none">${photo(p, 0)}</div><div class="stack" style="gap:4px"><b class="o" style="font-size:18px">${esc(p.name)}</b><span class="small">${fmtDate(b.checkIn)} – ${fmtDate(b.checkOut)}</span><span class="xs muted">${esc(b.ref)} · ${tzs(b.totalTZS)}</span>${canReview(S, b.ref, ctx.today) ? '<span class="badge rd">Rate your stay</span>' : b.status === 'cancelled' ? '<span class="badge">Cancelled</span>' : '<span class="badge gr">Confirmed</span>'}</div></a>`; }).join('') : `<div class="card empty" style="padding:24px">No ${t.toLowerCase()} trips.${t === 'Upcoming' ? ' <a class="link" href="#search">Find a stay</a>' : ''}</div>`}</div></section>`).join('')}</div>`;
}

export function trip(ctx, ref) {
  const S = ctx.S, b = S.bookings.find((x) => x.ref === ref);
  if (!b) return `<div class="wrap sec"><div class="card empty"><h2>Booking not found</h2></div></div>`;
  const p = S.properties.find((x) => x.id === b.propertyId);
  const review = canReview(S, ref, ctx.today);
  const done = S.reviews.find((r) => r.ref === ref);
  const cats = ['Cleanliness', 'Comfort', 'Staff', 'Location', 'Facilities', 'Value for money'];
  return `<div class="wrap sec" style="max-width:1000px">${nav('trips')}<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));align-items:start"><div class="stack16">${stayPass(ctx, b, false)}</div>
  <div class="stack16">${review ? `<form id="rev" class="card pad stack16"><h3>How was ${esc(p.name)}?</h3><p class="small muted">Only guests who stayed can review. Scores 1–10.</p>${cats.map((c) => `<label class="row between small"><span>${c}</span><input type="range" min="1" max="10" value="9" name="${c}" style="width:55%;padding:0;min-height:32px;border:0"></label>`).join('')}
    <label class="f"><span>What did you like?</span><textarea name="liked" required maxlength="1000"></textarea></label><label class="f"><span>What could be better?</span><textarea name="disliked" maxlength="1000"></textarea></label><button class="btn p">Submit review</button></form>`
    : done ? `<div class="card pad stack"><h3>Your review</h3><span class="score">${done.score.toFixed(1)}</span><p class="small">${esc(done.liked)}</p></div>` : `<div class="card pad stack"><h3>Manage booking</h3><p class="small muted">Change dates by cancelling under the policy shown and rebooking, or message the host to ask. You'll be invited to review after check-out.</p><a class="btn s" href="#stay-${esc(p.id)}">View property</a></div>`}</div></div></div>`;
}

export function wishlist(ctx) {
  const S = ctx.S; const ps = S.wishlist.map((id) => S.properties.find((p) => p.id === id)).filter(Boolean);
  return `<div class="wrap sec">${nav('wishlist')}<div class="row between"><h1 style="font-size:36px">Saved stays</h1>${ps.length ? `<button class="btn g sm" id="shareList">${ic('share')}Share list</button>` : ''}</div>
  <div class="grid g3" style="margin-top:20px">${ps.length ? ps.map((p) => listingCard(p, S, search(S, { ...ctx.q, dest: p.name, member: S.me.signedIn, today: ctx.today })[0]?.best)).join('') : `<div class="card empty">Tap the heart on any stay to save it here.</div>`}</div></div>`;
}

export function messages(ctx) {
  const S = ctx.S; if (!S.me.signedIn) return signedOut(ctx);
  const refs = mine(S).map((b) => b.ref); const ts = S.threads.filter((t) => refs.includes(t.ref));
  const cur = ts.find((t) => t.id === ctx.gThread) || ts[0];
  return `<div class="wrap sec">${nav('messages')}<h1 style="font-size:36px">Messages</h1>
  <div class="card" style="margin-top:16px;padding:12px 16px;background:var(--tint);border:0;box-shadow:none" role="note">${ic('shield')} <span class="small">Keep payments and personal data on ShortStay. Never share card details or PINs; report suspicious links.</span></div>
  ${ts.length ? `<div class="grid" style="grid-template-columns:minmax(0,280px) minmax(0,1fr);margin-top:16px;gap:16px"><div class="stack">${ts.map((t) => { const p = S.properties.find((x) => x.id === t.propertyId); return `<button class="card pad16" data-th="${t.id}" style="text-align:left;cursor:pointer;${t === cur ? 'border-color:var(--red)' : ''}"><b>${esc(p.name)}</b><div class="xs muted">${esc(t.ref)}</div></button>`; }).join('')}</div>
   <div class="card pad stack">${cur.messages.map((m) => `<div style="max-width:80%;${m.from === 'guest' ? 'margin-left:auto;background:var(--night);color:#fff' : 'background:var(--mist)'};padding:10px 14px;border-radius:16px" class="small">${m.from === 'request' ? `<b>${esc(m.kind)}:</b> ` : m.from === 'platform' ? '<b>ShortStay:</b> ' : ''}${esc(m.text)}<div class="xs" style="opacity:.7">${esc(m.at)}</div></div>`).join('')}
   <form id="gSend" class="row" style="flex-wrap:nowrap"><input name="t" placeholder="Write a message…" aria-label="Message" required><button class="btn p">Send</button></form></div></div>` : `<div class="card empty" style="margin-top:16px">No conversations yet. Each booking gets its own thread with the host.</div>`}</div>`;
}

export function profile(ctx) {
  const S = ctx.S; if (!S.me.signedIn) return signedOut(ctx);
  const u = S.users[0]; const stays = mine(S).filter((b) => b.status === 'confirmed' && b.checkOut <= ctx.today).length;
  return `<div class="wrap sec">${nav('profile')}<h1 style="font-size:36px">Profile</h1><div class="grid g2" style="margin-top:20px">
   <div class="card pad stack"><h3>${ic('gift')} ShortStay Rewards</h3><p class="small muted">Member prices (−${S.config.memberPct}%) at participating stays while signed in. Level 2 after 5 completed stays.</p><div class="bar"><i style="width:${Math.min(100, stays * 20)}%"></i></div><span class="xs">${stays} of 5 stays</span></div>
   <div class="card pad stack"><h3>${ic('user')} Details</h3><p class="small">${esc(u.name)}<br>${esc(u.email)}<br>${esc(u.phone)}</p><button class="btn g sm" id="signOut">${ic('out')}Sign out</button></div>
   <div class="card pad stack"><h3>${ic('wallet')} Payment methods</h3><p class="small">M-Pesa ${esc(u.phone.slice(0, 8))} ••• ${esc(u.phone.slice(-3))}</p><p class="xs muted">Held by the payment provider (Neda Labs / DPO). ShortStay never stores card numbers or PINs.</p></div>
   <div class="card pad stack"><h3>${ic('globe')} Preferences</h3><label class="f"><span>Currency</span><select id="pCur"><option ${S.me.currency === 'USD' ? 'selected' : ''}>USD</option><option ${S.me.currency === 'TZS' ? 'selected' : ''}>TZS</option></select></label><label class="f"><span>Language</span><select id="pLang"><option value="en">English</option><option value="sw" ${S.me.lang === 'sw' ? 'selected' : ''}>Kiswahili</option></select></label></div>
   <div class="card pad stack"><h3>${ic('build')} Hosting</h3><p class="small muted">Turn on a host profile to list a property. Same sign-in.</p><a class="btn s" href="#list-your-property">List your property</a></div></div></div>`;
}

export function bind(ctx, name) {
  const S = ctx.S;
  $('#acSign')?.addEventListener('click', () => { S.me.signedIn = true; ctx.render(); });
  $('#signOut')?.addEventListener('click', () => { S.me.signedIn = false; toast('Signed out'); ctx.go('home'); });
  $('#pCur')?.addEventListener('change', (e) => { S.me.currency = e.target.value; ctx.render(); });
  $('#pLang')?.addEventListener('change', (e) => { S.me.lang = e.target.value; ctx.render(); });
  $('#shareList')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText('https://shortstay.com/lists/amina-saved'); toast('List link copied'); } catch { toast('shortstay.com/lists/amina-saved'); } });
  $$('[data-th]').forEach((b) => b.addEventListener('click', () => { ctx.gThread = b.dataset.th; ctx.render(); }));
  $('#gSend')?.addEventListener('submit', (e) => { e.preventDefault(); const t = S.threads.find((x) => x.id === (ctx.gThread || S.threads.filter((y) => mine(S).some((b) => b.ref === y.ref))[0]?.id)); const v = e.target.t.value.trim();
    if (/(\+?\d[\d\s]{8,}|@\w+\.\w+)/.test(v)) { toast('Please keep phone numbers and emails out of chat — share them after booking via the host'); }
    t.messages.push({ from: 'guest', text: v, at: ctx.today }); t.unread++; ctx.render(); });
  $('#rev')?.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target); const ref = location.hash.slice(6); const b = S.bookings.find((x) => x.ref === ref);
    const cats = Object.fromEntries(['Cleanliness', 'Comfort', 'Staff', 'Location', 'Facilities', 'Value for money'].map((c) => [c, +f.get(c)]));
    const score = Math.round(Object.values(cats).reduce((a, c) => a + c, 0) / 6 * 10) / 10;
    S.reviews.push({ ref, propertyId: b.propertyId, guest: S.users[0].name.split(' ')[0], score, cats, liked: f.get('liked'), disliked: f.get('disliked'), date: ctx.today, reply: '' });
    toast('Asante! Your review is live'); ctx.render(); });
  if (name === 'trip') bindPass(ctx);
}
