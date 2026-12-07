// App shell: state, persistence, hash router, header/footer per zone.
import * as E from './engine.js';
import { seed } from './seed.js';
import { esc, ic, $, $$, toast } from './ui.js';
import * as Pub from './public.js';
import * as Co from './checkout.js';
import * as Acc from './account.js';
import * as Host from './host.js';
import * as Onb from './onboarding.js';
import * as Adm from './admin.js';

const KEY = 'shortstay-demo-v1';
const today = E.localToday();
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
if (!S || S.seededFor !== today) { S = seed(today); S.seededFor = today; }

const ctx = {
  S, E, today,
  q: { dest: 'Dar es Salaam', checkIn: E.addDays(today, 7), checkOut: E.addDays(today, 10), adults: 2, children: [], rooms: 1, entire: false, work: false },
  co: null, hostProperty: 'masaki-comfort-ii',
  save() { try { localStorage.setItem(KEY, JSON.stringify(ctx.S)); } catch { /* storage unavailable: demo still works in memory */ } },
  go(h) { if (location.hash === '#' + h) render(); else location.hash = h; },
  render: () => render(),
  reset() { ctx.S = S = seed(today); S.seededFor = today; ctx.save(); toast('Demo data reset'); ctx.go('home'); },
};

const routes = {
  home: Pub.home, search: Pub.results, stay: Pub.stay, 'list-your-property': Onb.landing, help: Pub.help, destinations: Pub.results,
  checkout: Co.checkout, pay: Co.pay, booked: Co.booked,
  trips: Acc.trips, trip: Acc.trip, wishlist: Acc.wishlist, messages: Acc.messages, profile: Acc.profile,
  host: Host.today, 'host-reservations': Host.reservations, 'host-calendar': Host.calendar, 'host-listings': Host.listings, 'host-inbox': Host.inbox, 'host-reviews': Host.reviews, 'host-payouts': Host.payouts, 'host-insights': Host.insights,
  'host-onboarding': Onb.wizard,
  admin: Adm.queue, 'admin-bookings': Adm.bookings, 'admin-content': Adm.content, 'admin-settings': Adm.settings, 'admin-audit': Adm.auditLog,
};
const PREFIX = ['stay', 'trip', 'booked'];

function parse() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (routes[h]) return { name: h, param: '' };
  for (const p of PREFIX) if (h.startsWith(p + '-')) return { name: p, param: h.slice(p.length + 1) };
  return { name: 'home', param: '' };
}
const zoneOf = (n) => n.startsWith('host') ? 'host' : n.startsWith('admin') ? 'admin' : 'guest';

function header(zone, name) {
  const me = S.me;
  const zones = `<nav class="zone" aria-label="Demo view"><a href="#home" class="${zone === 'guest' ? 'on' : ''}">Guest</a><a href="#host" class="${zone === 'host' ? 'on' : ''}">Host</a><a href="#admin" class="${zone === 'admin' ? 'on' : ''}">Admin</a></nav>`;
  const logo = `<a class="logo" href="#home"><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#D90429"/><path d="m16 6 4 10-4 10-4-10Z" fill="#fff"/><circle cx="16" cy="16" r="2.4" fill="#D90429"/></svg>ShortStay<b>.com</b></a>`;
  if (zone === 'host') return `<header class="top"><div class="wrap">${logo}<span class="badge hide-m">Malazi for Hosts</span>${zones}<div class="nav"><label style="display:flex;align-items:center;gap:6px"><span class="lab hide-m">Property</span><select id="propSwitch" style="min-height:40px;width:auto;max-width:42vw">${S.properties.filter((p) => p.hostId === 'h-vsg').map((p) => `<option value="${esc(p.id)}" ${p.id === ctx.hostProperty ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><a href="#host-inbox">${ic('msg')}<span class="hide-m">Inbox</span></a><a href="#profile">${ic('user')}<span class="hide-m">Account</span></a></div></div></header>`;
  if (zone === 'admin') return `<header class="top" style="background:var(--night);color:#fff;border:0"><div class="wrap">${logo.replace('ShortStay', '<span style="color:#fff">ShortStay</span>')}<span class="badge rd hide-m">Admin · admin.shortstay.com · 2FA</span>${zones}<div class="nav" style="color:#fff"></div></div></header>`;
  return `<header class="top"><div class="wrap">${logo}${zones}<div class="nav">
    <a href="#search" class="hide-m">${ic('home')}Stays</a>
    <a href="#list-your-property" class="hide-m">List your property</a>
    <button class="nb" id="curBtn" aria-label="Currency">${me.currency === 'USD' ? 'USD' : 'TZS'}</button>
    <button class="nb" id="langBtn" aria-label="Language">${ic('globe')}${me.lang === 'sw' ? 'SW' : 'EN'}</button>
    ${me.signedIn ? `<a href="#trips">${ic('user')}<span class="hide-m">${esc(S.users[0].name.split(' ')[0])}</span></a>` : `<button class="btn s sm" id="signIn">Sign in</button>`}
  </div></div></header>`;
}
function tabbar(zone, name) {
  const t = zone === 'host' ? [['host', 'sun', 'Today'], ['host-reservations', 'book', 'Bookings'], ['host-calendar', 'cal', 'Calendar'], ['host-inbox', 'msg', 'Inbox'], ['host-listings', 'build', 'Listings']]
    : zone === 'admin' ? [['admin', 'badge', 'Queues'], ['admin-bookings', 'book', 'Bookings'], ['admin-content', 'tag', 'Content'], ['admin-settings', 'gear', 'Settings']]
      : [['home', 'search', 'Search'], ['wishlist', 'heart', 'Saved'], ['trips', 'book', 'Trips'], ['messages', 'msg', 'Inbox'], ['profile', 'user', 'Profile']];
  return `<nav class="tabbar" aria-label="Main">${t.map(([h, i, l]) => `<a href="#${h}" class="${name === h ? 'on' : ''}">${ic(i)}${l}</a>`).join('')}</nav>`;
}
function footer() {
  return `<footer class="foot"><div class="wrap"><div class="cols">
    <div><h4>ShortStay.com</h4><p class="small" style="color:#94A3B8">A Tanzanian booking platform by ValenSaga Investment Limited (GoValens). Payments by Neda Labs · nTZS on Base.</p></div>
    <div><h4>Explore</h4><a href="#search">Dar es Salaam</a><a href="#search">Zanzibar</a><a href="#search">Arusha</a><a href="#search">Moshi</a></div>
    <div><h4>Hosts</h4><a href="#list-your-property">List your property</a><a href="#host">Host dashboard</a><a href="#help">Commission: 8%</a></div>
    <div><h4>Help</h4><a href="#help">Help centre</a><a href="#help">Cancellation options</a><a href="#help">Terms and privacy</a><a href="#help">Kiswahili / English</a></div>
  </div><hr style="border-color:#1e293b"><div class="row between xs" style="color:#94A3B8"><span>© 2026 ValenSaga Investment Limited · BRELA 86585 · Masaki, Dar es Salaam</span><button class="link" id="resetDemo" style="color:#94A3B8">Reset demo data</button></div></div></footer>`;
}

function render() {
  E.releaseExpiredHolds(S);
  const r = parse(); const zone = zoneOf(r.name);
  const app = $('#app');
  let body = '';
  try { body = routes[r.name](ctx, r.param) || ''; } catch (e) { console.error(e); body = `<div class="wrap sec"><div class="card pad"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p><a class="btn p" href="#home">Back to home</a></div></div>`; }
  app.innerHTML = header(zone, r.name) + `<main id="main">${body}</main>` + (zone === 'guest' ? footer() : '') + tabbar(zone, r.name);
  bindShell();
  $$('table.tstack').forEach((t) => { const hs = [...(t.tHead?.rows[0]?.cells || [])].map((c) => c.textContent.trim()); [...t.tBodies].forEach((tb) => [...tb.rows].forEach((r) => [...r.cells].forEach((c, i) => { if (hs[i] && !c.dataset.l) c.dataset.l = hs[i]; }))); });
  const mod = { home: Pub, search: Pub, destinations: Pub, stay: Pub, help: Pub, checkout: Co, pay: Co, booked: Co, 'list-your-property': Onb, 'host-onboarding': Onb }[r.name] || (zone === 'host' ? Host : zone === 'admin' ? Adm : Acc);
  mod.bind && mod.bind(ctx, r.name, r.param);
  document.title = 'ShortStay.com · ' + (r.name === 'home' ? 'Karibu' : r.name.replace(/-/g, ' '));
  ctx.save();
}

function bindShell() {
  $('#curBtn')?.addEventListener('click', () => { S.me.currency = S.me.currency === 'USD' ? 'TZS' : 'USD'; render(); });
  $('#langBtn')?.addEventListener('click', () => { S.me.lang = S.me.lang === 'en' ? 'sw' : 'en'; toast(S.me.lang === 'sw' ? 'Lugha: Kiswahili (labels in the pilot build stay English)' : 'Language: English'); render(); });
  $('#signIn')?.addEventListener('click', () => { S.me.signedIn = true; toast('Signed in — member prices unlocked'); render(); });
  $('#resetDemo')?.addEventListener('click', () => ctx.reset());
  $('#propSwitch')?.addEventListener('change', (e) => { ctx.hostProperty = e.target.value; render(); });
  $$('[data-save]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault(); const id = b.dataset.save; const i = S.wishlist.indexOf(id);
    if (i >= 0) S.wishlist.splice(i, 1); else S.wishlist.push(id);
    toast(i >= 0 ? 'Removed from saved' : 'Saved to your list'); render();
  }));
  $$('[data-step]').forEach((st) => st.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const v = st.querySelector('b'); const n = Math.min(+st.dataset.max, Math.max(+st.dataset.min, +v.textContent + +b.dataset.d));
    v.textContent = n; st.dispatchEvent(new CustomEvent('change', { detail: n, bubbles: true }));
  }));
}

window.addEventListener('hashchange', () => { $$('.scrim').forEach((s) => s.remove()); render(); window.scrollTo(0, 0); });
setInterval(() => { if (E.releaseExpiredHolds(S)) ctx.save(); }, 30000);
render();
