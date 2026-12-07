// Public zone: homepage (slide 5), search results (78), property page (44–54, 79), help.
import { esc, ic, $, $$, photo, scene, money, listingCard, fmtDate, scoreWord, tzs, usd, toast, sheet, stepper } from './ui.js';
import { search, quote, reviewScore, nightsBetween, PASSES } from './engine.js';

const CITIES = [['Dar es Salaam', 'city', 1], ['Zanzibar', 'beach', 4], ['Arusha', 'safari', 7], ['Moshi', 'safari', 8]];
const VIBES = [['beach', 'wave', 'Beach'], ['safari', 'mount', 'Safari'], ['city', 'build', 'City'], ['culture', 'drama', 'Culture']];
const TYPES = [['Apartment', 'apt'], ['Homes', 'home'], ['Hotel', 'hotel'], ['Lodge', 'tent'], ['Villa', 'sun']];
export const content = (S) => (S.content ||= {
  offers: [{ title: 'Long-stay season', text: 'Stay a week, save 10%. Stay a month, save 20% — paid in shillings.', cta: 'Find long stays', dest: 'Dar es Salaam' }, { title: 'Zanzibar festive escape', text: 'Beach villas with breakfast, free cancellation on most stays.', cta: 'See Zanzibar', dest: 'Zanzibar' }],
  weekend: ['mikocheni-comfort-i', 'tegeta-comfort', 'moshi-kili-view'], unique: ['arusha-safari-lodge', 'stone-town-suite', 'nungwi-beach-villa'],
});

function guestsLabel(q) { const g = q.adults + q.children.length; return `${q.adults} adult${q.adults > 1 ? 's' : ''}${q.children.length ? ` · ${q.children.length} child${q.children.length > 1 ? 'ren' : ''}` : ''} · ${q.rooms} room${q.rooms > 1 ? 's' : ''}`; }

export function searchBar(ctx, compact) {
  const q = ctx.q;
  return `<form id="sbar" class="card" style="padding:8px;border-radius:20px;${compact ? '' : 'box-shadow:0 20px 50px rgba(2,6,24,.35)'}">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px;align-items:end">
      <label class="f" style="padding:4px 8px"><span>${ic('pin')} Destination</span><input id="sDest" list="dests" value="${esc(q.dest)}" placeholder="Where are you going?" autocomplete="off"><datalist id="dests">${CITIES.map((c) => `<option value="${c[0]}">`).join('')}<option value="Masaki"><option value="Nungwi"><option value="Stone Town"></datalist></label>
      <label class="f" style="padding:4px 8px"><span>${ic('cal')} Check-in</span><input id="sIn" type="date" value="${q.checkIn}" min="${ctx.today}"></label>
      <label class="f" style="padding:4px 8px"><span>${ic('cal')} Check-out</span><input id="sOut" type="date" value="${q.checkOut}" min="${ctx.today}"></label>
      <div class="f" style="padding:4px 8px"><span>${ic('users')} Guests</span><button type="button" id="sGuests" class="btn g" style="justify-content:flex-start;border-radius:12px;min-height:48px;font-weight:500">${guestsLabel(q)}</button></div>
      <button class="btn p" style="min-height:52px;font-size:16px;margin:4px">${ic('search')}Search</button>
    </div>
    ${compact ? '' : `<div class="row" style="padding:10px 12px 4px;gap:20px"><label class="tog"><input type="checkbox" id="tEntire" ${q.entire ? 'checked' : ''}><i></i>Entire home or apartment</label><label class="tog"><input type="checkbox" id="tWork" ${q.work ? 'checked' : ''}><i></i>I'm travelling for work</label></div>`}
  </form>`;
}
function bindSearch(ctx) {
  const f = $('#sbar'); if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault(); const q = ctx.q;
    q.dest = $('#sDest').value.trim(); q.checkIn = $('#sIn').value; q.checkOut = $('#sOut').value;
    if (!q.checkIn || !q.checkOut || q.checkOut <= q.checkIn) { toast('Check-out must be after check-in'); return; }
    q.entire = $('#tEntire')?.checked ?? q.entire; q.work = $('#tWork')?.checked ?? q.work;
    ctx.go('search');
  });
  $('#sIn').addEventListener('change', (e) => { if ($('#sOut').value <= e.target.value) { $('#sOut').value = ctx.E.addDays(e.target.value, 1); } });
  $('#sGuests').addEventListener('click', () => guestSheet(ctx));
}
function guestSheet(ctx) {
  const q = ctx.q;
  sheet(`<div class="row between"><h3>Guests and rooms</h3><button class="btn g sm" data-close aria-label="Close">${ic('x')}</button></div>
    <div class="stack16" style="margin-top:16px">
      <div class="row between"><div><b>Adults</b><div class="xs muted">18 or older</div></div>${stepper('adults', q.adults, 1, 16)}</div>
      <div class="row between"><div><b>Children</b><div class="xs muted">0–17, ages set prices</div></div>${stepper('kids', q.children.length, 0, 8)}</div>
      <div id="ages" class="grid g4" style="gap:8px"></div>
      <div class="row between"><div><b>Rooms</b></div>${stepper('rooms', q.rooms, 1, 6)}</div>
      <button class="btn p w" data-close id="gDone">Done</button></div>`, (el) => {
    const draw = () => { $('#ages', el).innerHTML = q.children.map((a, i) => `<label class="f"><span>Child ${i + 1} age</span><select data-age="${i}">${Array.from({ length: 18 }, (_, n) => `<option ${n === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join(''); };
    draw();
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-step] button'); if (!b) return; const st = b.parentElement; const v = st.querySelector('b'); const n = Math.min(+st.dataset.max, Math.max(+st.dataset.min, +v.textContent + +b.dataset.d)); v.textContent = n;
      if (st.dataset.step === 'adults') q.adults = n; if (st.dataset.step === 'rooms') q.rooms = n;
      if (st.dataset.step === 'kids') { while (q.children.length < n) q.children.push(8); q.children.length = n; draw(); } });
    el.addEventListener('change', (e) => { if (e.target.dataset.age) q.children[+e.target.dataset.age] = +e.target.value; });
    $('#gDone', el).addEventListener('click', () => ctx.render());
  });
}

// ---------------- HOME ----------------
export function home(ctx) {
  const S = ctx.S, C = content(S);
  const open = S.properties.filter((p) => p.status === 'open');
  const best = (p) => search(S, { ...ctx.q, dest: p.name, member: S.me.signedIn, today: ctx.today })[0]?.best;
  const cards = (ids) => ids.map((id) => S.properties.find((p) => p.id === id)).filter((p) => p && p.status === 'open').map((p) => listingCard(p, S, best(p))).join('');
  const loved = [...open].sort((a, b) => reviewScore(b, S).avg - reviewScore(a, S).avg).slice(0, 4).map((p) => p.id);
  return `
  <style>.hero{position:relative;background:var(--night);color:#fff;overflow:hidden}.hero .art{position:absolute;inset:0}.hero .art svg{width:100%;height:100%}.hero::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,rgba(2,6,24,.92) 0%,rgba(2,6,24,.7) 45%,rgba(2,6,24,.15) 100%)}.hero .wrap{z-index:1}.hero .wrap{position:relative;padding-top:clamp(40px,7vw,88px);padding-bottom:clamp(32px,5vw,64px)}.hero h1{color:#fff;max-width:14ch}.hero p{color:#CBD5E1;max-width:52ch;margin:12px 0 24px;font-size:17px}
  .city{position:relative;border-radius:var(--r-card);overflow:hidden;aspect-ratio:4/3;display:block;text-decoration:none}.city svg{position:absolute;inset:0;width:100%;height:100%}.city div{position:absolute;left:0;right:0;bottom:0;padding:16px;background:linear-gradient(transparent,rgba(2,6,24,.75));color:#fff}
  .type{display:flex;flex-direction:column;gap:10px;align-items:flex-start;padding:20px;text-decoration:none}.type .ico{width:48px;height:48px;border-radius:14px;background:var(--tint);color:var(--red);display:grid;place-items:center}
  .offer{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:end;padding:24px;min-height:160px;background:linear-gradient(135deg,var(--card),var(--tint))}</style>
  <section class="hero"><div class="art" aria-hidden="true">${scene('beach', 4, 1)}</div><div class="wrap">
    <span class="badge rd" style="background:#fff">Local first · Pay in shillings with nTZS</span>
    <h1 style="margin-top:14px">Karibu, find your next stay</h1>
    <p>Apartments, villas and lodges across Tanzania. Book in seconds, pay by M-Pesa, Airtel Money, Mixx or card — money stays with Tanzanian hosts.</p>
    ${searchBar(ctx)}
  </div></section>
  <div class="wrap">
    <section class="sec"><div class="row between"><h2>Offers</h2><span class="muted small">Promotions, deals and special offers for you</span></div>
      <div class="grid g2" style="margin-top:16px">${C.offers.map((o) => `<div class="card offer"><div class="stack"><span class="badge rd">${ic('tag')} Seasonal deal</span><h3>${esc(o.title)}</h3><p class="muted">${esc(o.text)}</p></div><button class="btn s" data-dest="${esc(o.dest)}">${esc(o.cta)}</button></div>`).join('')}</div></section>
    <section class="sec"><h2>Browse by property type</h2><div class="grid g4" style="margin-top:16px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${TYPES.map(([t, i]) => `<a class="card type" href="#search" data-type="${t}"><span class="ico">${ic(i)}</span><b>${({ Apartment: 'Apartments', Homes: 'Homes', Hotel: 'Hotels & B&Bs', Lodge: 'Lodges', Villa: 'Villas' })[t]}</b><span class="xs muted">${open.filter((p) => p.type === t).length} properties</span></a>`).join('')}</div></section>
    <section class="sec"><h2>Explore Tanzania</h2><p class="muted">These popular destinations have a lot to offer</p><div class="grid g4" style="margin-top:16px">${CITIES.map(([c, v, pal]) => `<a class="city" href="#search" data-dest="${c}">${scene(v, pal, 2)}<div><h3 style="color:#fff">${c}</h3><span class="small">${open.filter((p) => p.city === c).length} properties</span></div></a>`).join('')}</div></section>
    <section class="sec"><h2>Quick and easy trip planner</h2><p class="muted">Pick a vibe and explore Tanzania's top destinations</p>
      <div class="chips" style="margin:16px 0" role="tablist">${VIBES.map(([v, i, l], k) => `<button class="chip ${k === 0 ? 'on' : ''}" data-vibe="${v}" role="tab">${ic(i)}${l}</button>`).join('')}</div>
      <div id="vibeGrid" class="grid g4"></div></section>
    <section class="sec"><h2>Stay at our top unique properties</h2><p class="muted">From safari tents to Stone Town heritage houses</p><div class="grid g3" style="margin-top:16px">${cards(C.unique)}</div></section>
    <section class="sec"><h2>Deals for the weekend</h2><p class="muted">Save on stays for ${fmtDate(ctx.q.checkIn)} – ${fmtDate(ctx.q.checkOut)}</p><div class="grid g3" style="margin-top:16px">${cards(C.weekend)}</div></section>
    <section class="sec"><h2>Homes guests love</h2><div class="grid g4" style="margin-top:16px">${cards(loved)}</div></section>
    <section class="sec"><div class="card pad row between" style="background:var(--night);color:#fff;border:0">
      <div class="stack"><span class="badge rd" style="background:#fff">${ic('gift')} ShortStay Rewards</span><h2 style="color:#fff">${S.me.signedIn ? 'You’re getting member prices' : 'Sign in, save money'}</h2><p style="color:#CBD5E1">${S.me.signedIn ? `Signed-in guests save ${S.config.memberPct}% at participating stays. It’s already applied to your prices.` : `Save ${S.config.memberPct}% or more at participating properties — just look for the member price.`}</p></div>
      ${S.me.signedIn ? `<a class="btn s" href="#trips">My trips</a>` : `<button class="btn p" id="signIn2">Sign in or register</button>`}</div></section>
  </div>`;
}

// ---------------- RESULTS ----------------
const F = { budget: 400, free: false, breakfast: false, wifi: false, parking: false, pool: false, types: [], score: 0, sort: 'rec', map: false };
export function results(ctx) {
  const S = ctx.S;
  let rows = search(S, { ...ctx.q, member: S.me.signedIn, today: ctx.today });
  if (ctx.q.entire) rows = rows.filter((r) => r.p.type !== 'Hotel');
  const fac = (p, w) => Object.values(p.facilities).flat().some((x) => x.toLowerCase().includes(w));
  rows = rows.filter((r) => (!r.best || r.best.subtotalUSD / r.best.nights <= F.budget) && (!F.free || r.p.ratePlans.some((x) => x.type === 'standard')) && (!F.breakfast || r.p.ratePlans.some((x) => /breakfast/i.test(x.meals))) && (!F.wifi || fac(r.p, 'wifi')) && (!F.parking || fac(r.p, 'parking')) && (!F.pool || fac(r.p, 'pool')) && (!F.types.length || F.types.includes(r.p.type)) && reviewScore(r.p, S).avg >= F.score);
  const sorters = { rec: (a, b) => (b.available - a.available) || reviewScore(b.p, S).avg * Math.log(2 + reviewScore(b.p, S).n) - reviewScore(a.p, S).avg * Math.log(2 + reviewScore(a.p, S).n), low: (a, b) => (a.best?.subtotalUSD ?? 1e9) - (b.best?.subtotalUSD ?? 1e9), score: (a, b) => reviewScore(b.p, S).avg - reviewScore(a.p, S).avg };
  rows.sort(sorters[F.sort]);
  const n = ctx.q.checkOut > ctx.q.checkIn ? nightsBetween(ctx.q.checkIn, ctx.q.checkOut).length : 0;
  const cb = (k, l) => `<label class="row" style="gap:10px;min-height:36px;cursor:pointer"><input type="checkbox" data-f="${k}" ${F[k] ? 'checked' : ''} style="width:20px;min-height:20px"> ${l}</label>`;
  const filters = `<div class="stack16"><div><div class="lab">Your budget (per night)</div><input type="range" min="30" max="400" step="10" value="${F.budget}" data-f="budget" aria-label="Budget per night" style="padding:0;min-height:32px;border:0"><div class="row between small"><span>Up to <b>${usd(F.budget)}</b></span><span class="tzs">~ ${tzs(F.budget * S.config.fx)}</span></div></div>
    <div><div class="lab">Popular filters</div>${cb('free', 'Free cancellation')}${cb('breakfast', 'Breakfast included')}${cb('wifi', 'Free WiFi')}${cb('parking', 'Parking')}${cb('pool', 'Swimming pool')}</div>
    <div><div class="lab">Property type</div>${TYPES.map(([t]) => `<label class="row" style="gap:10px;min-height:36px;cursor:pointer"><input type="checkbox" data-type-f="${t}" ${F.types.includes(t) ? 'checked' : ''} style="width:20px;min-height:20px"> ${t}</label>`).join('')}</div>
    <div><div class="lab">Review score</div><div class="chips" style="flex-wrap:wrap">${[[0, 'Any'], [8, '8+ Very good'], [9, '9+ Superb']].map(([v, l]) => `<button class="chip ${F.score === v ? 'on' : ''}" data-score="${v}">${l}</button>`).join('')}</div></div></div>`;
  return `<style>.res{display:grid;grid-template-columns:280px minmax(0,1fr);gap:24px}.fl{position:sticky;top:84px;align-self:start}.rc2{display:grid;grid-template-columns:240px minmax(0,1fr) auto;gap:18px;padding:12px;align-items:stretch}.rc2 .ph{aspect-ratio:4/3}
  @media(max-width:900px){.res{grid-template-columns:1fr}.fl{display:none}.rc2{grid-template-columns:140px minmax(0,1fr)}.rc2 .pr{grid-column:1/-1;text-align:left!important;flex-direction:row!important;align-items:center!important}}
  .mapbox{position:relative;height:min(70vh,560px);border-radius:var(--r-card);overflow:hidden;background:light-dark(#CFE8F3,#0f2a3a)}.mapbox svg{width:100%;height:100%}.pinb{cursor:pointer}</style>
  <div class="wrap sec" style="padding-top:20px">${searchBar(ctx, true)}
  <div class="res" style="margin-top:20px"><aside class="fl card pad"><div class="row between" style="margin-bottom:12px"><h3 style="font-size:18px">Filter by</h3><button class="link" id="clearF">Clear</button></div>${filters}</aside>
  <section><div class="row between" style="margin-bottom:12px"><div><h2 style="font-size:24px">${esc(ctx.q.dest || 'Tanzania')}: ${rows.length} propert${rows.length === 1 ? 'y' : 'ies'} found</h2><div class="small muted">${fmtDate(ctx.q.checkIn)} – ${fmtDate(ctx.q.checkOut)} · ${n} night${n === 1 ? '' : 's'} · ${guestsLabel(ctx.q)}${ctx.q.work ? ' · Work trip' : ''}</div></div>
    <div class="row"><button class="btn g sm" id="refine">${ic('filter')}Refine search</button><label class="row small" style="gap:6px"><span class="muted">Sort</span><select id="sort" style="min-height:40px;width:auto">${[['rec', 'Recommended'], ['low', 'Price (lowest first)'], ['score', 'Review score']].map(([v, l]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button class="btn ${F.map ? 'd' : 's'} sm" id="mapT">${ic('map')}${F.map ? 'Show list' : 'Show on map'}</button></div></div>
    <p class="xs muted" style="margin-bottom:12px">${ic('help')} “Recommended” ranks by availability for your dates, then review score weighted by number of reviews. No paid boosts in the pilot; any future boost will carry an “Ad” label.</p>
    ${F.map ? `<div class="mapbox card" id="map"></div><p class="xs muted" style="margin-top:8px">Schematic map. Production uses Google Maps JavaScript API with price pins.</p>` : rows.length ? `<div class="stack16">${rows.map((r) => resultRow(ctx, r)).join('')}</div>` : `<div class="card empty"><h3>No stays match</h3><p>Try other dates, fewer filters or a nearby destination.</p><button class="btn s" id="clearF2" style="margin-top:12px">Clear filters</button></div>`}
  </section></div></div>`;
}
function resultRow(ctx, { p, best }) {
  const S = ctx.S, rs = reviewScore(p, S);
  const deal = best?.steps.find((s) => s.label === 'Launch deal' || s.label === 'Member price');
  const plan = best?.plan;
  return `<article class="card rc2"><a href="#stay-${esc(p.id)}">${photo(p, 0, `<span class="badge dk">${esc(p.type)}</span>`)}</a>
    <div class="stack" style="padding:4px 0"><a href="#stay-${esc(p.id)}" style="text-decoration:none"><h3 style="font-size:19px">${esc(p.name)} <span class="star small">${'★'.repeat(p.quality)}</span></h3></a>
      <div class="small"><span style="color:var(--red)">${ic('pin')} ${esc(p.area)}, ${esc(p.city)}</span> · <span class="muted">${esc(p.number)}</span></div>
      ${best ? `<div class="small"><b>${esc(best.room.name)}</b><div class="muted xs">${esc(best.room.beds.join(' · '))}</div></div>` : ''}
      <div class="row" style="gap:6px">${plan?.type === 'standard' ? `<span class="badge gr">${ic('check')}Free cancellation</span>` : ''}${plan && /breakfast/i.test(plan.meals) ? `<span class="badge gr">${ic('check')}Breakfast included</span>` : ''}${p.highlights.slice(0, 1).map((h) => `<span class="badge">${esc(h)}</span>`).join('')}</div></div>
    <div class="pr" style="display:flex;flex-direction:column;justify-content:space-between;align-items:flex-end;text-align:right;gap:12px;min-width:170px">
      <div class="row" style="gap:8px;flex-wrap:nowrap"><div class="xs"><b>${rs.n ? scoreWord(rs.avg) : 'New'}</b><div class="muted">${rs.n} reviews</div></div>${rs.n ? `<span class="score">${rs.avg.toFixed(1)}</span>` : ''}</div>
      ${best ? `<div>${deal ? `<span class="badge rd">${esc(deal.label)} −${deal.pct}%</span>` : ''}<div class="xs muted">${best.nights} nights, ${best.adults + best.children.length} guests</div>${money(best.subtotal, best.currency, ctx.S, { strike: deal ? best.wasTotal : 0 })}<div class="xs muted">+ city tax ${usd(best.cityTaxUSD)}</div><a class="btn p sm" style="margin-top:8px" href="#stay-${esc(p.id)}">See availability ${ic('right')}</a></div>` : `<div class="err">Sold out or closed for your dates</div><a class="btn g sm" href="#stay-${esc(p.id)}">View</a>`}
    </div></article>`;
}
function drawMap(ctx, rows) {
  const el = $('#map'); if (!el) return;
  const pts = rows.map((r) => r.p); const W = el.clientWidth, H = el.clientHeight;
  const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
  let [x0, x1, y0, y1] = pts.length ? [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)] : [29.3, 40.5, -11.8, -1];
  const padX = Math.max(.08, (x1 - x0) * .2), padY = Math.max(.08, (y1 - y0) * .2); x0 -= padX; x1 += padX; y0 -= padY; y1 += padY;
  const sc = Math.min(W / (x1 - x0), H / (y1 - y0)); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = (lng) => W / 2 + (lng - cx) * sc, Y = (lat) => H / 2 - (lat - cy) * sc;
  const TZ = [[30.5, -1], [33.9, -1], [37.6, -3], [39.2, -4.7], [38.8, -6], [39.3, -6.8], [39.5, -8], [39.4, -9.3], [40.4, -10.4], [37.5, -11.6], [35, -11.5], [34.6, -9.6], [33, -9.4], [32.9, -8.9], [31, -8.6], [30.5, -7.8], [29.6, -6], [29.4, -4.4], [30.7, -3.4], [30.5, -2.4]];
  const ZNZ = [[39.2, -5.72], [39.38, -5.85], [39.55, -6.3], [39.5, -6.45], [39.3, -6.3], [39.18, -6.05]];
  const poly = (a) => a.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const S = ctx.S;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of results"><polygon points="${poly(TZ)}" fill="light-dark(#F3EFE4,#1d2a3f)" stroke="#94A3B8"/><polygon points="${poly(ZNZ)}" fill="light-dark(#F3EFE4,#1d2a3f)" stroke="#94A3B8"/>
   ${rows.map((r) => { const x = X(r.p.lng), y = Y(r.p.lat); const label = r.best ? (S.me.currency === 'TZS' ? 'TZS ' + Math.round(r.best.subtotalTZS / r.best.nights / 1000) + 'k' : '$' + Math.round(r.best.subtotalUSD / r.best.nights)) : 'Full'; const w = label.length * 8 + 18;
     return `<g class="pinb" data-go="${esc(r.p.id)}" tabindex="0" role="link" aria-label="${esc(r.p.name)} ${label}"><rect x="${x - w / 2}" y="${y - 34}" width="${w}" height="26" rx="13" fill="${r.best ? '#0F172A' : '#94A3B8'}"/><path d="M${x - 5} ${y - 9}l5 7 5-7" fill="${r.best ? '#0F172A' : '#94A3B8'}"/><text x="${x}" y="${y - 16}" fill="#fff" text-anchor="middle" font-family="Outfit" font-weight="700" font-size="13">${label}</text></g>`; }).join('')}</svg>`;
  $$('[data-go]', el).forEach((g) => { const go = () => ctx.go('stay-' + g.dataset.go); g.addEventListener('click', go); g.addEventListener('keydown', (e) => e.key === 'Enter' && go()); });
}

// ---------------- PROPERTY PAGE ----------------
export function stay(ctx, id) {
  const S = ctx.S, p = S.properties.find((x) => x.id === id);
  if (!p) return `<div class="wrap sec"><div class="card empty"><h2>Listing not found</h2><a class="btn s" href="#search">Back to search</a></div></div>`;
  const q = ctx.q, rs = reviewScore(p, S), reviews = S.reviews.filter((r) => r.propertyId === p.id);
  const saved = S.wishlist.includes(p.id);
  const sel = ctx.sel && ctx.sel.p === p.id ? ctx.sel : (ctx.sel = { p: p.id, room: p.rooms[0].id, plan: p.ratePlans[0].id, qty: 1 });
  const rows = p.rooms.flatMap((r) => p.ratePlans.map((pl) => ({ r, pl, qt: quote(S, { propertyId: p.id, roomTypeId: r.id, ratePlanId: pl.id, checkIn: q.checkIn, checkOut: q.checkOut, adults: Math.min(q.adults, r.maxAdults), children: q.children, rooms: 1, member: S.me.signedIn, now: ctx.today }) })));
  const cur = rows.find((x) => x.r.id === sel.room && x.pl.id === sel.plan) || rows[0];
  const cats = reviews.length ? Object.keys(reviews[0].cats).map((k) => [k, reviews.reduce((s, r) => s + r.cats[k], 0) / reviews.length]) : [];
  const status = p.status === 'open' ? '<span class="badge gr">Open · Bookable</span>' : `<span class="badge rd">${p.status === 'snoozed' ? 'Snoozed' : 'Closed'}</span>`;
  const freeTxt = (qt) => qt.plan.type === 'nonref' ? 'Non-refundable · full price on any cancellation' : `Free cancellation until ${fmtDate(qt.freeUntil)}`;
  return `<style>.pg{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:32px}.gal{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:1fr 1fr;gap:8px;height:clamp(260px,42vw,460px)}.gal .ph{aspect-ratio:auto;height:100%;border-radius:14px}.gal>:first-child{grid-row:1/3}.gal .more{position:relative}.gal .more b{position:absolute;inset:0;display:grid;place-items:center;background:rgba(2,6,24,.45);color:#fff;border-radius:14px;font-family:Outfit;font-size:18px}
  .bk{position:sticky;top:84px;align-self:start}.tabs{position:sticky;top:64px;z-index:5;background:var(--bg);border-bottom:1px solid var(--line);display:flex;gap:4px;overflow-x:auto}.tabs a{flex:none;padding:14px 12px;font:600 14px Inter;text-decoration:none;white-space:nowrap;color:var(--ink2)}.tabs a:hover{color:var(--ink)}
  .rt td{vertical-align:middle}.rt tr.on td{background:var(--tint)}.cat{display:grid;grid-template-columns:140px minmax(0,1fr) 36px;gap:10px;align-items:center;font-size:14px}.cat .bar i{background:var(--night)}
  .mbar{display:none}@media(max-width:960px){.pg{grid-template-columns:1fr}.bk{display:none}.mbar{display:flex;position:fixed;left:0;right:0;bottom:64px;z-index:35;background:var(--card);border-top:1px solid var(--line);padding:10px 16px;justify-content:space-between;align-items:center}.gal{grid-template-columns:1fr 1fr;grid-template-rows:2fr 1fr}.gal>:first-child{grid-column:1/3;grid-row:auto}.gal>:nth-child(n+4){display:none}}
  @media(min-width:641px) and (max-width:960px){.mbar{bottom:0}}</style>
  <div class="wrap" style="padding-top:20px">${searchBar(ctx, true)}
  <section id="overview" class="sec" style="padding-bottom:16px"><div class="row between" style="align-items:flex-start"><div class="stack" style="flex:1 1 400px">
    <div class="row" style="gap:8px"><span class="badge dk">${esc(p.type)}</span><span class="star">${'★'.repeat(p.quality)}</span><span class="xs muted">Quality rating ${p.quality} of 5</span>${status}</div>
    <h1 style="font-size:clamp(28px,4vw,40px)">${esc(p.name)}</h1>
    <div class="small"><span style="color:var(--red)">${ic('pin')} ${esc(p.address)}</span> · <span class="muted">Property no. ${esc(p.number)}</span> · <a class="link" href="#reviews-anchor" data-scroll="reviews">${ic('map')} Show map</a></div></div>
    <div class="row"><div class="row" style="gap:8px"><div class="xs" style="text-align:right"><b>${rs.n ? scoreWord(rs.avg) : 'New'}</b><div class="muted">${rs.n} reviews</div></div>${rs.n ? `<span class="score">${rs.avg.toFixed(1)}</span>` : ''}</div>
    <button class="btn g sm ${saved ? 'on' : ''}" data-save="${esc(p.id)}">${ic('heart')}${saved ? 'Saved' : 'Save'}</button><button class="btn g sm" id="shareBtn">${ic('share')}Share</button></div></div>
    <div class="gal" style="margin-top:16px">${[0, 1, 2, 3, 4].map((v) => v === 4 ? `<button class="more" id="allPhotos" style="border:0;padding:0;background:none;cursor:pointer">${photo(p, v)}<b>+ all photos</b></button>` : photo(p, v)).join('')}</div>
  </section>
  <nav class="tabs" aria-label="Sections">${[['overview', 'Overview'], ['rooms', 'Rooms & prices'], ['facilities', 'Facilities'], ['rules', 'House rules'], ['reviews', 'Reviews']].map(([a, l]) => `<a href="#stay-${esc(p.id)}" data-scroll="${a}">${l}</a>`).join('')}</nav>
  <div class="pg" style="margin-top:24px"><div class="stack24">
    <section class="grid" style="grid-template-columns:minmax(0,1fr)">
      <div class="row" style="gap:8px">${p.highlights.map((h) => `<span class="badge gr">${ic('check')}${esc(h)}</span>`).join('')}</div>
      <div class="stack"><h3>About this property</h3><p>${esc(p.about)}</p></div>
      <div class="grid g2" style="gap:16px"><div class="card pad16 stack"><div class="lab">The neighbourhood</div><p class="small">${esc(p.neighbourhood)}</p></div><div class="card pad16 stack"><div class="lab">The host</div><p class="small">${esc(p.host)}</p><p class="xs muted">Open since ${esc(p.openSince)} · Built ${esc(p.built)} · Host ${p.hostOnSite ? 'lives on site' : 'lives off site'} · Speaks ${esc(p.languages.join(', '))}</p></div></div>
    </section>
    <section id="rooms" class="stack"><h2>Availability</h2><p class="small muted">Prices for ${fmtDate(q.checkIn)} – ${fmtDate(q.checkOut)}, ${guestsLabel(q)}. Taxes and charges included except city tax.</p>
      <div class="card scroll"><table class="rt tstack"><thead><tr><th>Unit type</th><th>Sleeps</th><th class="n">Price for ${cur.qt.nights} nights</th><th>Your choices</th><th>Select</th></tr></thead><tbody>
      ${rows.map(({ r, pl, qt }) => { const on = r.id === sel.room && pl.id === sel.plan; const left = qt.ok ? Math.min(...qt.lines.map((l) => ctx.E.night(S, r, l.date).left)) : 0;
        return `<tr class="${on ? 'on' : ''}"><td><b>${esc(r.name)}</b><div class="xs muted">${esc(r.unitNo)} · ${r.size} m² · ${esc(r.bathrooms)}</div><div class="xs">${esc(r.beds.join(' · '))}</div><div class="xs muted">${esc(r.amenities.join(' · '))}</div></td>
        <td>${ic('users')} ${r.maxGuests}<div class="xs muted">${r.maxAdults} adults max</div></td>
        <td class="n">${qt.ok ? money(qt.subtotal, qt.currency, S, { strike: qt.steps.length ? qt.wasTotal : 0 }) + (qt.steps.length ? `<div class="xs">${qt.steps.map((s) => `<span class="badge rd">${esc(s.label)} −${s.pct}%</span>`).join(' ')}</div>` : '') + `<div class="xs muted">+ ${usd(qt.cityTaxUSD)} city tax</div>` : `<span class="err">${qt.reason === 'unavailable' ? 'Sold out ' + fmtDate(qt.unavailableDate) : qt.reason === 'dates' ? 'Choose dates' : 'Not bookable'}</span>`}</td>
        <td class="xs"><div class="${pl.type === 'nonref' ? '' : 'ok'}">${ic(pl.type === 'nonref' ? 'lock' : 'check')} ${qt.ok ? freeTxt(qt) : esc(pl.name)}</div><div>${esc(pl.meals)}</div><div class="muted">${pl.payNow ? 'Pay online with nTZS' : 'Pay at the property'}</div>${qt.ok && left <= 2 ? `<div class="err">Only ${left} left on our site</div>` : ''}</td>
        <td>${qt.ok ? `<button class="btn ${on ? 'p' : 'g'} sm" data-pick="${r.id}|${pl.id}">${on ? 'Selected' : 'Select'}</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div></section>
    <section id="facilities" class="stack"><h2>Facilities</h2><div class="grid g3" style="gap:16px">${Object.entries(p.facilities).map(([k, v]) => `<div><div class="lab" style="margin-bottom:6px">${esc(k)}</div>${v.map((x) => `<div class="small" style="padding:3px 0">${ic('check', 'ok')} ${esc(x)}</div>`).join('')}</div>`).join('')}</div></section>
    <section id="rules" class="stack"><h2>House rules</h2><div class="card"><table><tbody>
      <tr><td><b>${ic('clock')} Check-in</b></td><td>From ${p.checkIn[0]} to ${p.checkIn[1]}</td></tr><tr><td><b>${ic('clock')} Check-out</b></td><td>From ${p.checkOut[0]} to ${p.checkOut[1]}</td></tr>
      <tr><td><b>${ic('users')} Children</b></td><td>${p.childPolicy.map((b) => `${b.from}–${b.to} yrs: ${b.type === 'free' ? 'free' : b.type === 'pct' ? b.value + '% of the adult price per night' : usd(b.value) + ' per night'}`).join('; ')}</td></tr>
      <tr><td><b>${ic('paw')} Pets</b></td><td>${p.pets ? 'Allowed on request' : 'Not allowed'}</td></tr><tr><td><b>${ic('x')} Smoking / parties</b></td><td>${p.smoking ? 'Smoking allowed' : 'No smoking'} · ${p.parties ? 'Parties allowed' : 'No parties or events'}</td></tr>
      <tr><td><b>${ic('wallet')} Payment</b></td><td>nTZS via M-Pesa, Airtel Money, Mixx by Yas, HaloPesa or card (1 nTZS = 1 TZS)</td></tr>
      <tr><td><b>${ic('cal')} Long stays</b></td><td>Stays up to ${p.maxNights} nights · ${p.instant ? 'All guests can book instantly' : 'Guests request to book'}</td></tr>
      <tr><td><b>${ic('key')} Key collection</b></td><td class="muted">Shown after booking</td></tr></tbody></table></div></section>
    <section id="reviews" class="stack"><h2>Guest reviews</h2>
      <div class="row">${rs.n ? `<span class="score" style="height:40px;font-size:18px">${rs.avg.toFixed(1)}</span><b>${scoreWord(rs.avg)}</b><span class="muted">· ${rs.n} verified reviews</span>` : '<span class="muted">No reviews yet — only guests who stayed can review.</span>'}</div>
      ${cats.length ? `<div class="grid g2" style="gap:10px 32px">${cats.map(([k, v]) => `<div class="cat"><span>${esc(k)}</span><div class="bar"><i style="width:${v * 10}%"></i></div><b>${v.toFixed(1)}</b></div>`).join('')}</div>` : ''}
      <div class="grid g2" style="gap:16px">${reviews.map((r) => `<div class="card pad16 stack"><div class="row between"><b>${esc(r.guest)}</b><span class="score">${r.score.toFixed(1)}</span></div><p class="small"><span class="ok">${ic('check')}</span> ${esc(r.liked)}</p>${r.disliked ? `<p class="small muted">${ic('x')} ${esc(r.disliked)}</p>` : ''}${r.reply ? `<p class="xs" style="border-left:3px solid var(--line);padding-left:10px"><b>Host reply:</b> ${esc(r.reply)}</p>` : ''}<span class="xs muted">${fmtDate(r.date)} · verified stay</span></div>`).join('')}</div>
      <div class="card pad16 row between"><div class="row"><span class="badge am">${'★'.repeat(p.quality)} Quality rating</span><span class="xs muted">Set by ShortStay from facilities, services and size — never by the host.</span></div><span class="xs muted">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</span></div>
    </section>
  </div>
  <aside class="bk"><div class="card pad stack16" style="border:2px solid var(--line)">
    ${cur.qt.ok ? money(cur.qt.avgNight, cur.qt.currency, S, { per: '/ night', strike: cur.qt.steps.length ? cur.qt.baseNight : 0 }) : '<div class="err">Not available for these dates</div>'}
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:8px"><label class="f"><span>Check-in</span><input type="date" id="bIn" value="${q.checkIn}" min="${ctx.today}"></label><label class="f"><span>Check-out</span><input type="date" id="bOut" value="${q.checkOut}" min="${ctx.today}"></label></div>
    <div class="row between small"><span>${guestsLabel(q)}</span><button class="link" id="bGuests">Change</button></div>
    <div class="small"><b>${esc(cur.r.name)}</b> · ${esc(cur.pl.name)}</div>
    ${cur.qt.ok ? `<div class="small stack" style="gap:4px"><div class="row between"><span>${cur.qt.nights} nights</span><b>${S.me.currency === 'TZS' ? tzs(cur.qt.subtotalTZS) : usd(cur.qt.subtotalUSD)}</b></div><div class="row between muted xs"><span>City tax (not included)</span><span>${usd(cur.qt.cityTaxUSD)}</span></div></div>` : ''}
    <button class="btn p w" id="reserve" ${cur.qt.ok ? '' : 'disabled'}>I'll reserve</button>
    <div class="xs muted" style="text-align:center">${ic('shield')} You won't be charged yet</div>
    ${cur.qt.ok ? `<div class="xs ${cur.pl.type === 'nonref' ? '' : 'ok'}">${freeTxt(cur.qt)}</div>` : ''}
  </div></aside></div></div>
  <div class="mbar">${cur.qt.ok ? `<div>${money(cur.qt.subtotal, cur.qt.currency, S)}<div class="xs muted">${cur.qt.nights} nights</div></div>` : '<span class="err">Not available</span>'}<button class="btn p" id="reserveM" ${cur.qt.ok ? '' : 'disabled'}>Reserve</button></div>`;
}

export function help(ctx) {
  const S = ctx.S;
  return `<div class="wrap sec stack24" style="max-width:820px"><h1>Help and policies</h1>
  ${[['How do I pay?', 'Every booking is paid in Tanzanian shillings using nTZS, a shilling stablecoin from Neda Labs (1 nTZS = 1 TZS). You approve a push prompt on M-Pesa, Airtel Money, Mixx by Yas or HaloPesa, or pay by card. Funds stay in escrow until check-in.'],
    ['What is the StayPass?', 'After payment you get a StayToken pass with a QR code. Show it at reception or the door lock. It is also sent by WhatsApp and SMS.'],
    ['Cancellation', 'Each rate shows its own terms. Flexible rates are free to cancel until the date shown; after that 50% is charged and no-shows pay in full. Non-refundable rates are charged in full. Any booking cancelled within 24 hours of booking is free.'],
    ['City tax', `Dar es Salaam and Zanzibar charge city tax of US$${S.config.cityTaxUSD} per person per night. It is shown separately and paid at the property.`],
    ['Commission for hosts', `ShortStay charges hosts a single-digit commission of ${S.config.commissionPct}% on completed stays. Payouts are released to your nTZS wallet or by Selcom to your bank or mobile money at check-in.`],
    ['Reviews', 'Only guests with a completed stay can review. Hosts can reply publicly and report unfair reviews.']].map(([h, t]) => `<details class="card pad16"><summary class="o" style="font-weight:600;font-size:18px;cursor:pointer">${h}</summary><p class="muted" style="margin-top:8px">${t}</p></details>`).join('')}</div>`;
}

export function bind(ctx, name, param) {
  const S = ctx.S; bindSearch(ctx);
  $('#signIn2')?.addEventListener('click', () => { S.me.signedIn = true; ctx.render(); });
  $$('[data-dest]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); ctx.q.dest = b.dataset.dest; ctx.go('search'); }));
  $$('[data-type]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); F.types = [b.dataset.type]; ctx.q.dest = ''; ctx.go('search'); }));
  if (name === 'home') {
    const draw = (v) => { $('#vibeGrid').innerHTML = S.properties.filter((p) => p.status === 'open' && p.vibe === v).slice(0, 4).map((p) => listingCard(p, S, search(S, { ...ctx.q, dest: p.name, member: S.me.signedIn, today: ctx.today })[0]?.best)).join('') || '<p class="muted">No stays yet for this vibe.</p>'; $$('#vibeGrid [data-save]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); const i = S.wishlist.indexOf(b.dataset.save); i >= 0 ? S.wishlist.splice(i, 1) : S.wishlist.push(b.dataset.save); ctx.render(); })); };
    $$('[data-vibe]').forEach((c) => c.addEventListener('click', () => { $$('[data-vibe]').forEach((x) => x.classList.toggle('on', x === c)); draw(c.dataset.vibe); }));
    draw('beach');
  }
  if (name === 'search' || name === 'destinations') {
    const rer = () => ctx.render();
    $$('[data-f]').forEach((i) => i.addEventListener(i.type === 'range' ? 'change' : 'change', () => { F[i.dataset.f] = i.type === 'checkbox' ? i.checked : +i.value; rer(); }));
    $$('[data-type-f]').forEach((i) => i.addEventListener('change', () => { const t = i.dataset.typeF; F.types = i.checked ? [...F.types, t] : F.types.filter((x) => x !== t); rer(); }));
    $$('[data-score]').forEach((b) => b.addEventListener('click', () => { F.score = +b.dataset.score; rer(); }));
    const clear = () => { Object.assign(F, { budget: 400, free: false, breakfast: false, wifi: false, parking: false, pool: false, types: [], score: 0 }); rer(); };
    $('#clearF')?.addEventListener('click', clear); $('#clearF2')?.addEventListener('click', clear);
    $('#sort').addEventListener('change', (e) => { F.sort = e.target.value; rer(); });
    $('#mapT').addEventListener('click', () => { F.map = !F.map; rer(); });
    $('#refine').addEventListener('click', () => { const fl = $('.fl').innerHTML; sheet(`<div class="row between"><h3>Refine search</h3><button class="btn g sm" data-close>${ic('x')}</button></div><div style="margin-top:16px">${fl}</div><button class="btn p w" data-close style="margin-top:16px">Show results</button>`, (el) => {
      el.addEventListener('change', (e) => { const i = e.target; if (i.dataset.f) F[i.dataset.f] = i.type === 'checkbox' ? i.checked : +i.value; if (i.dataset.typeF) { const t = i.dataset.typeF; F.types = i.checked ? [...F.types, t] : F.types.filter((x) => x !== t); } });
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-score]'); if (b) { F.score = +b.dataset.score; $$('[data-score]', el).forEach((x) => x.classList.toggle('on', x === b)); } if (e.target.closest('[data-close]')) setTimeout(rer); }); }); });
    if (F.map) { let rows = search(S, { ...ctx.q, member: S.me.signedIn, today: ctx.today }); const ro = new ResizeObserver(() => drawMap(ctx, rows)); ro.observe($('#map')); }
  }
  if (name === 'stay') {
    const p = S.properties.find((x) => x.id === param); if (!p) return;
    $$('[data-scroll]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(a.dataset.scroll)?.scrollIntoView({ behavior: 'smooth' }); }));
    $$('[data-pick]').forEach((b) => b.addEventListener('click', () => { const [r, pl] = b.dataset.pick.split('|'); Object.assign(ctx.sel, { room: r, plan: pl }); const y = scrollY; ctx.render(); scrollTo(0, y); }));
    const dates = () => { const a = $('#bIn').value, b = $('#bOut').value; if (a && b && b > a) { ctx.q.checkIn = a; ctx.q.checkOut = b; const y = scrollY; ctx.render(); scrollTo(0, y); } else toast('Check-out must be after check-in'); };
    $('#bIn')?.addEventListener('change', dates); $('#bOut')?.addEventListener('change', dates);
    $('#bGuests')?.addEventListener('click', () => guestSheet(ctx));
    const go = () => { ctx.co = { propertyId: p.id, roomTypeId: ctx.sel.room, ratePlanId: ctx.sel.plan, checkIn: ctx.q.checkIn, checkOut: ctx.q.checkOut, adults: ctx.q.adults, children: [...ctx.q.children], rooms: 1, pass: 'night', step: 0, guest: {}, extras: {} }; ctx.go('checkout'); };
    $('#reserve')?.addEventListener('click', go); $('#reserveM')?.addEventListener('click', go);
    $('#shareBtn')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(`https://shortstay.com/stays/${p.id}`); toast('Link copied — share it on WhatsApp'); } catch { toast('shortstay.com/stays/' + p.id); } });
    $('#allPhotos')?.addEventListener('click', () => sheet(`<div class="row between"><h3>${esc(p.name)} · photos</h3><button class="btn g sm" data-close>${ic('x')}</button></div><div class="grid g2" style="gap:10px;margin-top:16px">${['Living room', 'Exterior', 'Bedroom', 'Interior', 'View', 'Kitchen'].map((t, i) => `<figure style="margin:0">${photo(p, i)}<figcaption class="xs muted" style="margin-top:4px">${t}</figcaption></figure>`).join('')}</div>`));
  }
}
