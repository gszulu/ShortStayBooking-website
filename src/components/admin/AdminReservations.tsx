import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Eye,
  LogIn,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { audit, cancelBooking, nightsBetween, normName } from '../../lib/engine';
import { formatCurrencyValue } from '../../lib/currencies';
import { appendAuditLog, confirmBookingPaymentAdmin, updateFirestoreBookingStatus } from '../../lib/firestoreSync';
import type { Booking } from '../../types/shortstay';
import { ModalSheet, fmtDate, fmtTZS } from '../ui';

type ReservationTab = 'all' | 'upcoming' | 'checked_in' | 'completed' | 'cancelled';

function statusBadge(status: Booking['status']) {
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
          <Clock className="w-3 h-3" />
          Pending
        </span>
      );
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#EFF6FF] text-[#003B95] text-xs font-semibold">
          <Check className="w-3 h-3" />
          Confirmed
        </span>
      );
    case 'checked_in':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">
          <LogIn className="w-3 h-3" />
          Checked-in
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#F1F5F9] text-[#0F172A] text-xs font-semibold">
          <CheckCircle2 className="w-3 h-3" />
          Completed
        </span>
      );
    case 'cancelled':
    case 'no_show':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">
          <XCircle className="w-3 h-3" />
          {status === 'no_show' ? 'No-show' : 'Cancelled'}
        </span>
      );
  }
}

function paymentBadge(escrow: Booking['payment']['escrow']) {
  switch (escrow) {
    case 'unpaid':
      return <span className="px-2 py-0.5 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">Unpaid</span>;
    case 'held':
      return <span className="px-2 py-0.5 rounded-[6px] bg-[#DBEAFE] text-[#1E40AF] text-xs font-semibold">Payment confirmed</span>;
    case 'released':
      return <span className="px-2 py-0.5 rounded-[6px] bg-[#DCFCE7] text-[#166534] text-xs font-semibold">Paid out</span>;
    case 'refunded':
      return <span className="px-2 py-0.5 rounded-[6px] bg-[#F1F5F9] text-[#475569] text-xs font-semibold">Refunded</span>;
    case 'part-released':
      return <span className="px-2 py-0.5 rounded-[6px] bg-[#E0E7FF] text-[#3730A3] text-xs font-semibold">Partial refund</span>;
  }
}

export function AdminReservations() {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const [tab, setTab] = useState<ReservationTab>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [drawerRef, setDrawerRef] = useState<string | null>(null);
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [payModalBooking, setPayModalBooking] = useState<Booking | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [payErr, setPayErr] = useState<string | null>(null);

  const selectedBooking = drawerRef ? S.bookings.find((b) => b.ref === drawerRef) || null : null;

  const expectedTotalTZS = (b: Booking): number | null => {
    const prop = S.properties.find((p) => p.id === b.propertyId);
    if (!prop) return null;
    const room = prop.rooms.find((r) => r.id === b.roomTypeId) || prop.rooms[0];
    if (!room) return null;
    const nights = Math.max(1, nightsBetween(b.checkIn, b.checkOut).length);
    const raw = room.base * nights * Math.max(1, b.rooms || 1);
    return prop.currency === 'USD' ? Math.round(raw * S.config.fx) : Math.round(raw);
  };

  useEffect(() => {
    if (!drawerRef) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerRef(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerRef]);

  const classify = (b: Booking): ReservationTab => {
    if (b.status === 'cancelled' || b.status === 'no_show') return 'cancelled';
    if (b.status === 'checked_in') return 'checked_in';
    if (b.status === 'completed' || (b.status === 'confirmed' && b.checkOut <= today)) return 'completed';
    return 'upcoming';
  };

  const tabCounts: Record<ReservationTab, number> = {
    all: S.bookings.length,
    upcoming: S.bookings.filter((b) => classify(b) === 'upcoming').length,
    checked_in: S.bookings.filter((b) => classify(b) === 'checked_in').length,
    completed: S.bookings.filter((b) => classify(b) === 'completed').length,
    cancelled: S.bookings.filter((b) => classify(b) === 'cancelled').length,
  };

  const filtered = S.bookings
    .filter((b) => (tab === 'all' ? true : classify(b) === tab))
    .filter((b) => {
      if (!searchTerm.trim()) return true;
      const prop = S.properties.find((p) => p.id === b.propertyId);
      const haystack = normName(
        `${b.ref} ${b.guest.name} ${b.guest.email || ''} ${b.guest.phone || ''} ${prop?.name || ''} ${b.propertyId}`
      );
      return haystack.includes(normName(searchTerm));
    })
    .sort((a, b) => b.bookedAt - a.bookedAt);

  const actor = `admin:${firebaseUser?.email || 'staff'}`;

  const openConfirmPayment = (b: Booking) => {
    setPayModalBooking(b);
    setPaymentRef(b.paymentRef || '');
    setPaymentDate(b.paymentDate || today);
    setPayErr(null);
  };

  const handleConfirmPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBooking) return;
    const cleanRef = paymentRef.trim();
    const cleanDate = paymentDate.trim();
    if (!cleanRef || !cleanDate) {
      setPayErr('Enter both a payment reference and payment date.');
      return;
    }
    setBusyRef(payModalBooking.ref);
    setPayErr(null);
    try {
      const ref = payModalBooking.ref;
      const exp = expectedTotalTZS(payModalBooking);
      updateState((d) => {
        const target = d.bookings.find((x) => x.ref === ref);
        if (target) {
          target.status = 'confirmed';
          target.payment.escrow = 'held';
          target.paymentRef = cleanRef;
          target.paymentDate = cleanDate;
        }
        audit(d, actor, 'Confirmed payment received', `${ref} · ref ${cleanRef} · ${cleanDate}`);
      });
      await confirmBookingPaymentAdmin(ref, cleanRef, cleanDate);
      if (firebaseUser) {
        await appendAuditLog({
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || 'admin',
          action: 'Confirm payment received',
          targetType: 'booking',
          targetId: ref,
          reason: `Payment ref ${cleanRef} on ${cleanDate}. Submitted ${fmtTZS(payModalBooking.totalTZS)}${
            exp !== null ? ` · Listing expected ${fmtTZS(exp)}` : ''
          }`,
        });
      }
      toast(`Payment confirmed for ${ref}`);
      setPayModalBooking(null);
    } finally {
      setBusyRef(null);
    }
  };

  const handleCheckIn = async (b: Booking) => {
    if (b.status !== 'confirmed') {
      toast('Confirm payment received before checking in.');
      return;
    }
    setBusyRef(b.ref);
    try {
      updateState((d) => {
        const target = d.bookings.find((x) => x.ref === b.ref);
        if (target) {
          target.status = 'checked_in';
        }
        audit(d, actor, 'Marked checked-in', b.ref);
      });
      await updateFirestoreBookingStatus(b.ref, 'checked_in');
      toast(`${b.ref} marked checked in`);
    } finally {
      setBusyRef(null);
    }
  };

  const handleComplete = async (b: Booking) => {
    setBusyRef(b.ref);
    try {
      updateState((d) => {
        const target = d.bookings.find((x) => x.ref === b.ref);
        if (target) {
          target.status = 'completed';
        }
        audit(d, actor, 'Marked stay completed', b.ref);
      });
      await updateFirestoreBookingStatus(b.ref, 'completed');
      toast(`${b.ref} marked completed`);
    } finally {
      setBusyRef(null);
    }
  };

  const handleCancel = async (b: Booking) => {
    setBusyRef(b.ref);
    try {
      let refundAmt = 0;
      updateState((d) => {
        const res = cancelBooking(d, b.ref, Date.now(), today);
        if (res.ok) {
          refundAmt = res.refund;
        } else {
          const target = d.bookings.find((x) => x.ref === b.ref);
          if (target) target.status = 'cancelled';
        }
        audit(d, actor, 'Cancelled booking', `${b.ref} · est. refund ${fmtTZS(refundAmt)}`);
      });
      await updateFirestoreBookingStatus(b.ref, 'cancelled');
      if (firebaseUser) {
        await appendAuditLog({
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || 'admin',
          action: 'Cancel booking',
          targetType: 'booking',
          targetId: b.ref,
          reason: `Booking cancelled (payment status unchanged; handle refunds in Refunds desk).`,
        });
      }
      toast(`Cancelled ${b.ref}`);
    } finally {
      setBusyRef(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Reservations</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Search, confirm, check in, cancel, or inspect guest payouts across all properties.
          </p>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Reservation status filters">
            {(
              [
                ['all', 'All'],
                ['upcoming', 'Upcoming'],
                ['checked_in', 'Checked-in'],
                ['completed', 'Completed'],
                ['cancelled', 'Cancelled'],
              ] as [ReservationTab, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`min-h-[36px] px-3.5 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === k
                    ? 'bg-[#003B95] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0F172A]'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[11px] tabular-nums ${
                    tab === k ? 'bg-white/20 text-white' : 'bg-white text-[#475569]'
                  }`}
                >
                  {tabCounts[k]}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search booking ID, guest, or unit…"
              className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#006CE4]"
            />
          </div>
        </div>

        {/* Dense Hospitality Table */}
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-[10px]">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="py-3 px-3.5">Booking ID</th>
                <th className="py-3 px-3.5">Guest Name &amp; Contact</th>
                <th className="py-3 px-3.5">Property / Unit Name</th>
                <th className="py-3 px-3.5">Check-in / Check-out</th>
                <th className="py-3 px-3.5 text-right">Total Payout</th>
                <th className="py-3 px-3.5">Payment Status</th>
                <th className="py-3 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#475569]">
                    No reservations match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const prop = S.properties.find((p) => p.id === b.propertyId);
                  const room = prop?.rooms.find((r) => r.id === b.roomTypeId);
                  const payoutUSD = S.config.fx ? b.hostNetTZS / S.config.fx : 0;
                  const expTZS = expectedTotalTZS(b);
                  const canConfirmPayment = b.payment.escrow === 'unpaid' && b.status !== 'cancelled';
                  const canCheckIn = b.status === 'confirmed';
                  const canCancel = b.status === 'pending' || b.status === 'confirmed' || b.status === 'checked_in';
                  const isBusy = busyRef === b.ref;

                  return (
                    <tr key={b.ref} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-3.5 align-top">
                        <button
                          type="button"
                          onClick={() => setDrawerRef(b.ref)}
                          className="font-bold text-[#003B95] hover:underline tabular-nums cursor-pointer text-left"
                        >
                          {b.ref}
                        </button>
                        <div className="mt-1">{statusBadge(b.status)}</div>
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        <div className="font-semibold text-[#0F172A]">{b.guest.name}</div>
                        <div className="text-xs text-[#475569]">
                          {b.guest.phone || b.guest.email || (b.guestId === 'guest' ? 'Guest checkout' : 'Verified guest')}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        <div className="font-medium text-[#0F172A]">{prop?.name || b.propertyId}</div>
                        <div className="text-xs text-[#475569]">
                          {room?.name || b.roomTypeId} · {b.rooms} unit{b.rooms > 1 ? 's' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 align-top whitespace-nowrap tabular-nums">
                        <div className="font-medium text-[#0F172A]">{fmtDate(b.checkIn)}</div>
                        <div className="text-xs text-[#475569]">→ {fmtDate(b.checkOut)}</div>
                      </td>
                      <td className="py-3 px-3.5 align-top text-right tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[#0F172A]">{fmtTZS(b.totalTZS)}</div>
                        {expTZS !== null && (
                          <div
                            className={`text-[11px] ${
                              Math.abs(expTZS - b.totalTZS) > 2000 ? 'text-[#B91C1C] font-semibold' : 'text-[#475569]'
                            }`}
                          >
                            Exp: {fmtTZS(expTZS)}
                          </div>
                        )}
                        <div className="text-[11px] text-[#64748B]">
                          Net: {formatCurrencyValue(payoutUSD, S.me.currency || 'USD', S.config.fx)}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        {paymentBadge(b.payment.escrow)}
                        <div className="text-[11px] text-[#475569] mt-1">
                          {b.payment.method}
                          {b.paymentRef ? ` · ${b.paymentRef}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 align-top text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {canConfirmPayment && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openConfirmPayment(b)}
                              className="min-h-[30px] px-2.5 rounded-[6px] bg-[#003B95] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Confirm payment
                            </button>
                          )}
                          {canCheckIn && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCheckIn(b)}
                              className="min-h-[30px] px-2.5 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Check in
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancel(b)}
                              className="min-h-[30px] px-2.5 rounded-[6px] border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDrawerRef(b.ref)}
                            className="min-h-[30px] px-2.5 rounded-[6px] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-Over Booking Details Drawer */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-[#020618]/45 flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerRef(null);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Booking ${selectedBooking.ref} details`}
            className="w-full max-w-[460px] bg-white h-full overflow-y-auto shadow-2xl border-l border-[#E2E8F0] flex flex-col"
          >
            {(() => {
              const prop = S.properties.find((p) => p.id === selectedBooking.propertyId);
              const room = prop?.rooms.find((r) => r.id === selectedBooking.roomTypeId);
              const isBusy = busyRef === selectedBooking.ref;
              return (
                <>
                  <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#00224F] text-white flex items-center justify-between">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-white/70 font-semibold">
                        Reservation details
                      </div>
                      <h2 className="font-display text-xl font-bold tabular-nums">{selectedBooking.ref}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerRef(null)}
                      aria-label="Close drawer"
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-6 space-y-5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      {statusBadge(selectedBooking.status)}
                      {paymentBadge(selectedBooking.payment.escrow)}
                    </div>

                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px] p-4 space-y-2 text-sm">
                      <div className="font-semibold text-[#0F172A]">{prop?.name || selectedBooking.propertyId}</div>
                      <div className="text-xs text-[#475569]">
                        {room?.name || selectedBooking.roomTypeId} · {selectedBooking.rooms} unit(s) ·{' '}
                        {selectedBooking.adults} adult(s)
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0] text-xs">
                        <div>
                          <div className="text-[#64748B] font-semibold">Check-in</div>
                          <div className="font-bold text-[#0F172A] mt-0.5">{fmtDate(selectedBooking.checkIn)}</div>
                        </div>
                        <div>
                          <div className="text-[#64748B] font-semibold">Check-out</div>
                          <div className="font-bold text-[#0F172A] mt-0.5">{fmtDate(selectedBooking.checkOut)}</div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">Guest Contact</h3>
                      <div className="border border-[#E2E8F0] rounded-[10px] divide-y divide-[#F1F5F9]">
                        <div className="px-4 py-2.5 flex justify-between">
                          <span className="text-[#475569]">Name</span>
                          <span className="font-semibold text-[#0F172A]">{selectedBooking.guest.name}</span>
                        </div>
                        <div className="px-4 py-2.5 flex justify-between">
                          <span className="text-[#475569]">Email</span>
                          <span className="font-medium text-[#0F172A]">
                            {selectedBooking.guest.email || 'Not provided'}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 flex justify-between">
                          <span className="text-[#475569]">Phone</span>
                          <span className="font-medium text-[#0F172A] tabular-nums">
                            {selectedBooking.guest.phone || 'Not provided'}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 flex justify-between">
                          <span className="text-[#475569]">Booking type</span>
                          <span className="font-medium text-[#0F172A]">
                            {selectedBooking.guestId === 'guest' || !selectedBooking.guestId
                              ? 'Unauthenticated guest'
                              : 'Signed-in account'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {selectedBooking.requests && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">Special Requests</h3>
                        <p className="text-sm text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px] p-3">
                          {selectedBooking.requests}
                        </p>
                      </div>
                    )}

                    <div className="space-y-2 text-sm">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">Financial Breakdown</h3>
                      {(() => {
                        const expTZS = expectedTotalTZS(selectedBooking);
                        return (
                          <div className="border border-[#E2E8F0] rounded-[10px] divide-y divide-[#F1F5F9] tabular-nums">
                            <div className="px-4 py-2.5 flex justify-between">
                              <span className="text-[#475569]">Submitted total ({selectedBooking.payment.method})</span>
                              <span className="font-semibold text-[#0F172A]">{fmtTZS(selectedBooking.totalTZS)}</span>
                            </div>
                            {expTZS !== null && (
                              <div className="px-4 py-2.5 flex justify-between">
                                <span className="text-[#475569]">Expected total (from listing price)</span>
                                <span className={Math.abs(expTZS - selectedBooking.totalTZS) > 2000 ? 'font-bold text-[#B91C1C]' : 'font-semibold text-[#0F172A]'}>
                                  {fmtTZS(expTZS)}
                                </span>
                              </div>
                            )}
                            {selectedBooking.paymentRef && (
                              <div className="px-4 py-2.5 flex justify-between">
                                <span className="text-[#475569]">Payment ref / date</span>
                                <span className="font-mono text-xs text-[#0F172A]">
                                  {selectedBooking.paymentRef} ({selectedBooking.paymentDate || '—'})
                                </span>
                              </div>
                            )}
                            <div className="px-4 py-2.5 flex justify-between">
                              <span className="text-[#475569]">Refunded so far</span>
                              <span className="text-[#475569]">{fmtTZS(selectedBooking.refundedTZS || 0)}</span>
                            </div>
                            <div className="px-4 py-2.5 flex justify-between">
                              <span className="text-[#475569]">ShortStay commission</span>
                              <span className="text-[#475569]">−{fmtTZS(selectedBooking.commissionTZS)}</span>
                            </div>
                            <div className="px-4 py-2.5 flex justify-between bg-[#F8FAFC]">
                              <span className="font-semibold text-[#0F172A]">Net host payout</span>
                              <span className="font-bold text-[#15803D]">{fmtTZS(selectedBooking.hostNetTZS)}</span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="p-5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap gap-2">
                    {selectedBooking.payment.escrow === 'unpaid' && selectedBooking.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openConfirmPayment(selectedBooking)}
                        className="flex-1 min-h-[40px] px-4 rounded-[8px] bg-[#003B95] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Confirm payment received
                      </button>
                    )}
                    {selectedBooking.status === 'confirmed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCheckIn(selectedBooking)}
                        className="flex-1 min-h-[40px] px-4 rounded-[8px] bg-[#15803D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Mark checked-in
                      </button>
                    )}
                    {selectedBooking.status === 'checked_in' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleComplete(selectedBooking)}
                        className="flex-1 min-h-[40px] px-4 rounded-[8px] bg-[#0F172A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Mark completed
                      </button>
                    )}
                    {['pending', 'confirmed', 'checked_in'].includes(selectedBooking.status) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCancel(selectedBooking)}
                        className="min-h-[40px] px-4 rounded-[8px] border border-[#FECACA] bg-white text-[#B91C1C] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Cancel booking
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </aside>
        </div>
      )}

      <ModalSheet
        open={Boolean(payModalBooking)}
        onClose={() => setPayModalBooking(null)}
        title={payModalBooking ? `Confirm payment received · ${payModalBooking.ref}` : 'Confirm payment'}
      >
        {payModalBooking && (() => {
          const expTZS = expectedTotalTZS(payModalBooking);
          const mismatch = expTZS !== null && Math.abs(expTZS - payModalBooking.totalTZS) > 2000;
          return (
            <form onSubmit={(e) => void handleConfirmPaymentSubmit(e)} className="space-y-4">
              <div className="border border-[#E2E8F0] rounded-[10px] divide-y divide-[#F1F5F9] text-sm tabular-nums">
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-[#475569]">Submitted total</span>
                  <span className="font-bold text-[#0F172A]">{fmtTZS(payModalBooking.totalTZS)}</span>
                </div>
                {expTZS !== null && (
                  <div className="px-3.5 py-2 flex justify-between">
                    <span className="text-[#475569]">Expected total (listing price)</span>
                    <span className={`font-bold ${mismatch ? 'text-[#B91C1C]' : 'text-[#15803D]'}`}>
                      {fmtTZS(expTZS)}
                    </span>
                  </div>
                )}
              </div>
              {mismatch && (
                <div className="p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  Submitted total differs from the current listing price estimate. Verify the received amount carefully before confirming.
                </div>
              )}
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Payment reference *</span>
                <input
                  required
                  maxLength={120}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. MPESA-QWE123456 or bank slip ref"
                  className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Payment date *</span>
                <input
                  required
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </label>
              {payErr && <p className="text-xs text-[#B91C1C] font-semibold">{payErr}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPayModalBooking(null)}
                  className="flex-1 min-h-[40px] rounded-[8px] border border-[#CBD5E1] text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyRef === payModalBooking.ref}
                  className="flex-1 min-h-[40px] rounded-[8px] bg-[#003B95] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm &amp; log
                </button>
              </div>
            </form>
          );
        })()}
      </ModalSheet>
    </div>
  );
}
