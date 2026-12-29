import React from 'react';
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CalendarClock,
  Check,
  DollarSign,
  MessageSquare,
  Percent,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { addDays, audit, nightsBetween } from '../../lib/engine';
import { formatCurrencyValue } from '../../lib/currencies';
import { updateApplicationStatus, updateFirestoreBookingStatus } from '../../lib/firestoreSync';
import { fmtDate, fmtTZS } from '../ui';

export function AdminOverview() {
  const {
    S,
    today,
    updateState,
    toast,
    go,
    adminMessages,
    adminComplaints,
    adminRefunds,
    firebaseUser,
  } = useApp();

  const monthPrefix = today.slice(0, 7);
  const activeProps = S.properties.filter((p) => p.status === 'open');
  const totalUnits = activeProps.reduce((sum, p) => sum + p.rooms.reduce((rs, r) => rs + (r.count || 1), 0), 0);

  const revenueStatuses = new Set(['confirmed', 'checked_in', 'completed']);
  const monthBookings = S.bookings.filter(
    (b) =>
      revenueStatuses.has(b.status) &&
      (b.checkIn.startsWith(monthPrefix) || b.checkOut.startsWith(monthPrefix))
  );
  const totalRevenueTZS = monthBookings.reduce((sum, b) => sum + (b.totalTZS || 0), 0);
  const totalRevenueUSD = S.config.fx ? totalRevenueTZS / S.config.fx : 0;
  const displayCur = S.me.currency || 'USD';

  // Compute occupancy % for current month (30-day window)
  const monthStart = `${monthPrefix}-01`;
  const monthEnd = addDays(monthStart, 30);
  const bookedUnitNights = S.bookings
    .filter((b) => revenueStatuses.has(b.status))
    .reduce((sum, b) => {
      const start = b.checkIn > monthStart ? b.checkIn : monthStart;
      const end = b.checkOut < monthEnd ? b.checkOut : monthEnd;
      if (end <= start) return sum;
      return sum + nightsBetween(start, end).length * (b.rooms || 1);
    }, 0);
  const capacityUnitNights = totalUnits * 30;
  const occupancyPct =
    capacityUnitNights > 0 ? Math.min(100, Math.round((bookedUnitNights / capacityUnitNights) * 100)) : 0;

  const todaysCheckIns = S.bookings.filter(
    (b) => b.checkIn === today && (b.status === 'pending' || b.status === 'confirmed' || b.status === 'checked_in')
  );
  const todaysCheckOuts = S.bookings.filter(
    (b) => b.checkOut === today && (b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed')
  );

  // Action Needed feeds
  const pendingBookings = S.bookings.filter((b) => b.status === 'pending');
  const unreadMessages = adminMessages.filter((m) => !m.readByAdmin);
  const twoDaysOut = addDays(today, 2);
  const upcoming48h = S.bookings
    .filter(
      (b) =>
        (b.status === 'pending' || b.status === 'confirmed') &&
        b.checkIn >= today &&
        b.checkIn <= twoDaysOut
    )
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const pendingApps = S.applications.filter((a) => a.status === 'pending');
  const openComplaints = adminComplaints.filter((c) => c.status === 'open' || c.status === 'in_progress');
  const openRefunds = adminRefunds.filter(
    (r) => r.status === 'requested' || r.status === 'approved_full' || r.status === 'approved_partial'
  );

  const handleConfirmBooking = async (ref: string) => {
    const existing = S.bookings.find((b) => b.ref === ref);
    if (!existing) return;
    if (existing.payment.escrow === 'unpaid') {
      toast('Open Reservations to enter payment reference and confirm payment received.');
      go('admin-reservations');
      return;
    }
    updateState((d) => {
      const target = d.bookings.find((b) => b.ref === ref);
      if (target) target.status = 'confirmed';
      audit(d, `admin:${firebaseUser?.email || 'admin'}`, 'Confirmed booking', ref);
    });
    await updateFirestoreBookingStatus(ref, 'confirmed');
    toast(`Reservation ${ref} confirmed`);
  };

  const handleCheckInBooking = async (ref: string) => {
    const existing = S.bookings.find((b) => b.ref === ref);
    if (!existing || existing.status !== 'confirmed') {
      toast('Confirm payment received before checking in.');
      go('admin-reservations');
      return;
    }
    updateState((d) => {
      const target = d.bookings.find((b) => b.ref === ref);
      if (target) {
        target.status = 'checked_in';
      }
      audit(d, `admin:${firebaseUser?.email || 'admin'}`, 'Marked checked-in', ref);
    });
    await updateFirestoreBookingStatus(ref, 'checked_in');
    toast(`${ref} marked as checked-in`);
  };

  const totalActionCount =
    pendingBookings.length +
    unreadMessages.length +
    upcoming48h.length +
    pendingApps.length +
    openComplaints.length +
    openRefunds.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Operations overview</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Live performance, occupancy, arrivals, and action items across ShortStay properties.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => go('admin-reservations')}
            className="min-h-[38px] px-4 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer"
          >
            Manage reservations
          </button>
          <button
            type="button"
            onClick={() => go('admin-calendar')}
            className="min-h-[38px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] text-white text-xs font-semibold cursor-pointer"
          >
            Rates &amp; availability
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Total revenue (this month)</span>
            <DollarSign className="w-4 h-4 text-[#003B95]" />
          </div>
          <div className="font-display text-2xl font-bold text-[#0F172A] tabular-nums">
            {formatCurrencyValue(totalRevenueUSD, displayCur, S.config.fx)}
          </div>
          <div className="text-xs text-[#475569] tabular-nums">
            {fmtTZS(totalRevenueTZS)} · {monthBookings.length} booking{monthBookings.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Occupancy rate</span>
            <Percent className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="font-display text-2xl font-bold text-[#0F172A] tabular-nums">{occupancyPct}%</div>
          <div className="text-xs text-[#475569] tabular-nums">
            {bookedUnitNights} / {capacityUnitNights} unit-nights across {activeProps.length} active properties
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Today&apos;s check-ins</span>
            <CalendarCheck className="w-4 h-4 text-[#006CE4]" />
          </div>
          <div className="font-display text-2xl font-bold text-[#0F172A] tabular-nums">
            {todaysCheckIns.length}
          </div>
          <div className="text-xs text-[#475569]">
            {todaysCheckIns.length > 0
              ? `${todaysCheckIns.filter((b) => b.status === 'checked_in').length} checked in`
              : `No arrivals scheduled for ${fmtDate(today)}`}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Today&apos;s check-outs</span>
            <CalendarClock className="w-4 h-4 text-[#B45309]" />
          </div>
          <div className="font-display text-2xl font-bold text-[#0F172A] tabular-nums">
            {todaysCheckOuts.length}
          </div>
          <div className="text-xs text-[#475569]">
            {todaysCheckOuts.length > 0
              ? `${todaysCheckOuts.length} unit turnover${todaysCheckOuts.length === 1 ? '' : 's'} today`
              : `No departures scheduled for ${fmtDate(today)}`}
          </div>
        </div>
      </div>

      {/* Action Needed Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 items-start">
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#003B95]" />
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">Action needed</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-[6px] bg-[#EFF6FF] text-[#003B95] text-xs font-semibold tabular-nums">
              {totalActionCount} open item{totalActionCount === 1 ? '' : 's'}
            </span>
          </div>

          {totalActionCount === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Check className="w-8 h-8 text-[#15803D] mx-auto" />
              <div className="font-semibold text-sm text-[#0F172A]">All caught up</div>
              <p className="text-xs text-[#475569]">
                No pending booking requests, unread guest messages, or immediate 48-hour arrivals require action.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {pendingBookings.map((b) => {
                const prop = S.properties.find((p) => p.id === b.propertyId);
                return (
                  <div key={`pend-${b.ref}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#FEF3C7] text-[#B45309] text-[11px] font-semibold">
                          Pending request
                        </span>
                        <span className="text-sm font-semibold text-[#0F172A] tabular-nums">{b.ref}</span>
                      </div>
                      <div className="text-xs text-[#475569]">
                        {b.guest.name} · {prop?.name || b.propertyId} · {fmtDate(b.checkIn)} – {fmtDate(b.checkOut)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirmBooking(b.ref)}
                        className="min-h-[34px] px-3 rounded-[6px] bg-[#003B95] hover:bg-[#00296B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => go('admin-reservations')}
                        className="min-h-[34px] px-3 rounded-[6px] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] cursor-pointer"
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                );
              })}

              {unreadMessages.slice(0, 6).map((m) => (
                <div key={`msg-${m.id}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#EFF6FF] text-[#003B95] text-[11px] font-semibold">
                        Unread message
                      </span>
                      <span className="text-sm font-semibold text-[#0F172A] truncate">
                        {m.guestName} · <span className="tabular-nums">{m.bookingRef}</span>
                      </span>
                    </div>
                    <div className="text-xs text-[#475569] truncate">
                      {m.propertyName}: &ldquo;{m.body}&rdquo;
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => go('admin-inbox')}
                    className="min-h-[34px] px-3 rounded-[6px] bg-[#006CE4] hover:bg-[#0057B8] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Reply
                  </button>
                </div>
              ))}

              {upcoming48h.map((b) => {
                const prop = S.properties.find((p) => p.id === b.propertyId);
                return (
                  <div key={`arr-${b.ref}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#DCFCE7] text-[#15803D] text-[11px] font-semibold">
                          {b.checkIn === today ? 'Arriving today' : 'Arrival within 48h'}
                        </span>
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {b.guest.name} · <span className="tabular-nums">{b.ref}</span>
                        </span>
                      </div>
                      <div className="text-xs text-[#475569]">
                        {prop?.name || b.propertyId} · Check-in {fmtDate(b.checkIn)} · {fmtTZS(b.hostNetTZS)} host payout
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.checkIn === today && b.status !== 'checked_in' && (
                        <button
                          type="button"
                          onClick={() => void handleCheckInBooking(b.ref)}
                          className="min-h-[34px] px-3 rounded-[6px] bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark checked-in
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => go('admin-reservations')}
                        className="min-h-[34px] px-3 rounded-[6px] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}

              {pendingApps.map((a) => (
                <div key={`app-${a.id}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#F1F5F9] text-[#0F172A] text-[11px] font-semibold uppercase">
                        Partner {a.kind}
                      </span>
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {a.data?.name || a.hostName}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      Submitted by {a.hostName} · {a.data?.city || 'Tanzania'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateState((d) => {
                          const t = d.applications.find((x) => x.id === a.id);
                          if (t) t.status = 'approved';
                        });
                        void updateApplicationStatus(a.id, 'approved').catch(() => {});
                        toast('Partner request approved');
                      }}
                      className="min-h-[34px] px-3 rounded-[6px] bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => go('admin-properties')}
                      className="min-h-[34px] px-3 rounded-[6px] border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}

              {openComplaints.slice(0, 4).map((c) => (
                <div key={`cmp-${c.id}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#FCECEF] text-[#C41E3A] text-[11px] font-semibold uppercase">
                        Complaint · {c.priority}
                      </span>
                      <span className="text-sm font-semibold text-[#0F172A] truncate">{c.subject}</span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      Booking {c.bookingRef} · {c.reporterName} ({c.reporterRole}) · payout blocked
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => go('admin-complaints')}
                    className="min-h-[34px] px-3 rounded-[6px] bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Open desk
                  </button>
                </div>
              ))}

              {openRefunds.slice(0, 4).map((r) => (
                <div key={`rfd-${r.id}`} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold uppercase">
                        Refund · {r.status.replace('_', ' ')}
                      </span>
                      <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                        {fmtTZS(r.approvedTZS || r.requestedTZS)}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      Booking {r.bookingRef} · {r.guestName} · manual settlement pending
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => go('admin-refunds')}
                    className="min-h-[34px] px-3 rounded-[6px] border border-[#003B95] text-[#003B95] text-xs font-semibold cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Portfolio Snapshot */}
        <aside className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">Portfolio snapshot</h2>
            <TrendingUp className="w-4 h-4 text-[#003B95]" />
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9]">
              <span className="text-[#475569]">Active listings</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {activeProps.length} / {S.properties.length}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9]">
              <span className="text-[#475569]">Confirmed payments (net)</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {fmtTZS(
                  S.bookings
                    .filter((b) => b.payment.escrow === 'held' && b.status !== 'cancelled')
                    .reduce((s, b) => s + b.hostNetTZS, 0)
                )}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9]">
              <span className="text-[#475569]">Published reviews</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">{S.reviews.length}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9]">
              <span className="text-[#475569]">Unanswered reviews</span>
              <span className="font-semibold text-[#B45309] tabular-nums">
                {S.reviews.filter((r) => !r.reply).length}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9]">
              <span className="text-[#475569]">Open complaints</span>
              <span className="font-semibold text-[#C41E3A] tabular-nums">{openComplaints.length}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[#475569]">Open refund requests</span>
              <span className="font-semibold text-[#92400E] tabular-nums">{openRefunds.length}</span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => go('admin-payouts')}
              className="w-full min-h-[40px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Manage Host Payouts</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => go('admin-audit')}
              className="w-full min-h-[40px] px-4 rounded-[8px] border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Open Audit Log</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
