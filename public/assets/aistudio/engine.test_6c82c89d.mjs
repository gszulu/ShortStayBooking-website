import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { seed } from '../js/seed.js';

const T = '2026-12-05';
const S = () => seed(T);
const base = (o = {}) => ({ propertyId: 'masaki-comfort-ii', roomTypeId: 'mc2-2br', ratePlanId: 'flex', checkIn: '2026-12-20', checkOut: '2026-12-23', adults: 2, now: T, ...o });
const P = (s, id) => s.properties.find((p) => p.id === id);

test('property numbers are sequential, formatted and never reused', () => {
  const s = S();
  assert.equal(E.issuePropertyNumber(s, 'DAR'), 'MZ-DAR-000107');
  assert.equal(E.issuePropertyNumber(s, 'DAR'), 'MZ-DAR-000108');
  assert.equal(E.unitNumber('MZ-DAR-000123', 0), 'MZ-DAR-000123-U01');
});

test('name uniqueness ignores case and spacing', () => {
  const s = S();
  assert.equal(E.isNameUnique(s, 'masaki  COMFORT ii'), false);
  assert.equal(E.isNameUnique(s, 'Masaki Comfort VI'), true);
  assert.equal(E.isNameUnique(s, 'Oysterbay Garden Flat'), false, 'pending application names are reserved');
});

test('group-size pricing: 1 guest pays 10% less ($45 → $40.50)', () => {
  const s = S(); P(s, 'masaki-comfort-ii').rooms[0].base = 45;
  assert.equal(E.quote(s, base({ adults: 1, checkOut: '2026-12-21' })).avgNight, 40.5);
  assert.equal(E.quote(s, base({ adults: 2, checkOut: '2026-12-21' })).avgNight, 45);
});

test('non-refundable plan 10% off ($45 → $40.50)', () => {
  const s = S(); P(s, 'masaki-comfort-ii').rooms[0].base = 45;
  assert.equal(E.quote(s, base({ ratePlanId: 'nr', checkOut: '2026-12-21' })).avgNight, 40.5);
});

test('launch deal 20% ($45 → $36) and it counts down per booking', () => {
  const s = S(); const p = P(s, 'masaki-comfort-ii'); p.rooms[0].base = 45; p.launchDeal = { on: true, pct: 20, left: 1, until: '2027-03-01' };
  const q = base({ checkOut: '2026-12-21' });
  assert.equal(E.quote(s, q).avgNight, 36);
  const h = E.createHold(s, q, 0); E.confirmHold(s, h.hold.id, { name: 'A' }, { method: 'M-Pesa' }, 1000);
  assert.equal(p.launchDeal.left, 0);
  assert.equal(E.quote(s, base({ checkIn: '2026-12-25', checkOut: '2026-12-26' })).avgNight, 45);
});

test('TZS pass pricing: 220,000 × 3 nights = 660,000 TZS; week −10%, month −20%', () => {
  const s = S(); const q = { propertyId: 'masaki-comfort-apartments', roomTypeId: 'mca-a3', ratePlanId: 'flex', adults: 2, now: T };
  assert.equal(E.quote(s, { ...q, checkIn: '2026-12-18', checkOut: '2026-12-21', pass: 'night' }).subtotalTZS, 660000);
  assert.equal(E.quote(s, { ...q, checkIn: '2026-12-18', checkOut: '2026-12-25', pass: 'week' }).subtotalTZS, 220000 * 7 * 0.9);
  assert.equal(E.quote(s, { ...q, checkIn: '2027-01-02', checkOut: '2027-01-30', pass: 'month' }).subtotalTZS, 220000 * 28 * 0.8);
});

test('commission 8% and host net, live earnings helper', () => {
  const s = S();
  const qt = E.quote(s, { propertyId: 'masaki-comfort-apartments', roomTypeId: 'mca-a3', ratePlanId: 'flex', adults: 2, checkIn: '2026-12-18', checkOut: '2026-12-21', now: T });
  assert.equal(qt.commissionTZS, 52800); assert.equal(qt.hostNetTZS, 607200);
  assert.deepEqual(E.earnings(45, 15), { guestPrice: 45, commission: 6.75, earnings: 38.25 });
});

test('child bands: 0–2 free, 3–10 30%, 11–17 50% of the adult night', () => {
  const s = S(); P(s, 'masaki-comfort-ii').rooms[0].base = 100;
  const q = base({ checkOut: '2026-12-21', adults: 1, children: [1, 5, 12] });
  assert.equal(E.quote(s, { ...q, adults: 2, children: [1] }).subtotal, 100);
  assert.equal(E.quote(s, { ...q, adults: 2, children: [5] }).subtotal, 130);
  assert.equal(E.quote(s, { ...q, adults: 2, children: [12] }).subtotal, 150);
});

test('city tax is US$1.5 per paying guest per night, not included', () => {
  const s = S();
  assert.equal(E.quote(s, base({ adults: 2, children: [1] })).cityTaxUSD, 9);
});

test('no double booking: holds consume inventory, expiry releases it', () => {
  const s = S(); const q = base();
  const a = E.createHold(s, q, 0);
  assert.ok(a.ok);
  const b = E.createHold(s, q, 1000);
  assert.equal(b.ok, false); assert.equal(b.reason, 'unavailable');
  const later = 15 * 60000;
  const c = E.createHold(s, q, later);
  assert.ok(c.ok, 'after 14 minutes the first hold expired');
  assert.equal(E.confirmHold(s, a.hold.id, {}, {}, later).reason, 'hold_expired');
  assert.ok(E.confirmHold(s, c.hold.id, { name: 'B' }, { method: 'M-Pesa' }, later + 1000).ok);
  assert.equal(E.createHold(s, q, later + 2000).ok, false);
});

test('booking needs every night open; closed date blocks', () => {
  const s = S(); s.availability['mc2-2br|2026-12-21'] = { closed: true };
  const r = E.checkAvailability(s, base());
  assert.equal(r.ok, false); assert.equal(r.date, '2026-12-21');
});

test('snoozed listings cannot be booked or searched', () => {
  const s = S(); P(s, 'masaki-comfort-ii').status = 'snoozed';
  assert.equal(E.checkAvailability(s, base()).reason, 'snoozed');
  assert.ok(!E.search(s, { dest: 'Masaki', checkIn: '2026-12-20', checkOut: '2026-12-23', adults: 2 }).some((r) => r.p.id === 'masaki-comfort-ii'));
});

test('cancellation: 24h free, free window, 50% after, non-refundable 100%', () => {
  const day = 864e5;
  const b = { bookedAt: 0, nonref: false, checkIn: '2026-12-20', freeUntil: '2026-12-13' };
  assert.equal(E.cancellationFee(b, day / 2, '2026-12-19').pct, 0);
  assert.equal(E.cancellationFee(b, 2 * day, '2026-12-10').pct, 0);
  assert.equal(E.cancellationFee(b, 2 * day, '2026-12-15').pct, 50);
  assert.equal(E.cancellationFee(b, 2 * day, '2026-12-20').pct, 100);
  assert.equal(E.cancellationFee({ ...b, nonref: true }, 2 * day, '2026-12-10').pct, 100);
});

test('payout release happens once', () => {
  const s = S();
  assert.ok(E.releasePayout(s, 'BK-00ZQ-A3'));
  assert.equal(E.releasePayout(s, 'BK-00ZQ-A3'), null);
});
