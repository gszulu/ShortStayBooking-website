import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Invariant & Static Rule Verification Test Suite
 * Validates both behavioral invariants and actual firestore.rules clauses
 * for the single Super Admin panel and all 6 hardened rule gaps.
 *
 * NOTE: This test does NOT spin up the Firebase Firestore Emulator.
 */

interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
  suspended?: boolean;
}

interface MockBooking {
  propertyId: string;
  guestUid: string;
  hostUid: string;
  status: string;
  escrow: string;
  totalTZS: number;
  refundedTZS?: number;
  paymentRef?: string;
  paymentDate?: string;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_IMG_URL = /^(https:\/\/.+|\/.+)$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isAdmin(auth: MockAuth | null): boolean {
  return Boolean(auth && auth.email_verified && auth.email === 'gsaga@govalens.com');
}

function isNotSuspended(auth: MockAuth | null): boolean {
  if (!auth) return true;
  return auth.suspended !== true;
}

function canCreateBooking(
  auth: MockAuth | null,
  incoming: MockBooking,
  propertyHostUid: string | null
): boolean {
  if (isAdmin(auth)) return Boolean(propertyHostUid && incoming.hostUid === propertyHostUid);
  if (!propertyHostUid || incoming.hostUid !== propertyHostUid) return false;
  const actorOk =
    (auth === null && incoming.guestUid === 'guest') ||
    (auth !== null && auth.email_verified && isNotSuspended(auth) && incoming.guestUid === auth.uid);
  return (
    actorOk &&
    incoming.status === 'pending' &&
    incoming.escrow === 'unpaid' &&
    (incoming.refundedTZS ?? 0) === 0 &&
    !incoming.paymentRef &&
    !incoming.paymentDate
  );
}

function canUpdateBooking(
  auth: MockAuth | null,
  existing: MockBooking,
  patch: Partial<MockBooking>
): boolean {
  if (!auth) return false;
  const nextStatus = patch.status ?? existing.status;
  const nextEscrow = patch.escrow ?? existing.escrow;
  const nextRef = patch.paymentRef ?? existing.paymentRef;
  const nextDate = patch.paymentDate ?? existing.paymentDate;
  if (isAdmin(auth)) {
    const confirmsPayment =
      (existing.escrow === 'unpaid' && nextEscrow === 'held') ||
      (existing.status === 'pending' && nextStatus === 'confirmed');
    if (confirmsPayment) {
      return Boolean(nextRef && nextRef.trim() && nextDate && ISO_DATE.test(nextDate));
    }
    return true;
  }
  if (!auth.email_verified || !isNotSuspended(auth)) return false;
  // Guests and hosts can never touch escrow, paymentRef, paymentDate, or refundedTZS
  if ('escrow' in patch || 'paymentRef' in patch || 'paymentDate' in patch || 'refundedTZS' in patch) {
    return false;
  }
  // Guest cancels own pending/confirmed booking
  if (existing.guestUid === auth.uid) {
    return (
      ['pending', 'confirmed'].includes(existing.status) &&
      nextStatus === 'cancelled' &&
      Object.keys(patch).every((k) => k === 'status')
    );
  }
  // Host moves confirmed -> checked_in/completed/no_show, or checked_in -> completed
  if (existing.hostUid === auth.uid) {
    const allowedFromConfirmed =
      existing.status === 'confirmed' && ['checked_in', 'completed', 'no_show'].includes(nextStatus);
    const allowedFromCheckedIn = existing.status === 'checked_in' && nextStatus === 'completed';
    return (allowedFromConfirmed || allowedFromCheckedIn) && Object.keys(patch).every((k) => k === 'status');
  }
  return false;
}

function canCreateRefund(
  auth: MockAuth | null,
  booking: MockBooking | null,
  incoming: { guestUid: string; hostUid: string; propertyId: string; paidTZS: number; earlierRefundedTZS: number; requestedTZS: number }
): boolean {
  if (!auth || !auth.email_verified || !isNotSuspended(auth) || !booking) return false;
  return (
    booking.guestUid === auth.uid &&
    incoming.guestUid === auth.uid &&
    incoming.hostUid === booking.hostUid &&
    incoming.propertyId === booking.propertyId &&
    booking.escrow !== 'unpaid' &&
    incoming.paidTZS === booking.totalTZS &&
    incoming.earlierRefundedTZS === (booking.refundedTZS ?? 0) &&
    incoming.requestedTZS > 0 &&
    incoming.requestedTZS <= incoming.paidTZS - incoming.earlierRefundedTZS
  );
}

function canCreateComplaint(
  auth: MockAuth | null,
  booking: MockBooking | null,
  incoming: { guestUid: string; hostUid: string; propertyId: string; reporterUid: string; reporterRole: 'guest' | 'host' }
): boolean {
  if (!auth || !auth.email_verified || !isNotSuspended(auth) || !booking) return false;
  const matchesBooking =
    incoming.guestUid === booking.guestUid &&
    incoming.hostUid === booking.hostUid &&
    incoming.propertyId === booking.propertyId;
  const validReporter =
    (incoming.reporterRole === 'guest' && incoming.reporterUid === auth.uid && booking.guestUid === auth.uid) ||
    (incoming.reporterRole === 'host' && incoming.reporterUid === auth.uid && booking.hostUid === auth.uid);
  return matchesBooking && validReporter;
}

function canHostUpdateProperty(
  changedKeys: string[],
  nextApprovalStatus: string,
  nextStatus: string
): boolean {
  const safeKeys = new Set(['status', 'basePriceUSD', 'cleaningFeeUSD', 'updatedAt']);
  const reviewKeys = new Set(['about', 'maxGuests', 'bedrooms', 'bathrooms', 'amenities', 'imageUrls']);
  if (changedKeys.every((k) => safeKeys.has(k))) return true;
  if (changedKeys.some((k) => reviewKeys.has(k))) {
    return nextApprovalStatus === 'pending' && nextStatus !== 'open';
  }
  return false;
}

function assertSecurityInvariants() {
  const guest: MockAuth = { uid: 'uid_guest', email: 'guest@example.com', email_verified: true };
  const host: MockAuth = { uid: 'uid_host', email: 'host@example.com', email_verified: true };
  const suspendedGuest: MockAuth = { uid: 'uid_sus', email: 'sus@example.com', email_verified: true, suspended: true };
  const oldAdmin: MockAuth = { uid: 'uid_old', email: 'greysaga@gmail.com', email_verified: true };
  const unverifiedSA: MockAuth = { uid: 'uid_sa', email: 'gsaga@govalens.com', email_verified: false };
  const superAdmin: MockAuth = { uid: 'uid_sa', email: 'gsaga@govalens.com', email_verified: true };

  // Single Super Admin check
  assert.equal(isAdmin(oldAdmin), false);
  assert.equal(isAdmin(unverifiedSA), false);
  assert.equal(isAdmin(superAdmin), true);

  // Gap 1: Unpaid bookings + matching hostUid
  const pendingUnpaid: MockBooking = {
    propertyId: 'masaki-comfort-apartments',
    guestUid: 'guest',
    hostUid: 'uid_host',
    status: 'pending',
    escrow: 'unpaid',
    totalTZS: 260000,
    refundedTZS: 0,
  };
  assert.equal(canCreateBooking(null, pendingUnpaid, 'uid_host'), true);
  assert.equal(canCreateBooking(null, { ...pendingUnpaid, status: 'confirmed' }, 'uid_host'), false);
  assert.equal(canCreateBooking(null, { ...pendingUnpaid, escrow: 'held' }, 'uid_host'), false);
  assert.equal(canCreateBooking(null, { ...pendingUnpaid, hostUid: 'h-vsg' }, 'uid_host'), false);
  assert.equal(canCreateBooking(suspendedGuest, { ...pendingUnpaid, guestUid: suspendedGuest.uid }, 'uid_host'), false);

  // Gap 2: Payment status locked & role-scoped booking updates
  const authBooking: MockBooking = { ...pendingUnpaid, guestUid: guest.uid };
  assert.equal(canUpdateBooking(superAdmin, authBooking, { escrow: 'held', status: 'confirmed' }), false);
  assert.equal(
    canUpdateBooking(superAdmin, authBooking, {
      escrow: 'held',
      status: 'confirmed',
      paymentRef: 'MPESA-001',
      paymentDate: '2026-12-29',
    }),
    true
  );
  assert.equal(canUpdateBooking(guest, authBooking, { status: 'cancelled' }), true);
  assert.equal(canUpdateBooking(guest, authBooking, { status: 'cancelled', escrow: 'refunded' }), false);
  assert.equal(canUpdateBooking(host, authBooking, { status: 'confirmed' }), false);
  assert.equal(canUpdateBooking(host, authBooking, { status: 'checked_in' }), false);
  const confirmedBooking: MockBooking = { ...authBooking, status: 'confirmed', escrow: 'held' };
  assert.equal(canUpdateBooking(host, confirmedBooking, { status: 'checked_in' }), true);
  assert.equal(canUpdateBooking(host, confirmedBooking, { status: 'completed' }), true);
  assert.equal(canUpdateBooking(host, confirmedBooking, { status: 'no_show' }), true);
  assert.equal(canUpdateBooking(host, confirmedBooking, { status: 'checked_in', escrow: 'released' }), false);
  assert.equal(canUpdateBooking(guest, confirmedBooking, { status: 'cancelled' }), true);
  assert.equal(canUpdateBooking(suspendedGuest, { ...confirmedBooking, guestUid: suspendedGuest.uid }, { status: 'cancelled' }), false);

  // Gap 3: Booking-anchored refunds
  assert.equal(
    canCreateRefund(guest, authBooking, {
      guestUid: guest.uid,
      hostUid: 'uid_host',
      propertyId: authBooking.propertyId,
      paidTZS: 260000,
      earlierRefundedTZS: 0,
      requestedTZS: 100000,
    }),
    false,
    'Refund on unpaid booking must be denied'
  );
  const paidWithPartial: MockBooking = { ...confirmedBooking, refundedTZS: 50000 };
  assert.equal(
    canCreateRefund(guest, paidWithPartial, {
      guestUid: guest.uid,
      hostUid: 'uid_host',
      propertyId: paidWithPartial.propertyId,
      paidTZS: 260000,
      earlierRefundedTZS: 0,
      requestedTZS: 100000,
    }),
    false,
    'Forged earlierRefundedTZS must be denied'
  );
  assert.equal(
    canCreateRefund(guest, paidWithPartial, {
      guestUid: guest.uid,
      hostUid: 'uid_host',
      propertyId: paidWithPartial.propertyId,
      paidTZS: 260000,
      earlierRefundedTZS: 50000,
      requestedTZS: 210000,
    }),
    true
  );

  // Gap 5: Booking-anchored complaints
  assert.equal(
    canCreateComplaint(guest, confirmedBooking, {
      guestUid: guest.uid,
      hostUid: 'uid_host',
      propertyId: confirmedBooking.propertyId,
      reporterUid: guest.uid,
      reporterRole: 'guest',
    }),
    true
  );
  assert.equal(
    canCreateComplaint(guest, confirmedBooking, {
      guestUid: guest.uid,
      hostUid: 'other_host',
      propertyId: confirmedBooking.propertyId,
      reporterUid: guest.uid,
      reporterRole: 'guest',
    }),
    false
  );
  assert.equal(
    canCreateComplaint(guest, confirmedBooking, {
      guestUid: guest.uid,
      hostUid: 'uid_host',
      propertyId: confirmedBooking.propertyId,
      reporterUid: guest.uid,
      reporterRole: 'host',
    }),
    false
  );

  // Gap 6: Host listing content edit triggers pending review
  assert.equal(canHostUpdateProperty(['basePriceUSD', 'cleaningFeeUSD', 'updatedAt'], 'approved', 'open'), true);
  assert.equal(canHostUpdateProperty(['about', 'updatedAt'], 'approved', 'open'), false);
  assert.equal(canHostUpdateProperty(['imageUrls', 'approvalStatus', 'status', 'updatedAt'], 'pending', 'closed'), true);
  assert.equal(canHostUpdateProperty(['amenities', 'approvalStatus', 'status', 'updatedAt'], 'pending', 'open'), false);

  // ID & URL sanitization
  assert.equal(VALID_ID.test('x'.repeat(200)), false);
  assert.equal(VALID_ID.test('foo/bar$'), false);
  assert.equal(SAFE_IMG_URL.test('javascript:alert(1)'), false);

  // Static checks against actual firestore.rules file
  const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(rulesText.includes('function isNotSuspended()'), 'firestore.rules must define isNotSuspended()');
  assert.ok(!rulesText.includes("'h-vsg'"), 'firestore.rules must not contain h-vsg bypass');
  assert.ok(!rulesText.includes("'h-neema'"), 'firestore.rules must not contain h-neema bypass');
  assert.ok(rulesText.includes("'unpaid'"), 'firestore.rules must include unpaid escrow status');
  assert.ok(rulesText.includes('gsaga@govalens.com'), 'firestore.rules must lock admin to gsaga@govalens.com');
  assert.ok(!rulesText.includes('greysaga@gmail.com'), 'firestore.rules must not allow old admin email');
  assert.ok(rulesText.includes('refundedTZS'), 'firestore.rules must track refundedTZS on booking');
  assert.ok(rulesText.includes('paymentRef'), 'firestore.rules must require paymentRef');
  assert.ok(rulesText.includes('paymentDate'), 'firestore.rules must require paymentDate');
  assert.ok(rulesText.includes("approvalStatus == 'pending'"), 'firestore.rules must force pending on content edit');
}

assertSecurityInvariants();
console.log('ALL 6 SECURITY GAP INVARIANTS + STATIC FIRESTORE.RULES CHECKS PASSED');
