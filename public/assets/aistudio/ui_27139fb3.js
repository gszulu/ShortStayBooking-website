// Shared UI helpers, icons and components (one library for public, host and admin).
import { toTZS, toUSD, reviewScore } from './engine.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/>',
  apt: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  hotel: '<path d="M2 20h20M4 20V8l8-5 8 5v12"/><path d="M9 20v-5h6v5M9 10h.01M15 10h.01"/>',
  tent: '<path d="M3.5 21 14 3M20.5 21 10 3M15.5 21 12 15l-3.5 6M2 21h20"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2ZM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7Z"/>',
  build: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v8h4M18 9h2a2 2 0 0 1 2 2v11h-4M10 6h4M10 10h4M10 14h4M10 18h4"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v7M14 20h3"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5Z"/>', map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15M15 6v15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', flag: '<path d="M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v11s-1 1-4 1-5-2-8-2-4 1-4 1"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  badge: '<path d="M3.9 8.6a2 2 0 0 1 1.4-2.4l1.5-.4.8-1.4a2 2 0 0 1 2.7-.7L12 4.4l1.7-.7a2 2 0 0 1 2.7.7l.8 1.4 1.5.4a2 2 0 0 1 1.4 2.4l-.4 1.5.8 1.4a2 2 0 0 1-.7 2.7l-1.4.8-.4 1.5a2 2 0 0 1-2.4 1.4l-1.5-.4L12 19.6l-1.4-.7"/><path d="m9 12 2 2 4-4"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', wifi: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 20 0M12 20h.01"/>',
  car: '<path d="M19 17h2v-5l-2-5H5L3 12v5h2M7 17h10"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', snow: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>', whats: '<path d="M3 21l1.6-5A9 9 0 1 1 8 19.4Z"/><path d="M9 10c0 3 2 5 5 5l1.5-1.5-2-1-1 1c-1 0-2.5-1.5-2.5-2.5l1-1-1-2Z"/>',
  swap: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>', lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>', bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2"/>',
  wave: '<path d="M2 6c3 0 3 2 6 2s3-2 6-2 3 2 6 2M2 12c3 0 3 2 6 2s3-2 6-2 3 2 6 2M2 18c3 0 3 2 6 2s3-2 6-2 3 2 6 2"/>', paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="4" cy="8" r="2"/><path d="M8 14a4 4 0 0 1 8 0c0 3-2 4-4 4s-4-1-4-4"/>',
  mount: '<path d="m8 3 4 8 5-5 5 15H2Z"/>', drama: '<path d="M2 10s3-3 3-8h14c0 5 3 8 3 8M12 22a8 8 0 0 0 8-8H4a8 8 0 0 0 8 8"/>', tag: '<path d="M12 2H2v10l9.3 9.3a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7" cy="7" r="1.5"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
};
export const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.help}</svg>`;

// Illustrated "photos": layered scenes by vibe, so listings look real without remote images.
const PAL = [['#FDE2C8', '#F59E7A', '#2C3E66'], ['#D7E8F7', '#8EB6E0', '#1E3A5F'], ['#E7F0DC', '#A8C98E', '#35522B'], ['#FFE9D1', '#F4B183', '#5B3A29'], ['#BEE9F2', '#4FB3C9', '#0E5D6E'], ['#F6E1C3', '#D9A36B', '#6B3E1F'], ['#CDEFF0', '#69C6C2', '#14555B'], ['#F8DDB0', '#E3A25B', '#6A4423'], ['#DCE6F5', '#9BB2D6', '#2F3F63']];
export function scene(vibe, pal = 0, variant = 0) {
  const [sky, mid, deep] = PAL[pal % PAL.length];
  const sunX = 60 + ((pal * 37 + variant * 53) % 280);
  let land = '';
  if (variant % 5 === 3) { // interior
    return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="${sky}"/><rect y="210" width="400" height="90" fill="${mid}" opacity=".55"/><rect x="40" y="40" width="150" height="120" rx="6" fill="#fff" opacity=".8"/><rect x="48" y="48" width="134" height="104" fill="${mid}" opacity=".5"/><rect x="220" y="150" width="150" height="70" rx="14" fill="${deep}"/><rect x="230" y="128" width="130" height="40" rx="12" fill="${deep}" opacity=".8"/><rect x="60" y="200" width="120" height="14" rx="7" fill="${deep}" opacity=".7"/><circle cx="330" cy="70" r="22" fill="#fff" opacity=".7"/><path d="M330 92v40" stroke="${deep}" stroke-width="3"/></svg>`;
  }
  if (vibe === 'beach') land = `<rect y="170" width="400" height="60" fill="${mid}"/><path d="M0 178c40-8 80 8 120 0s80-8 120 0 80 8 160 0" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/><path d="M0 225c80-20 200-25 400-5v80H0Z" fill="#F3DFB6"/><path d="M300 230c2-40 8-70 30-95" stroke="${deep}" stroke-width="6" fill="none"/><path d="M330 135c-30-5-45 8-50 18M330 135c-5-25 10-35 25-35M330 135c25-8 40 5 42 15M330 135c18 12 22 28 18 40" stroke="${deep}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  else if (vibe === 'safari') land = `<path d="M0 190 120 90l70 60 60-40 150 80v110H0Z" fill="${mid}" opacity=".8"/><path d="M90 110 120 90l25 22" fill="#fff" opacity=".85"/><path d="M0 220c100-25 250-25 400-5v85H0Z" fill="${deep}" opacity=".85"/><path d="M280 220v-30M250 190c20-12 40-12 60 0" stroke="${deep}" stroke-width="6" fill="none"/>`;
  else if (vibe === 'culture') land = `<rect x="40" y="110" width="90" height="140" fill="${mid}"/><rect x="140" y="80" width="110" height="170" fill="${deep}" opacity=".85"/><path d="M175 250v-55a20 20 0 0 1 40 0v55" fill="${sky}"/><rect x="260" y="130" width="100" height="120" fill="${mid}" opacity=".9"/><rect y="250" width="400" height="50" fill="${deep}"/>`;
  else land = `<rect x="30" y="100" width="70" height="150" fill="${mid}"/><rect x="110" y="60" width="80" height="190" fill="${deep}" opacity=".9"/><rect x="200" y="120" width="60" height="130" fill="${mid}" opacity=".9"/><rect x="270" y="80" width="90" height="170" fill="${deep}" opacity=".75"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${122 + (k % 2) * 30}" y="${80 + Math.floor(k / 2) * 40}" width="18" height="22" fill="#FFE8A3" opacity=".8"/>`).join('')}<rect y="250" width="400" height="50" fill="${deep}"/>`;
  return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g${pal}${variant}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky}"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="400" height="300" fill="url(#g${pal}${variant})"/><circle cx="${sunX}" cy="70" r="28" fill="#fff" opacity=".85"/>${land}</svg>`;
}
export const photo = (p, v = 0, extra = '') => `<div class="ph">${scene(p.vibe, p.palette, v)}${extra}</div>`;

// Money: USD big, ~TZS underneath (or TZS-first when preference is TZS).
export function money(amount, cur, S, { per = '', strike } = {}) {
  const fx = S.config.fx;
  const usd = toUSD(amount, cur, fx), tzs = toTZS(amount, cur, fx);
  const fu = (n) => 'US$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const ft = (n) => 'TZS ' + Math.round(n).toLocaleString('en-US');
  const wasStr = strike ? `<span class="was small">${S.me.currency === 'TZS' ? ft(toTZS(strike, cur, fx)) : fu(toUSD(strike, cur, fx))}</span> ` : '';
  if (S.me.currency === 'TZS') return `<div>${wasStr}<span class="price">${ft(tzs)}</span>${per ? `<span class="muted small"> ${per}</span>` : ''}</div><div class="tzs" style="color:var(--ink2)">~ ${fu(Math.round(usd))}</div>`;
  return `<div>${wasStr}<span class="price">${fu(Math.round(usd * 100) / 100)}</span>${per ? `<span class="muted small"> ${per}</span>` : ''}</div><div class="tzs">~ ${ft(tzs)}</div>`;
}
export const tzs = (n) => 'TZS ' + Math.round(n).toLocaleString('en-US');
export const usd = (n) => 'US$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDate = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-GB', o) : '';
export const scoreWord = (n) => n >= 9 ? 'Superb' : n >= 8.5 ? 'Excellent' : n >= 8 ? 'Very good' : n >= 7 ? 'Good' : 'Review score';

export function listingCard(p, S, best, { href } = {}) {
  const rs = reviewScore(p, S);
  const saved = S.wishlist.includes(p.id);
  const deal = best && best.steps.find((s) => s.label === 'Launch deal');
  return `<article class="card" style="overflow:hidden;border-radius:var(--r-card)">
    <div style="position:relative;padding:10px 10px 0"><a href="${href || '#stay-' + p.id}" style="text-decoration:none;display:block" aria-label="${esc(p.name)}">${photo(p, 0, `<span class="badge dk">${esc(p.type)}</span>`)}</a>
    <button class="heart ${saved ? 'on' : ''}" data-save="${esc(p.id)}" aria-label="${saved ? 'Remove from saved' : 'Save'}" style="position:absolute;right:20px;top:20px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:${saved ? 'var(--red)' : '#0F172A'};cursor:pointer;display:grid;place-items:center">${ic('heart')}</button></div>
    <a href="${href || '#stay-' + p.id}" style="text-decoration:none;display:block;padding:14px 18px 18px" class="stack">
      <div class="row between" style="align-items:flex-start;flex-wrap:nowrap"><div><h3 style="font-size:18px">${esc(p.name)}</h3><div class="muted small">${ic('pin')} ${esc(p.area)}, ${esc(p.city)}</div></div>${rs.n ? `<span class="score">${rs.avg.toFixed(1)}</span>` : '<span class="badge">New</span>'}</div>
      <div class="xs muted">${rs.n ? `${scoreWord(rs.avg)} · ${rs.n} reviews` : 'No reviews yet'} · <span class="star">${'★'.repeat(p.quality)}</span></div>
      <div class="row" style="gap:6px">${p.highlights.slice(0, 2).map((h) => `<span class="badge gr">${ic('check')}${esc(h)}</span>`).join('')}${deal ? `<span class="badge rd">${deal.pct}% off</span>` : ''}</div>
      ${best ? `<div style="text-align:right">${money(best.avgNight, best.currency, S, { per: '/ night', strike: deal ? best.baseNight : 0 })}<div class="xs muted">${best.nights} night${best.nights > 1 ? 's' : ''} · ${S.me.currency === 'TZS' ? tzs(best.subtotalTZS) : usd(best.subtotalUSD)} total</div></div>` : `<div class="xs err">Not available for your dates</div>`}
    </a></article>`;
}

export function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
export function sheet(html, onMount) {
  const s = document.createElement('div'); s.className = 'scrim';
  s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => s.remove();
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
  document.body.appendChild(s); onMount && onMount(s.firstElementChild, close);
  return close;
}
export const stepper = (name, val, min = 0, max = 16) => `<div class="stepper" data-step="${name}" data-min="${min}" data-max="${max}"><button type="button" data-d="-1" aria-label="Fewer">−</button><b>${val}</b><button type="button" data-d="1" aria-label="More">+</button></div>`;
export const progress = (steps, cur) => `<div class="prog" role="list">${steps.map((s, i) => `<span role="listitem" class="${i < cur ? 'done' : i === cur ? 'cur' : ''}">${i < cur ? ic('check') : ''}${esc(s)}</span>`).join('<span aria-hidden="true">›</span>')}</div>`;
