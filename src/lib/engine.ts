import type {
  AppState,
  Booking,
  ChildBand,
  PassType,
  Payout,
  Property,
  QuoteInput,
  QuoteResult,
  RoomType,
} from '../types/shortstay';

export const HOLD_MINUTES = 14;
export const PASSES: Record<PassType, { label: string; min: number; pct: number }> = {
  night: { label: 'Night', min: 1, pct: 0 },
  week: { label: 'Week', min: 7, pct: 10 },
  month: { label: 'Month', min: 28, pct: 20 },
};

const D = (s: string) => new Date(`${s}T00:00:00Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => {
  const d = D(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
export const nightsBetween = (a: string, b: string): string[] => {
  const out: string[] = [];
  for (let d = a; d < b; d = addDays(d, 1)) out.push(d);
  return out;
};
export const localToday = (now = new Date()): string => {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
};

export const normName = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function isNameUnique(state: AppState, name: string, exceptId?: string): boolean {
  const n = normName(name);
  if (!n) return false;
  return (
    !state.properties.some((p) => p.id !== exceptId && normName(p.name) === n) &&
    !state.applications.some((a) => a.id !== exceptId && a.status !== 'denied' && normName(a.data.name) === n)
  );
}

export function issuePropertyNumber(state: AppState, city3 = 'DAR'): string {
  state.counters[city3] = (state.counters[city3] || 100) + 1;
  return `MZ-${city3}-${String(state.counters[city3]).padStart(6, '0')}`;
}

export const unitNumber = (propNo: string, i: number) => `${propNo}-U${String(i + 1).padStart(2, '0')}`;

export function bookingRef(state: AppState, unitCode = 'A1'): string {
  state.counters.booking = (state.counters.booking || 1200) + 1;
  return `BK-${state.counters.booking.toString(36).toUpperCase().padStart(4, '0')}-${unitCode}`;
}

export const toTZS = (amt: number, cur: string, fx: number) =>
  cur === 'TZS' ? Math.round(amt) : Math.round((amt * fx) / 100) * 100;
export const toUSD = (amt: number, cur: string, fx: number) => (cur === 'USD' ? amt : amt / fx);
const r2 = (n: number) => Math.round(n * 100) / 100;

export function night(state: AppState, room: RoomType, date: string) {
  const o = state.availability[`${room.id}|${date}`] || {};
  const booked = state.bookings
    .filter(
      (b) =>
        b.roomTypeId === room.id &&
        (b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'pending') &&
        b.checkIn <= date &&
        date < b.checkOut
    )
    .reduce((s, b) => s + b.rooms, 0);
  const held = state.holds
    .filter((h) => h.roomTypeId === room.id && h.checkIn <= date && date < h.checkOut)
    .reduce((s, h) => s + h.rooms, 0);
  const total = o.rooms ?? room.count;
  return {
    date,
    price: o.price ?? room.base,
    closed: !!o.closed,
    minStay: o.minStay || 1,
    total,
    left: Math.max(0, total - booked - held),
  };
}

export function checkAvailability(
  state: AppState,
  { propertyId, roomTypeId, checkIn, checkOut, rooms = 1 }: Pick<QuoteInput, 'propertyId' | 'roomTypeId' | 'checkIn' | 'checkOut' | 'rooms'>
) {
  const p = state.properties.find((x) => x.id === propertyId);
  const room = p && p.rooms.find((r) => r.id === roomTypeId);
  if (!p || !room) return { ok: false as const, reason: 'not_found' };
  if (p.status !== 'open') return { ok: false as const, reason: p.status === 'snoozed' ? 'snoozed' : 'closed' };
  if (!checkIn || !checkOut || checkOut <= checkIn) return { ok: false as const, reason: 'dates' };
  const ns = nightsBetween(checkIn, checkOut).map((d) => night(state, room, d));
  if (p.availableFrom && checkIn < p.availableFrom) return { ok: false as const, reason: 'not_open_yet', nights: ns };
  if (ns.length > (p.maxNights || 90)) return { ok: false as const, reason: 'too_long', nights: ns };
  const bad = ns.find((n) => n.closed || n.left < rooms);
  if (bad) return { ok: false as const, reason: 'unavailable', date: bad.date, nights: ns };
  if (ns.length < ns[0].minStay) return { ok: false as const, reason: 'min_stay', minStay: ns[0].minStay, nights: ns };
  return { ok: true as const, nights: ns };
}

export function childCharge(policy: ChildBand[], age: number, adultNight: number): number {
  const band = (policy || []).find((b) => age >= b.from && age <= b.to);
  if (!band || band.type === 'free') return 0;
  if (band.type === 'pct') return (adultNight * (band.value || 0)) / 100;
  return band.value || 0;
}

export function quote(state: AppState, q: QuoteInput): QuoteResult {
  const cfg = state.config;
  const p = state.properties.find((x) => x.id === q.propertyId)!;
  const room = p.rooms.find((r) => r.id === q.roomTypeId)!;
  const plan = p.ratePlans.find((r) => r.id === q.ratePlanId) || p.ratePlans[0];
  const av = checkAvailability(state, q);
  const ns = av.nights || nightsBetween(q.checkIn, q.checkOut).map((d) => night(state, room, d));
  const adults = q.adults || 1;
  const kids = q.children || [];
  const rooms = q.rooms || 1;
  const N = ns.length;
  const steps: { label: string; pct: number }[] = [];
  const pass = q.pass && PASSES[q.pass];
  const losPct =
    pass && N >= pass.min
      ? q.pass === 'week'
        ? p.weeklyPct ?? pass.pct
        : q.pass === 'month'
          ? p.monthlyPct ?? pass.pct
          : 0
      : N >= 28
        ? p.monthlyPct ?? 20
        : N >= 7
          ? p.weeklyPct ?? 10
          : 0;
  const occPct = p.groupPricing && adults < room.maxAdults && adults === 1 ? p.singlePct ?? 10 : 0;
  const planPct = plan.type === 'nonref' ? plan.discount ?? 10 : 0;
  const launch =
    p.launchDeal &&
    p.launchDeal.on &&
    (p.launchDeal.left || 0) > 0 &&
    (!p.launchDeal.until || (q.now || '') <= p.launchDeal.until)
      ? p.launchDeal.pct || 0
      : 0;
  const memberPct = q.member && p.memberPrices ? cfg.memberPct : 0;
  if (occPct) steps.push({ label: '1 guest price', pct: occPct });
  if (planPct) steps.push({ label: 'Non-refundable', pct: planPct });
  if (losPct) steps.push({ label: N >= 28 ? 'Month pass' : 'Week pass', pct: losPct });
  if (launch) steps.push({ label: 'Launch deal', pct: launch });
  if (memberPct) steps.push({ label: 'Member price', pct: memberPct });
  const mult = steps.reduce((m, s) => m * (1 - s.pct / 100), 1);
  let was = 0;
  let sub = 0;
  let childTotal = 0;
  const lines = ns.map((n) => {
    const base = n.price;
    const price = r2(base * mult);
    const child = kids.reduce((s, a) => s + childCharge(p.childPolicy, a, price), 0);
    was += base * rooms;
    sub += price * rooms + child;
    childTotal += child;
    return { date: n.date, base, price };
  });
  sub = r2(sub);
  was = r2(was + childTotal);
  const payingGuests = adults + kids.filter((a) => a > 2).length;
  const cityTaxUSD = r2(cfg.cityTaxUSD * payingGuests * N);
  const cur = p.currency;
  const subTZS = toTZS(sub, cur, cfg.fx);
  const commissionTZS = Math.round((subTZS * cfg.commissionPct) / 100);
  const freeUntil = plan.type === 'nonref' ? null : addDays(q.checkIn, -(plan.freeCancelDays ?? 5));
  return {
    ok: av.ok,
    reason: 'reason' in av ? av.reason : undefined,
    unavailableDate: 'date' in av ? av.date : undefined,
    property: p,
    room,
    plan,
    nights: N,
    lines,
    rooms,
    adults,
    children: kids,
    currency: cur,
    steps,
    mult,
    wasTotal: was,
    subtotal: sub,
    avgNight: N ? r2(sub / N / rooms) : 0,
    baseNight: lines[0]?.base || room.base,
    cityTaxUSD,
    subtotalTZS: subTZS,
    subtotalUSD: r2(toUSD(sub, cur, cfg.fx)),
    commissionPct: cfg.commissionPct,
    commissionTZS,
    hostNetTZS: subTZS - commissionTZS,
    freeUntil,
    payNow: plan.payNow !== false,
  };
}

export function earnings(guestPrice: number, commissionPct: number) {
  const c = r2((guestPrice * commissionPct) / 100);
  return { guestPrice, commission: c, earnings: r2(guestPrice - c) };
}

export function releaseExpiredHolds(state: AppState, nowMs = Date.now()): number {
  const before = state.holds.length;
  state.holds = state.holds.filter((h) => h.expiresAt > nowMs);
  return before - state.holds.length;
}

export function createHold(state: AppState, q: QuoteInput, nowMs = Date.now()) {
  releaseExpiredHolds(state, nowMs);
  const qt = quote(state, q);
  if (!qt.ok) return { ok: false as const, reason: qt.reason, date: qt.unavailableDate };
  const hold = {
    id: 'H' + ++state.counters.hold,
    propertyId: q.propertyId,
    roomTypeId: q.roomTypeId,
    ratePlanId: qt.plan.id,
    checkIn: q.checkIn,
    checkOut: q.checkOut,
    rooms: qt.rooms,
    expiresAt: nowMs + HOLD_MINUTES * 60000,
    q,
  };
  state.holds.push(hold);
  return { ok: true as const, hold, quote: qt };
}

export function releaseHold(state: AppState, id: string) {
  state.holds = state.holds.filter((h) => h.id !== id);
}

export function confirmHold(
  state: AppState,
  holdId: string,
  guest: { name: string; email?: string; phone?: string; country?: string },
  payment: { method: string },
  nowMs = Date.now()
) {
  releaseExpiredHolds(state, nowMs);
  const h = state.holds.find((x) => x.id === holdId);
  if (!h) return { ok: false as const, reason: 'hold_expired' };
  state.holds = state.holds.filter((x) => x !== h);
  const qt = quote(state, h.q);
  if (!qt.ok) return { ok: false as const, reason: qt.reason };
  const p = qt.property;
  if (qt.steps.some((s) => s.label === 'Launch deal') && p.launchDeal.left) p.launchDeal.left -= 1;
  const booking: Booking = {
    ref: bookingRef(state, qt.room.code),
    propertyId: p.id,
    roomTypeId: h.roomTypeId,
    ratePlanId: h.ratePlanId,
    checkIn: h.checkIn,
    checkOut: h.checkOut,
    rooms: h.rooms,
    adults: qt.adults,
    children: qt.children,
    guest,
    payment: { ...payment, amountTZS: qt.subtotalTZS, escrow: 'unpaid' },
    totalTZS: qt.subtotalTZS,
    commissionTZS: qt.commissionTZS,
    hostNetTZS: qt.hostNetTZS,
    cityTaxUSD: qt.cityTaxUSD,
    freeUntil: qt.freeUntil,
    nonref: qt.plan.type === 'nonref',
    pass: h.q.pass || 'night',
    status: 'pending',
    bookedAt: nowMs,
    requests: h.q.requests || '',
    refundedTZS: 0,
  };
  state.bookings.push(booking);
  return { ok: true as const, booking };
}

export function cancellationFee(b: Pick<Booking, 'bookedAt' | 'nonref' | 'checkIn' | 'freeUntil'>, nowMs = Date.now(), todayIso = localToday(new Date(nowMs))) {
  if (nowMs - b.bookedAt < 24 * 3600 * 1000) return { pct: 0, why: 'Cancelled within 24 hours of booking' };
  if (b.nonref) return { pct: 100, why: 'Non-refundable rate' };
  if (todayIso >= b.checkIn) return { pct: 100, why: 'On or after arrival day' };
  if (b.freeUntil && todayIso <= b.freeUntil) return { pct: 0, why: 'Inside the free-cancellation window' };
  return { pct: 50, why: 'After the free-cancellation date: 50% charged' };
}

export function cancelBooking(state: AppState, ref: string, nowMs = Date.now(), todayIso?: string) {
  const b = state.bookings.find((x) => x.ref === ref);
  if (!b || !['pending', 'confirmed'].includes(b.status)) return { ok: false as const };
  const f = cancellationFee(b, nowMs, todayIso);
  const fee = Math.round((b.totalTZS * f.pct) / 100);
  b.status = 'cancelled';
  b.cancelFeeTZS = fee;
  b.refundTZS = b.payment.escrow === 'unpaid' ? 0 : b.totalTZS - fee;
  // Never mutate escrow here — refunds are requested and decided by Super Admin only
  return { ok: true as const, fee, refund: b.refundTZS, why: f.why };
}

export function releasePayout(state: AppState, ref: string, by = 'admin'): Payout | null {
  const b = state.bookings.find((x) => x.ref === ref);
  if (!b || b.payment.escrow !== 'held') return null;
  b.payment.escrow = 'released';
  const p = state.properties.find((x) => x.id === b.propertyId)!;
  const po: Payout = {
    id: 'PO-' + ++state.counters.payout,
    ref,
    hostId: p.hostId,
    propertyId: p.id,
    grossTZS: b.totalTZS,
    commissionTZS: b.commissionTZS,
    netTZS: b.hostNetTZS,
    method: p.payout?.method || 'Manual transfer',
    at: Date.now(),
    by,
  };
  state.payouts.push(po);
  return po;
}

export function search(
  state: AppState,
  s: { dest: string; checkIn: string; checkOut: string; adults?: number; children?: number[]; member?: boolean; today?: string }
) {
  const dest = normName(s.dest);
  const out: { p: Property; best: QuoteResult | null; available: boolean }[] = [];
  for (const p of state.properties) {
    if (p.status !== 'open') continue;
    if (p.approvalStatus && p.approvalStatus !== 'approved') continue;
    if (dest && !normName(p.city + p.area + p.name + p.region).includes(dest)) continue;
    const fit = p.rooms.filter((r) => r.maxGuests >= (s.adults || 1) + (s.children || []).length);
    if (!fit.length) continue;
    let best: QuoteResult | null = null;
    for (const r of fit) {
      for (const plan of p.ratePlans) {
        const qt = quote(state, {
          propertyId: p.id,
          roomTypeId: r.id,
          ratePlanId: plan.id,
          checkIn: s.checkIn,
          checkOut: s.checkOut,
          adults: s.adults,
          children: s.children,
          member: s.member,
          now: s.today,
        });
        if (qt.ok && (!best || qt.subtotal < best.subtotal)) best = qt;
      }
    }
    out.push({ p, best, available: !!best });
  }
  return out;
}

export const reviewScore = (p: Property, state: AppState) => {
  const rs = state.reviews.filter((r) => r.propertyId === p.id);
  const n = rs.length;
  return n
    ? { avg: Math.round((rs.reduce((s, r) => s + r.score, 0) / n) * 10) / 10, n }
    : { avg: 0, n: 0 };
};

export function canReview(state: AppState, ref: string, todayIso: string): boolean {
  const b = state.bookings.find((x) => x.ref === ref);
  return (
    !!b &&
    (b.status === 'confirmed' || b.status === 'completed') &&
    todayIso >= b.checkOut &&
    !state.reviews.some((r) => r.ref === ref)
  );
}

export function audit(state: AppState, actor: string, action: string, target: string) {
  state.audit.unshift({ at: Date.now(), actor, action, target });
}
