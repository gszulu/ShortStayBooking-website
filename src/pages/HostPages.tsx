import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  Key,
  Lightbulb,
  MessageSquare,
  Plus,
  ShieldCheck,
  Star,
  Sun,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { routeToPath } from '../lib/routes';
import {
  addDays,
  audit,
  isNameUnique,
  night,
  nightsBetween,
  reviewScore,
} from '../lib/engine';
import {
  createComplaintFirestore,
  updateFirestoreBookingStatus,
  updateHostPropertyStatus,
} from '../lib/firestoreSync';
import { ModalSheet, PropertyPhoto, fmtDate, fmtTZS, fmtUSD } from '../components/ui';

const HOST_NAV = [
  ['host', 'Today', Sun],
  ['host-reservations', 'Reservations', BookOpen],
  ['host-calendar', 'Calendar & rates', Calendar],
  ['host-listings', 'Listings', Building2],
  ['host-inbox', 'Inbox', MessageSquare],
  ['host-reviews', 'Reviews', Star],
  ['host-payouts', 'Payouts', Wallet],
  ['host-insights', 'Insights', TrendingUp],
] as const;

function HostLayout({ cur, children }: { cur: string; children: React.ReactNode }) {
  const { S, firebaseUser, authReady, setAuthIntent, go } = useApp();
  if (!authReady) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-16 text-center text-sm text-[#475569]">
        Loading host console…
      </div>
    );
  }
  if (!firebaseUser || !S.me.signedIn) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-8 text-center space-y-4">
          <Building2 className="w-10 h-10 text-[#003B95] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">Sign in to access Host Dashboard</h2>
          <p className="text-sm text-[#475569]">
            Sign in with your ShortStay partner account to manage listings, bookings, and payouts.
          </p>
          <button
            type="button"
            onClick={() => {
              setAuthIntent('list-property');
              go('signin');
            }}
            className="min-h-[44px] px-6 rounded-[8px] bg-[#006CE4] text-white font-semibold text-sm cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }
  if (!S.me.hostActivated) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-8 text-center space-y-4">
          <Building2 className="w-10 h-10 text-[#003B95] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">Activate your Hosting Account</h2>
          <p className="text-sm text-[#475569]">
            Your account does not have hosting enabled yet. Activate hosting to manage properties.
          </p>
          <a
            href="/host/activation"
            className="inline-flex items-center min-h-[44px] px-6 rounded-[8px] bg-[#003B95] text-white font-semibold text-sm"
          >
            Go to Host Account Activation
          </a>
        </div>
      </div>
    );
  }

  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const unread = S.threads
    .filter((t) => mineP.some((p) => p.id === t.propertyId))
    .reduce((s, t) => s + t.unread, 0);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6 items-start">
        <nav
          aria-label="Host sections"
          className="lg:sticky lg:top-20 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0"
        >
          {HOST_NAV.map(([href, label, Icon]) => (
            <a
              key={href}
              href={routeToPath(href)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] text-sm font-semibold whitespace-nowrap shrink-0 ${
                cur === href
                  ? 'bg-[#FDE8EB] text-[#D90429]'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
              {href === 'host-inbox' && unread > 0 && (
                <span className="ml-auto px-2 py-0.5 rounded-full bg-[#D90429] text-white text-[11px] font-bold">
                  {unread}
                </span>
              )}
            </a>
          ))}
          <a
            href="/host/onboarding"
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] text-sm font-semibold text-[#475569] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0 lg:mt-3"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add property</span>
          </a>
        </nav>

        <section className="space-y-6 min-w-0">{children}</section>
      </div>
    </div>
  );
}

export function HostTodayPage() {
  const { S, today, hostProperty, updateState, toast, firebaseUser } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const mineB = S.bookings.filter((b) => mineP.some((p) => p.id === b.propertyId) && b.status === 'confirmed');
  const arr = mineB.filter((b) => b.checkIn === today);
  const dep = mineB.filter((b) => b.checkOut === today);
  const unread = S.threads
    .filter((t) => mineP.some((p) => p.id === t.propertyId))
    .reduce((s, t) => s + t.unread, 0);
  const due = mineB.filter((b) => b.payment.escrow === 'held').reduce((s, b) => s + b.hostNetTZS, 0);
  const nextArrivals = mineB
    .filter((b) => b.checkIn > today && b.checkIn <= addDays(today, 7))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const p = S.properties.find((x) => x.id === hostProperty) || mineP[0];
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const pendingApps = S.applications.filter(
    (a) => a.kind === 'listing' && a.status === 'pending' && a.applicantUid === firebaseUser?.uid
  );

  const markCheckedIn = async (ref: string) => {
    const target = S.bookings.find((x) => x.ref === ref);
    if (!target || target.status !== 'confirmed') {
      toast('Only confirmed bookings can be marked checked in');
      return;
    }
    try {
      if (firebaseUser) {
        await updateFirestoreBookingStatus(ref, 'checked_in');
      }
      updateState((draft) => {
        const b = draft.bookings.find((x) => x.ref === ref);
        if (b && b.status === 'confirmed') {
          b.status = 'checked_in';
        }
      });
      toast(`Booking ${ref} marked checked in.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update booking status');
    }
  };

  return (
    <HostLayout cur="host">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Habari, {S.users.find((u) => u.id === S.me.userId)?.name || firebaseUser?.displayName || 'Host'}</h1>
          <p className="text-sm text-[#475569]">
            {fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })} · {mineP.length} propert{mineP.length === 1 ? 'y' : 'ies'}
          </p>
        </div>
        {p && (
          <a
            href={`/stays/${encodeURIComponent(p.id)}`}
            className="min-h-[40px] px-4 rounded-full bg-[#FDE8EB] text-[#D90429] font-semibold text-sm inline-flex items-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            Preview as guest
          </a>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Arrivals today', String(arr.length), 'host-reservations'],
          ['Departures today', String(dep.length), 'host-reservations'],
          ['Unread messages', String(unread), 'host-inbox'],
          ['Confirmed (net)', fmtTZS(due), 'host-payouts'],
        ].map(([label, val, href]) => (
          <a
            key={label}
            href={routeToPath(href)}
            className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 hover:shadow-xs transition-shadow"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">{label}</div>
            <div className="font-display text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 text-[#0F172A] truncate">
              {val}
            </div>
          </a>
        ))}
      </div>

      {pendingApps.length > 0 && (
        <div className="p-4 rounded-[18px] bg-[#FDE8EB] flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D90429]" />
            <span>
              {pendingApps.length} listing(s) waiting for admin approval:{' '}
              {pendingApps.map((a) => a.data.name).join(', ')}
            </span>
          </span>
          <span className="text-xs font-semibold text-[#D90429] px-2.5 py-1 rounded-[6px] bg-white/70">
            Pending review
          </span>
        </div>
      )}

      {p && (
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">{p.name} · next 14 days</h3>
            <a href="/host/calendar" className="text-sm font-semibold text-[#D90429]">
              Open calendar ›
            </a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2 text-left">Unit</th>
                  {days.map((d) => (
                    <th key={d} className="py-2 px-1 text-right font-semibold tabular-nums">
                      {fmtDate(d, { weekday: 'short' })}
                      <br />
                      {d.slice(8)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.rooms.map((r) => (
                  <tr key={r.id} className="border-b border-[#F1F5F9] last:border-b-0">
                    <td className="py-2.5 font-bold">{r.code}</td>
                    {days.map((d) => {
                      const n = night(S, r, d);
                      return (
                        <td
                          key={d}
                          className={`py-2 px-1 text-right tabular-nums ${
                            n.closed ? 'bg-[#F1F5F9]' : n.left === 0 ? 'bg-[#FDE8EB]' : ''
                          }`}
                        >
                          {n.closed ? (
                            'Closed'
                          ) : n.left === 0 ? (
                            <b className="text-[#D90429]">Full</b>
                          ) : (
                            <>
                              <div>{n.left}</div>
                              <div className="text-[#475569]">
                                {p.currency === 'TZS' ? `${Math.round(n.price / 1000)}k` : `$${Math.round(n.price)}`}
                              </div>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold">Next 7 days</h3>
          {nextArrivals.length > 0 ? (
            nextArrivals.map((b) => (
              <div key={b.ref} className="flex items-center justify-between text-sm">
                <span>
                  <b>{b.guest.name}</b> · {S.properties.find((x) => x.id === b.propertyId)?.name}
                </span>
                <span className="text-[#475569]">{fmtDate(b.checkIn)}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-[#475569]">No arrivals in the next 7 days.</p>
          )}
          {arr.map((b) => (
            <div key={b.ref} className="p-3 rounded-[14px] bg-[#F1F5F9] flex items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Key className="w-4 h-4 text-[#D90429]" />
                <span>
                  <b>Arriving today:</b> {b.guest.name}
                </span>
              </span>
              <button
                type="button"
                onClick={() => markCheckedIn(b.ref)}
                className="min-h-[34px] px-3 rounded-full bg-[#FDE8EB] text-[#D90429] text-xs font-semibold cursor-pointer"
              >
                Mark checked-in
              </button>
            </div>
          ))}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-2.5">
          <h3 className="font-display text-lg font-semibold">To do</h3>
          {[
            [S.platformNotices[1]?.text || 'All photos tagged', 'host-listings'],
            ['Set December and New Year rates', 'host-calendar'],
            [`Reply to ${unread} guest message(s)`, 'host-inbox'],
          ].map(([text, href]) => (
            <a
              key={text}
              href={routeToPath(href)}
              className="flex items-center gap-2 py-1 text-sm text-[#0F172A] hover:text-[#D90429]"
            >
              <Flag className="w-4 h-4 text-[#475569] shrink-0" />
              <span>{text}</span>
            </a>
          ))}
        </div>
      </div>
    </HostLayout>
  );
}

export function HostReservationsPage() {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const [by, setBy] = useState<'checkIn' | 'checkOut' | 'bookedAt'>('checkIn');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [per, setPer] = useState(10);
  const [cmpBookingRef, setCmpBookingRef] = useState<string | null>(null);
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpBusy, setCmpBusy] = useState(false);

  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const mineB = S.bookings.filter((b) => mineP.some((p) => p.id === b.propertyId));

  const filtered = mineB
    .filter((b) => {
      if (status !== 'all' && b.status !== status) return false;
      const val = by === 'bookedAt' ? new Date(b.bookedAt).toISOString().slice(0, 10) : b[by];
      if (from && val < from) return false;
      if (to && val > to) return false;
      return true;
    })
    .sort((a, b) => b.checkIn.localeCompare(a.checkIn));

  const shown = filtered.slice(0, per);

  const copyCSV = async () => {
    const lines = [
      'ref,property,guest,check_in,check_out,total_tzs,commission_tzs,status',
      ...mineB.map((b) =>
        [
          b.ref,
          S.properties.find((p) => p.id === b.propertyId)?.name || b.propertyId,
          b.guest.name,
          b.checkIn,
          b.checkOut,
          b.totalTZS,
          b.commissionTZS,
          b.status,
        ].join(',')
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('CSV copied — paste into Excel or Sheets');
    } catch {
      toast('CSV export ready');
    }
  };

  return (
    <HostLayout cur="host-reservations">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Reservations</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copyCSV}
            className="min-h-[38px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold cursor-pointer"
          >
            Print list
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 flex flex-wrap gap-3 items-end">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Date of</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as 'checkIn' | 'checkOut' | 'bookedAt')}
            className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white text-sm"
          >
            <option value="checkIn">Check-in</option>
            <option value="checkOut">Check-out</option>
            <option value="bookedAt">Reservation</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">From</span>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Until</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white text-sm"
          >
            {['all', 'pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'].map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Show</span>
          <select
            value={per}
            onChange={(e) => setPer(Number(e.target.value))}
            className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] bg-white text-sm"
          >
            {[10, 30, 50].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-left text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <th className="p-3.5">Property</th>
              <th className="p-3.5">Guest</th>
              <th className="p-3.5">Check-in</th>
              <th className="p-3.5">Check-out</th>
              <th className="p-3.5 text-right">Total</th>
              <th className="p-3.5 text-right">Commission</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Reservation no.</th>
              <th className="p-3.5"></th>
            </tr>
          </thead>
          <tbody>
            {shown.length > 0 ? (
              shown.map((b) => {
                const p = S.properties.find((x) => x.id === b.propertyId);
                return (
                  <tr key={b.ref} className="border-b border-[#F1F5F9] last:border-b-0">
                    <td className="p-3.5">
                      <b>{p?.name}</b>
                      <div className="text-xs text-[#475569]">
                        {p?.number}
                        <br />
                        {p?.address}
                      </div>
                    </td>
                    <td className="p-3.5">
                      {b.guest.name}
                      <div className="text-xs text-[#475569]">
                        {b.adults} adult{b.adults > 1 ? 's' : ''}
                        {b.children?.length ? ` · ${b.children.length} child` : ''}
                      </div>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">{fmtDate(b.checkIn)}</td>
                    <td className="p-3.5 whitespace-nowrap">{fmtDate(b.checkOut)}</td>
                    <td className="p-3.5 text-right tabular-nums">
                      <b>{fmtTZS(b.totalTZS)}</b>
                      <div className="text-xs text-[#475569]">
                        {b.payment.escrow === 'unpaid' ? 'Unpaid request' : b.payment.escrow.replace('-', ' ')}
                      </div>
                    </td>
                    <td className="p-3.5 text-right tabular-nums">
                      {fmtTZS(b.commissionTZS)}
                      <div className="text-xs text-[#475569]">
                        {S.config.commissionPct}% → {fmtTZS(b.hostNetTZS)} net
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`text-xs font-bold capitalize ${
                          b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed'
                            ? 'text-[#15803D]'
                            : b.status === 'pending'
                              ? 'text-[#D97706]'
                              : b.status === 'no_show'
                                ? 'text-[#D90429]'
                                : 'text-[#475569]'
                        }`}
                      >
                        {b.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 tabular-nums">
                      <b>{b.ref}</b>
                      <div className="text-xs text-[#475569]">
                        Booked {new Date(b.bookedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {b.status === 'confirmed' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  if (firebaseUser) await updateFirestoreBookingStatus(b.ref, 'checked_in');
                                  updateState((d) => {
                                    const target = d.bookings.find((x) => x.ref === b.ref);
                                    if (target && target.status === 'confirmed') target.status = 'checked_in';
                                  });
                                  toast('Marked as checked in');
                                } catch (err) {
                                  toast(err instanceof Error ? err.message : 'Could not update status');
                                }
                              }}
                              className="min-h-[34px] px-3 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                            >
                              Check in
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  if (firebaseUser) await updateFirestoreBookingStatus(b.ref, 'completed');
                                  updateState((d) => {
                                    const target = d.bookings.find((x) => x.ref === b.ref);
                                    if (target && target.status === 'confirmed') target.status = 'completed';
                                  });
                                  toast('Marked as completed');
                                } catch (err) {
                                  toast(err instanceof Error ? err.message : 'Could not update status');
                                }
                              }}
                              className="min-h-[34px] px-3 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                            >
                              Complete
                            </button>
                            {b.checkIn <= today && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    if (firebaseUser) await updateFirestoreBookingStatus(b.ref, 'no_show');
                                    updateState((d) => {
                                      const target = d.bookings.find((x) => x.ref === b.ref);
                                      if (target && target.status === 'confirmed') target.status = 'no_show';
                                    });
                                    toast('Marked as no-show');
                                  } catch (err) {
                                    toast(err instanceof Error ? err.message : 'Could not update status');
                                  }
                                }}
                                className="min-h-[34px] px-3 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                              >
                                No-show
                              </button>
                            )}
                          </>
                        )}
                        {b.status === 'checked_in' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                if (firebaseUser) await updateFirestoreBookingStatus(b.ref, 'completed');
                                updateState((d) => {
                                  const target = d.bookings.find((x) => x.ref === b.ref);
                                  if (target && target.status === 'checked_in') target.status = 'completed';
                                });
                                toast('Marked as completed');
                              } catch (err) {
                                toast(err instanceof Error ? err.message : 'Could not update status');
                              }
                            }}
                            className="min-h-[34px] px-3 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCmpBookingRef(b.ref);
                            setCmpSubject('');
                            setCmpDesc('');
                          }}
                          className="min-h-[34px] px-3 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer hover:bg-[#FEF3C7]"
                        >
                          Complaint
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} className="p-8 text-center text-[#475569]">
                  No reservations match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[#475569]">{filtered.length} reservation(s). Net figure is total minus commission.</p>

      <ModalSheet open={!!cmpBookingRef} onClose={() => setCmpBookingRef(null)} title={`Report issue · ${cmpBookingRef || ''}`}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!firebaseUser || !cmpBookingRef) {
              toast('Sign in first to file a complaint');
              return;
            }
            const bk = S.bookings.find((x) => x.ref === cmpBookingRef);
            const prop = bk ? S.properties.find((x) => x.id === bk.propertyId) : undefined;
            if (!bk) return;
            setCmpBusy(true);
            try {
              await createComplaintFirestore({
                bookingRef: bk.ref,
                propertyId: bk.propertyId,
                propertyName: prop?.name || bk.propertyId,
                guestUid: bk.guestId || 'guest',
                hostUid: firebaseUser.uid,
                reporterUid: firebaseUser.uid,
                reporterRole: 'host',
                reporterName: firebaseUser.displayName || 'Host',
                subject: cmpSubject.trim(),
                description: cmpDesc.trim(),
              });
              setCmpBookingRef(null);
              toast('Complaint submitted to Super Admin');
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Could not submit complaint');
            } finally {
              setCmpBusy(false);
            }
          }}
          className="space-y-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">Subject</span>
            <input
              required
              maxLength={120}
              value={cmpSubject}
              onChange={(e) => setCmpSubject(e.target.value)}
              placeholder="e.g. Property damage or late check-out"
              className="min-h-[42px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">Details</span>
            <textarea
              required
              maxLength={2000}
              value={cmpDesc}
              onChange={(e) => setCmpDesc(e.target.value)}
              className="min-h-[96px] p-3 rounded-[10px] border border-[#E2E8F0] text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setCmpBookingRef(null)} className="flex-1 min-h-[40px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={cmpBusy} className="flex-1 min-h-[40px] rounded-full bg-[#0B1F3A] text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {cmpBusy ? 'Submitting…' : 'Submit complaint'}
            </button>
          </div>
        </form>
      </ModalSheet>
    </HostLayout>
  );
}

export function HostCalendarPage() {
  const { S, today, hostProperty, updateState, toast } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const p = S.properties.find((x) => x.id === hostProperty) || mineP[0];

  const [start, setStart] = useState(today);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkMinStay, setBulkMinStay] = useState('');

  if (!p) return null;
  const days = Array.from({ length: 21 }, (_, i) => addDays(start, i));

  const setOverride = (key: string, patch: { price?: number; rooms?: number; closed?: boolean; minStay?: number }) => {
    updateState((d) => {
      d.availability[key] = { ...(d.availability[key] || {}), ...patch };
    });
  };

  const applyBulk = (patch: { price?: number; closed?: boolean; minStay?: number }) => {
    if (!selectedKeys.length) {
      toast('Select dates first by clicking the day headers');
      return;
    }
    updateState((d) => {
      selectedKeys.forEach((k) => {
        d.availability[k] = { ...(d.availability[k] || {}), ...patch };
      });
    });
    toast(`Updated ${selectedKeys.length} date(s)`);
    setSelectedKeys([]);
  };

  return (
    <HostLayout cur="host-calendar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Calendar & rates</h1>
          <p className="text-sm text-[#475569]">
            {p.name} · edit price and rooms to sell straight in the grid. Click dates to multi-select for bulk edits.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              const prev = addDays(start, -21);
              setStart(prev < today ? today : prev);
            }}
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white grid place-items-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setStart(today)}
            className="min-h-[36px] px-3 rounded-full border border-[#E2E8F0] bg-white text-xs font-semibold cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setStart(addDays(start, 21))}
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white grid place-items-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {p.rooms.map((r) => (
        <div key={r.id} className="bg-white border border-[#E2E8F0] rounded-[24px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>
              {r.name} <span className="text-xs text-[#475569] font-normal">{r.unitNo}</span>
            </b>
            <span className="text-xs text-[#475569] tabular-nums">
              {r.count} unit(s) · base {p.currency === 'TZS' ? fmtTZS(r.base) : fmtUSD(r.base)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs" style={{ minWidth: `${21 * 62}px` }}>
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2 text-left"></th>
                  {days.map((d) => {
                    const key = `${r.id}|${d}`;
                    const on = selectedKeys.includes(key);
                    return (
                      <th
                        key={d}
                        onClick={() =>
                          setSelectedKeys((prev) => (on ? prev.filter((x) => x !== key) : [...prev, key]))
                        }
                        className={`py-2 px-1 text-right cursor-pointer select-none tabular-nums ${
                          on ? 'bg-[#FDE8EB] text-[#D90429]' : ''
                        }`}
                      >
                        {fmtDate(d, { weekday: 'narrow' })} {d.slice(8)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[#F1F5F9]">
                  <td className="py-2 text-[11px] font-bold uppercase text-[#475569]">Status</td>
                  {days.map((d) => {
                    const key = `${r.id}|${d}`;
                    const n = night(S, r, d);
                    return (
                      <td key={d} className="py-1.5 px-1 text-right">
                        <button
                          type="button"
                          onClick={() => setOverride(key, { closed: !n.closed })}
                          className={`px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            n.closed
                              ? 'bg-[#0F172A] text-white'
                              : n.left === 0
                                ? 'bg-[#FDE8EB] text-[#D90429]'
                                : 'border border-[#E2E8F0] text-[#15803D]'
                          }`}
                        >
                          {n.closed ? 'Closed' : n.left === 0 ? 'Sold' : 'Open'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
                <tr className="border-b border-[#F1F5F9]">
                  <td className="py-2 text-[11px] font-bold uppercase text-[#475569]">Price</td>
                  {days.map((d) => {
                    const key = `${r.id}|${d}`;
                    const n = night(S, r, d);
                    return (
                      <td key={d} className="py-1.5 px-1 text-right">
                        <input
                          defaultValue={n.price}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val > 0 && val !== n.price) {
                              setOverride(key, { price: val });
                              toast('Price saved');
                            }
                          }}
                          className="w-14 h-8 px-1.5 rounded-[8px] border border-[#E2E8F0] text-right tabular-nums"
                        />
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 text-[11px] font-bold uppercase text-[#475569]">To sell</td>
                  {days.map((d) => {
                    const key = `${r.id}|${d}`;
                    const n = night(S, r, d);
                    return (
                      <td key={d} className="py-1.5 px-1 text-right">
                        <input
                          defaultValue={n.total}
                          onBlur={(e) => {
                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                            if (val !== n.total) {
                              setOverride(key, { rooms: val });
                              toast('Units saved');
                            }
                          }}
                          className="w-11 h-8 px-1.5 rounded-[8px] border border-[#E2E8F0] text-right tabular-nums"
                        />
                        <div className="text-[10px] text-[#475569] tabular-nums">{n.left} left</div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 flex flex-wrap items-end gap-3">
        <b className="text-sm">{selectedKeys.length} date(s) selected</b>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase text-[#475569]">Set price</span>
          <input
            value={bulkPrice}
            onChange={(e) => setBulkPrice(e.target.value)}
            className="w-28 h-9 px-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const v = Number(bulkPrice);
            if (v > 0) applyBulk({ price: v });
            else toast('Enter a price');
          }}
          className="h-9 px-4 rounded-full bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
        >
          Apply price
        </button>
        <button
          type="button"
          onClick={() => applyBulk({ closed: true })}
          className="h-9 px-4 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
        >
          Close dates
        </button>
        <button
          type="button"
          onClick={() => applyBulk({ closed: false })}
          className="h-9 px-4 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
        >
          Open dates
        </button>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase text-[#475569]">Min stay</span>
          <input
            type="number"
            min={1}
            value={bulkMinStay}
            onChange={(e) => setBulkMinStay(e.target.value)}
            className="w-20 h-9 px-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const v = Number(bulkMinStay);
            if (v >= 1) applyBulk({ minStay: v });
          }}
          className="h-9 px-4 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
        >
          Set
        </button>
        <button
          type="button"
          onClick={() => setSelectedKeys([])}
          className="text-xs font-semibold text-[#D90429] cursor-pointer"
        >
          Clear
        </button>
      </div>
    </HostLayout>
  );
}

export function HostListingsPage() {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const myApps = S.applications.filter(
    (a) => a.kind === 'listing' && (a.applicantUid === firebaseUser?.uid || a.applicantUid === S.me.userId)
  );
  const [snoozeTarget, setSnoozeTarget] = useState<string | null>(null);
  const [reopenDate, setReopenDate] = useState(addDays(today, 14));
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [editTarget, setEditTarget] = useState<string | null>(null);
  const [editAbout, setEditAbout] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCleaning, setEditCleaning] = useState('');
  const [editBedrooms, setEditBedrooms] = useState('1');
  const [editBathrooms, setEditBathrooms] = useState('1');
  const [editMaxGuests, setEditMaxGuests] = useState('2');
  const [editAmenities, setEditAmenities] = useState('');
  const [editImageUrls, setEditImageUrls] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const openEditModal = (p: (typeof mineP)[number]) => {
    setEditTarget(p.id);
    setEditAbout(p.about || '');
    setEditPrice(String(p.rooms[0]?.base ?? 0));
    setEditCleaning('0');
    setEditBedrooms(String(p.bedrooms ?? 1));
    setEditBathrooms(String(parseInt(p.rooms[0]?.bathrooms || '1', 10) || 1));
    setEditMaxGuests(String(p.rooms[0]?.maxGuests ?? 2));
    setEditAmenities(Object.values(p.facilities || {}).flat().join(', '));
    setEditImageUrls((p.imageUrls || []).join('\n'));
  };

  return (
    <HostLayout cur="host-listings">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold">Listings</h1>
        <a
          href="/host/onboarding"
          className="min-h-[40px] px-4 rounded-full bg-[#FDE8EB] text-[#D90429] font-semibold text-sm inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Add property
        </a>
      </div>

      {myApps.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">Submitted applications</div>
          {myApps.map((app) => (
            <div key={app.id} className="p-3 rounded-[12px] border border-[#E2E8F0] flex flex-wrap items-start justify-between gap-2 text-sm">
              <div>
                <div className="font-semibold">{String(app.data.name || app.hostName)}</div>
                <div className="text-xs text-[#475569]">
                  {app.id} · Submitted {app.submitted}
                </div>
                {app.reviewReason && (
                  <div className="text-xs mt-1 text-[#92400E] bg-[#FEF3C7] px-2.5 py-1 rounded">
                    Admin note: {app.reviewReason}
                  </div>
                )}
              </div>
              <span
                className={`text-xs font-bold uppercase px-2.5 py-1 rounded-full ${
                  app.status === 'approved' || app.status === 'reinstated'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : app.status === 'rejected' || app.status === 'denied' || app.status === 'suspended'
                      ? 'bg-[#FCECEF] text-[#C41E3A]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {app.status.replace('_', ' ')}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {mineP.map((p) => {
          const rs = reviewScore(p, S);
          const checks = [
            ['Photos added', (p.imageUrls?.length || 0) > 0],
            ['Descriptions written', !!p.about],
            ['Policies complete', true],
            ['Payout method linked', !!p.payout?.acct],
          ] as const;
          const score = Math.round((checks.filter((c) => c[1]).length / checks.length) * 100);

          return (
            <div
              key={p.id}
              className="bg-white border border-[#E2E8F0] rounded-[24px] p-4 grid grid-cols-1 md:grid-cols-[180px_minmax(0,1fr)_240px] gap-4 items-start"
            >
              <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-[#F1F5F9]">
                <PropertyPhoto src={p.imageUrls?.[0]} alt={p.name} vibe={p.vibe} palette={p.palette} variant={0} />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl font-semibold">{p.name}</h3>
                  <span
                    className={`text-xs font-bold ${
                      p.status === 'open'
                        ? 'text-[#15803D]'
                        : p.status === 'snoozed'
                          ? 'text-[#D97706]'
                          : 'text-[#D90429]'
                    }`}
                  >
                    {p.status === 'open'
                      ? '· Open / Bookable'
                      : p.status === 'snoozed'
                        ? `· Snoozed until ${fmtDate(p.reopen)}`
                        : '· Closed'}
                  </span>
                  {p.approvalStatus && p.approvalStatus !== 'approved' && (
                    <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                      {p.approvalStatus.replace('_', ' ')}
                    </span>
                  )}
                </div>
                {p.reviewReason && p.approvalStatus && p.approvalStatus !== 'approved' && (
                  <div className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-1.5 rounded-[8px]">
                    Admin feedback: {p.reviewReason}
                  </div>
                )}
                <div className="text-sm text-[#475569] tabular-nums">
                  {p.number} · {p.type} · {p.address}
                </div>
                <div className="text-sm">
                  {p.rooms.length} unit type(s) ·{' '}
                  {rs.n ? `${rs.avg.toFixed(1)} / 10 from ${rs.n} reviews` : 'No reviews'} · Quality{' '}
                  <span className="text-[#F59E0B]">{'★'.repeat(p.quality)}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={`/stays/${encodeURIComponent(p.id)}`}
                    className="min-h-[34px] px-3.5 rounded-full border border-[#E2E8F0] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview as guest
                  </a>
                  <button
                    type="button"
                    onClick={() => openEditModal(p)}
                    className="min-h-[34px] px-3.5 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                  >
                    Edit details & price
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTarget(p.id);
                      setNewName(p.name);
                    }}
                    className="min-h-[34px] px-3.5 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                  >
                    Request name change
                  </button>
                  {p.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => setSnoozeTarget(p.id)}
                      className="min-h-[34px] px-3.5 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                    >
                      Schedule closure
                    </button>
                  ) : p.approvalStatus && p.approvalStatus !== 'approved' ? (
                    <span className="min-h-[34px] px-3.5 rounded-full bg-[#F1F5F9] text-[#64748B] text-xs font-semibold inline-flex items-center">
                      Awaiting admin approval
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        updateState((d) => {
                          const target = d.properties.find((x) => x.id === p.id);
                          if (target) {
                            target.status = 'open';
                            delete target.reopen;
                          }
                        });
                        if (firebaseUser) {
                          void updateHostPropertyStatus(p.id, { status: 'open' }).catch(() => {});
                        }
                        toast('Listing is bookable again');
                      }}
                      className="min-h-[34px] px-3.5 rounded-full bg-[#FDE8EB] text-[#D90429] text-xs font-semibold cursor-pointer"
                    >
                      Reopen now
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-[16px] border border-[#E2E8F0] space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span className="uppercase text-[#475569]">Page score</span>
                  <span className="tabular-nums">{score}%</span>
                </div>
                <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${score}%`, background: score === 100 ? '#15803D' : '#F59E0B' }}
                  />
                </div>
                <div className="space-y-1">
                  {checks.map(([label, ok]) => (
                    <div key={label} className={`text-xs flex items-center gap-1.5 ${ok ? 'text-[#475569]' : 'text-[#D90429]'}`}>
                      {ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ModalSheet open={!!snoozeTarget} onClose={() => setSnoozeTarget(null)} title="Schedule a temporary closure">
        <p className="text-sm text-[#475569] mb-4">
          The listing will be hidden from search until the reopening date. Existing bookings stay.
        </p>
        <label className="flex flex-col gap-1 mb-5">
          <span className="text-xs font-bold uppercase text-[#475569]">Reopen on</span>
          <input
            type="date"
            value={reopenDate}
            min={addDays(today, 1)}
            onChange={(e) => setReopenDate(e.target.value)}
            className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0]"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSnoozeTarget(null)}
            className="flex-1 min-h-[42px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const targetId = snoozeTarget;
              updateState((d) => {
                const target = d.properties.find((x) => x.id === targetId);
                if (target) {
                  target.status = 'closed';
                  audit(d, `host:${S.me.userId || 'user'}`, 'Closed listing', target.number);
                }
              });
              if (firebaseUser && targetId) {
                void updateHostPropertyStatus(targetId, { status: 'closed' }).catch(() => {});
              }
              setSnoozeTarget(null);
            }}
            className="flex-1 min-h-[42px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
          >
            Close indefinitely
          </button>
          <button
            type="button"
            onClick={() => {
              const targetId = snoozeTarget;
              updateState((d) => {
                const target = d.properties.find((x) => x.id === targetId);
                if (target) {
                  target.status = 'snoozed';
                  target.reopen = reopenDate;
                  audit(d, `host:${S.me.userId || 'user'}`, 'Snoozed listing', target.number);
                }
              });
              if (firebaseUser && targetId) {
                void updateHostPropertyStatus(targetId, { status: 'snoozed' }).catch(() => {});
              }
              setSnoozeTarget(null);
            }}
            className="flex-1 min-h-[42px] rounded-full bg-[#D90429] text-white text-sm font-semibold cursor-pointer"
          >
            Snooze
          </button>
        </div>
      </ModalSheet>

      <ModalSheet open={!!renameTarget} onClose={() => setRenameTarget(null)} title="Request a name change">
        <p className="text-sm text-[#475569] mb-4">
          The property number never changes. Admin approves new unique names.
        </p>
        <label className="flex flex-col gap-1 mb-4">
          <span className="text-xs font-bold uppercase text-[#475569]">New name</span>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0]"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRenameTarget(null)}
            className="flex-1 min-h-[42px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const prop = S.properties.find((x) => x.id === renameTarget);
              if (!prop || !isNameUnique(S, newName.trim(), prop.id)) {
                toast('That name is taken or empty');
                return;
              }
              updateState((d) => {
                d.applications.unshift({
                  id: `APP-${++d.counters.app}`,
                  kind: 'rename',
                  status: 'pending',
                  submitted: today,
                  hostName: S.users.find((u) => u.id === S.me.userId)?.name || firebaseUser?.displayName || 'Host',
                  hostType: 'individual',
                  data: { name: newName.trim(), from: prop.name, propertyId: prop.id },
                });
              });
              setRenameTarget(null);
              toast('Request sent to admin');
            }}
            className="flex-1 min-h-[42px] rounded-full bg-[#D90429] text-white text-sm font-semibold cursor-pointer"
          >
            Send request
          </button>
        </div>
      </ModalSheet>

      <ModalSheet open={!!editTarget} onClose={() => setEditTarget(null)} title="Edit listing details">
        {(() => {
          const prop = S.properties.find((x) => x.id === editTarget);
          if (!prop) return null;
          const nextAmenities = editAmenities.split(',').map((s) => s.trim()).filter(Boolean);
          const origAmenities = Object.values(prop.facilities || {}).flat();
          const nextImageUrls = editImageUrls.split('\n').map((s) => s.trim()).filter(Boolean);
          const origImageUrls = prop.imageUrls || [];
          const triggersReview =
            editAbout.trim() !== (prop.about || '').trim() ||
            Number(editBedrooms) !== (prop.bedrooms ?? 1) ||
            Number(editBathrooms) !== (parseInt(prop.rooms[0]?.bathrooms || '1', 10) || 1) ||
            Number(editMaxGuests) !== (prop.rooms[0]?.maxGuests ?? 2) ||
            JSON.stringify(nextAmenities) !== JSON.stringify(origAmenities) ||
            JSON.stringify(nextImageUrls) !== JSON.stringify(origImageUrls);
          return (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEditSaving(true);
                try {
                  const patch: Parameters<typeof updateHostPropertyStatus>[1] = {
                    basePriceUSD: Math.max(1, Number(editPrice) || 1),
                    cleaningFeeUSD: Math.max(0, Number(editCleaning) || 0),
                  };
                  if (triggersReview) {
                    patch.about = editAbout.trim();
                    patch.bedrooms = Math.max(1, Math.round(Number(editBedrooms) || 1));
                    patch.bathrooms = Math.max(1, Math.round(Number(editBathrooms) || 1));
                    patch.maxGuests = Math.max(1, Math.round(Number(editMaxGuests) || 1));
                    patch.amenities = nextAmenities;
                    patch.imageUrls = nextImageUrls;
                  }
                  if (firebaseUser) {
                    await updateHostPropertyStatus(prop.id, patch);
                  }
                  updateState((d) => {
                    const target = d.properties.find((x) => x.id === prop.id);
                    if (!target) return;
                    if (target.rooms[0]) {
                      target.rooms[0].base = patch.basePriceUSD!;
                      if (triggersReview) {
                        target.rooms[0].bathrooms = String(patch.bathrooms!);
                        target.rooms[0].maxGuests = patch.maxGuests!;
                      }
                    }
                    if (triggersReview) {
                      target.about = patch.about!;
                      target.imageUrls = patch.imageUrls!;
                      target.facilities = { Highlights: nextAmenities };
                      target.approvalStatus = 'pending';
                      target.status = 'closed';
                    }
                  });
                  setEditTarget(null);
                  toast(
                    triggersReview
                      ? 'Saved. Your listing is hidden and back in Pending review.'
                      : 'Prices saved without requiring re-review.'
                  );
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not save listing');
                } finally {
                  setEditSaving(false);
                }
              }}
              className="space-y-3"
            >
              {triggersReview && (
                <div className="p-3 rounded-[12px] bg-[#FEF3C7] border border-[#F59E0B] text-xs text-[#92400E]">
                  <strong>Heads up:</strong> Saving changes to description, photos, amenities, bedrooms, bathrooms, or
                  max guests will temporarily hide this listing from search and send it back to{' '}
                  <strong>Pending review</strong> until an admin approves it again.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Base price (USD)</span>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Cleaning fee (USD)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editCleaning}
                    onChange={(e) => setEditCleaning(e.target.value)}
                    className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Bedrooms</span>
                  <input
                    type="number"
                    min={1}
                    value={editBedrooms}
                    onChange={(e) => setEditBedrooms(e.target.value)}
                    className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Bathrooms</span>
                  <input
                    type="number"
                    min={1}
                    value={editBathrooms}
                    onChange={(e) => setEditBathrooms(e.target.value)}
                    className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Max guests</span>
                  <input
                    type="number"
                    min={1}
                    value={editMaxGuests}
                    onChange={(e) => setEditMaxGuests(e.target.value)}
                    className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Description</span>
                <textarea
                  value={editAbout}
                  onChange={(e) => setEditAbout(e.target.value)}
                  className="min-h-[84px] p-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Amenities (comma separated)</span>
                <input
                  value={editAmenities}
                  onChange={(e) => setEditAmenities(e.target.value)}
                  className="min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Image URLs (one per line)</span>
                <textarea
                  value={editImageUrls}
                  onChange={(e) => setEditImageUrls(e.target.value)}
                  placeholder="https://..."
                  className="min-h-[72px] p-3 rounded-[10px] border border-[#E2E8F0] text-xs font-mono"
                />
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="flex-1 min-h-[40px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="flex-1 min-h-[40px] rounded-full bg-[#0B1F3A] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {editSaving ? 'Saving…' : triggersReview ? 'Save & send for review' : 'Save prices'}
                </button>
              </div>
            </form>
          );
        })()}
      </ModalSheet>
    </HostLayout>
  );
}

export function HostInboxPage() {
  const { S, today, updateState } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const threads = S.threads.filter((t) => mineP.some((p) => p.id === t.propertyId));
  const [tab, setTab] = useState<'res' | 'cs' | 'plat'>('res');
  const [selectedId, setSelectedId] = useState<string>('');
  const [replyText, setReplyText] = useState('');

  const cur = threads.find((t) => t.id === selectedId) || threads[0];
  const booking = cur && S.bookings.find((x) => x.ref === cur.ref);
  const SAVED = [
    'Karibu! Check-in is from 14:00; the caretaker will meet you with the keys.',
    'Please bring your booking reference and ID at check-in.',
    'Free parking is available in the compound.',
  ];

  const handleRequestAction = (msgIdx: number, status: 'approved' | 'declined') => {
    if (!cur) return;
    updateState((d) => {
      const target = d.threads.find((t) => t.id === cur.id);
      if (target) {
        target.messages[msgIdx].status = status;
        target.messages.push({
          from: 'host',
          text: status === 'approved' ? 'Request approved — see you then!' : 'Sorry, we can’t do that this time.',
          at: today,
        });
      }
    });
  };

  return (
    <HostLayout cur="host-inbox">
      <h1 className="font-display text-3xl font-bold">Inbox</h1>
      <div className="flex flex-wrap gap-2">
        {[
          ['res', 'Reservation messages', threads.length],
          ['cs', 'Customer service', 0],
          ['plat', 'ShortStay messages', S.platformNotices.length],
        ].map(([k, label, count]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k as 'res' | 'cs' | 'plat')}
            className={`min-h-[38px] px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
              tab === k ? 'bg-[#D90429] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
            }`}
          >
            <span>{label}</span>
            <span className="tabular-nums opacity-80">({count})</span>
          </button>
        ))}
      </div>

      {tab === 'plat' && (
        <div className="space-y-3">
          {S.platformNotices.map((n, i) => (
            <div key={i} className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 flex items-center gap-3 text-sm">
              <Bell className="w-4 h-4 text-[#D90429] shrink-0" />
              <span>
                <b>{fmtDate(n.at)}</b> · {n.text}
              </span>
            </div>
          ))}
          <p className="text-xs text-[#475569]">One-way notices to the property. Guests never see these.</p>
        </div>
      )}

      {tab === 'cs' && (
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center space-y-2">
          <h3 className="font-display text-xl font-semibold">No conversations yet</h3>
          <p className="text-sm text-[#475569]">
            When a guest or you ask ShortStay for help with a reservation, a three-way thread opens here, linked to the
            booking.
          </p>
        </div>
      )}

      {tab === 'res' &&
        (cur ? (
          <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_240px] gap-4 items-start">
            <div className="space-y-2">
              {threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    updateState((d) => {
                      const target = d.threads.find((x) => x.id === t.id);
                      if (target) target.unread = 0;
                    });
                  }}
                  className={`w-full text-left p-3.5 rounded-[16px] border bg-white cursor-pointer ${
                    t.id === cur.id ? 'border-[#D90429]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex justify-between items-center text-sm font-semibold">
                    <span>{t.guest}</span>
                    {t.unread > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#D90429] text-white text-[11px]">{t.unread}</span>
                    )}
                  </div>
                  <div className="text-xs text-[#475569]">
                    {t.ref} · {S.properties.find((p) => p.id === t.propertyId)?.name}
                  </div>
                </button>
              ))}
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-3">
              <div className="p-3 rounded-[14px] bg-[#FDE8EB] text-xs flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#D90429] shrink-0" />
                <span>Never share bank details or ask guests to pay outside ShortStay. Report suspicious links.</span>
              </div>

              {cur.messages.map((m, i) =>
                m.from === 'request' ? (
                  <div key={i} className="p-4 rounded-[16px] border border-[#F59E0B] space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#F59E0B]" />
                        {m.kind} request
                      </span>
                      <span className="text-xs font-bold uppercase text-[#475569]">{m.status}</span>
                    </div>
                    <p className="text-sm">{m.text}</p>
                    {m.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleRequestAction(i, 'approved')}
                          className="min-h-[34px] px-4 rounded-full bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestAction(i, 'declined')}
                          className="min-h-[34px] px-4 rounded-full border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    key={i}
                    className={`max-w-[80%] p-3 rounded-[16px] text-sm ${
                      m.from === 'host' ? 'ml-auto bg-[#020618] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
                    }`}
                  >
                    {m.from === 'platform' && <b>ShortStay: </b>}
                    {m.text}
                    <div className="text-[11px] opacity-70 mt-1">
                      {m.at} · {m.from === 'host' ? 'Delivered' : 'Guest'}
                    </div>
                  </div>
                )
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {SAVED.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setReplyText(tpl)}
                    className="min-h-[32px] px-3 rounded-full bg-[#F1F5F9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#E2E8F0]"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Template {idx + 1}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!replyText.trim()) return;
                  const txt = replyText.trim();
                  updateState((d) => {
                    const target = d.threads.find((t) => t.id === cur.id);
                    if (target) target.messages.push({ from: 'host', text: txt, at: today });
                  });
                  setReplyText('');
                }}
                className="flex gap-2"
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${cur.guest}…`}
                  required
                  className="flex-1 min-h-[42px] px-3 rounded-[12px] border border-[#E2E8F0]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-full bg-[#D90429] text-white font-semibold cursor-pointer"
                >
                  Send
                </button>
              </form>
            </div>

            <aside className="bg-white border border-[#E2E8F0] rounded-[20px] p-4 text-sm space-y-1.5">
              {booking && (
                <>
                  <div className="text-[11px] font-bold uppercase text-[#475569]">Booking</div>
                  <b className="tabular-nums">{booking.ref}</b>
                  <div>{S.properties.find((p) => p.id === booking.propertyId)?.name}</div>
                  <div>
                    {fmtDate(booking.checkIn)} – {fmtDate(booking.checkOut)}
                  </div>
                  <div>{booking.adults} adult(s)</div>
                  <div className="tabular-nums">
                    <b>{fmtTZS(booking.totalTZS)}</b> · {booking.payment.method}
                  </div>
                  <div className="text-xs text-[#475569]">{booking.requests || 'No special requests'}</div>
                  <div className="text-xs font-bold text-[#15803D]">{booking.status}</div>
                </>
              )}
            </aside>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center text-sm text-[#475569]">
            No guest messages yet.
          </div>
        ))}
    </HostLayout>
  );
}

export function HostReviewsPage() {
  const { S, today, updateState, toast } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const ids = mineP.map((p) => p.id);
  const rs = S.reviews.filter((r) => ids.includes(r.propertyId)).sort((a, b) => b.date.localeCompare(a.date));
  const avg = rs.length ? rs.reduce((s, r) => s + r.score, 0) / rs.length : 0;
  const replied = rs.filter((r) => r.reply).length;
  const cats = rs.length ? Object.keys(rs[0].cats) : [];
  const words = ['toilet', 'wifi', 'noise', 'clean', 'parking', 'home', 'caretaker', 'quiet'];
  const themes = words
    .map((w) => [w, rs.filter((r) => `${r.liked} ${r.disliked}`.toLowerCase().includes(w)).length] as const)
    .filter((x) => x[1] > 0);

  return (
    <HostLayout cur="host-reviews">
      <h1 className="font-display text-3xl font-bold">Reviews</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Average score', avg ? `${avg.toFixed(2)} / 10` : '—'],
          ['Total reviews', String(rs.length)],
          ['Reply rate', rs.length ? `${Math.round((replied / rs.length) * 100)}%` : '—'],
          ['Below 8', String(rs.filter((r) => r.score < 8).length)],
        ].map(([label, val]) => (
          <div key={label} className="bg-white border border-[#E2E8F0] rounded-[20px] p-4">
            <div className="text-[11px] font-bold uppercase text-[#475569]">{label}</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1">{val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-4">
          <h3 className="font-display text-lg font-semibold">Category scores</h3>
          {ids
            .filter((id) => rs.some((r) => r.propertyId === id))
            .map((id) => {
              const list = rs.filter((r) => r.propertyId === id);
              return (
                <div key={id} className="space-y-1.5">
                  <div className="text-sm font-semibold">{S.properties.find((p) => p.id === id)?.name}</div>
                  {cats.map((c) => {
                    const v = list.reduce((s, r) => s + r.cats[c], 0) / list.length;
                    return (
                      <div key={c} className="grid grid-cols-[130px_1fr_32px] gap-2 items-center text-xs">
                        <span>{c}</span>
                        <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${v * 10}%`, background: v < 8 ? '#F59E0B' : '#020618' }}
                          />
                        </div>
                        <b className="text-right tabular-nums">{v.toFixed(1)}</b>
                      </div>
                    );
                  })}
                </div>
              );
            })}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold">Alerts and insights</h3>
          {rs.filter((r) => r.score < 8).length > 0 ? (
            rs
              .filter((r) => r.score < 8)
              .map((r) => (
                <div key={r.ref} className="text-sm text-[#D90429] flex items-center gap-1.5">
                  <Flag className="w-4 h-4" />
                  <span>
                    {r.guest} scored {r.score} at {S.properties.find((p) => p.id === r.propertyId)?.name}
                  </span>
                </div>
              ))
          ) : (
            <p className="text-sm text-[#15803D]">No scores below 8.</p>
          )}
          <div className="text-[11px] font-bold uppercase text-[#475569] pt-2">What guests mention</div>
          <div className="flex flex-wrap gap-2">
            {themes.map(([w, count]) => (
              <span
                key={w}
                className={`text-xs font-semibold ${
                  ['toilet', 'noise'].includes(w) ? 'text-[#D90429]' : 'text-[#15803D]'
                }`}
              >
                {w} · {count}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {rs.map((r) => {
          const idx = S.reviews.indexOf(r);
          return (
            <div key={r.ref} className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">
                  <b>{r.guest}</b> · {S.properties.find((p) => p.id === r.propertyId)?.name} ·{' '}
                  <span className="text-xs text-[#475569]">
                    {fmtDate(r.date)} · {r.ref} · ShortStay
                  </span>
                </span>
                <span className="inline-flex items-center justify-center min-w-[38px] h-8 px-2 rounded-t-[10px] rounded-br-[10px] rounded-bl-[2px] bg-[#020618] text-white font-display font-bold text-sm tabular-nums">
                  {r.score.toFixed(1)}
                </span>
              </div>
              <p className="text-sm flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#15803D]" />
                <span>{r.liked}</span>
              </p>
              {r.disliked && (
                <p className="text-sm text-[#475569] flex items-center gap-1.5">
                  <X className="w-4 h-4" />
                  <span>{r.disliked}</span>
                </p>
              )}
              {r.reply ? (
                <p className="text-xs bg-[#F1F5F9] p-3 rounded-[12px]">
                  <b>Your reply:</b> {r.reply}
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = String(new FormData(e.currentTarget).get('t') || '').trim();
                    if (!v) return;
                    updateState((d) => {
                      d.reviews[idx].reply = v;
                    });
                    toast('Reply published');
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="t"
                    placeholder="Reply publicly…"
                    className="flex-1 min-h-[40px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-full bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Reply
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => {
                  updateState((d) => {
                    d.reviews[idx].reported = true;
                    d.applications.unshift({
                      id: `APP-${++d.counters.app}`,
                      kind: 'review',
                      status: 'pending',
                      submitted: today,
                      hostName: S.users.find((u) => u.id === S.me.userId)?.name || 'Host',
                      hostType: 'individual',
                      data: { name: `Reported review · ${r.ref}`, idx },
                    });
                  });
                  toast('Sent to Trust & Safety');
                }}
                className="text-xs font-semibold text-[#D90429] inline-flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Report as unfair
              </button>
            </div>
          );
        })}
      </div>
    </HostLayout>
  );
}

export function HostPayoutsPage() {
  const { S } = useApp();
  const [invOpen, setInvOpen] = useState(false);

  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const mineB = S.bookings.filter((b) => mineP.some((p) => p.id === b.propertyId));
  const held = mineB.filter((b) => b.status !== 'cancelled' && b.payment.escrow === 'held');
  const paid = S.payouts.filter((po) => mineP.some((p) => p.id === po.propertyId));
  const paidGrossTZS = held.reduce((s, b) => s + b.totalTZS, 0);
  const paidCommTZS = held.reduce((s, b) => s + b.commissionTZS, 0);
  const totalNights = held.reduce((s, b) => s + nightsBetween(b.checkIn, b.checkOut).length, 0);

  return (
    <HostLayout cur="host-payouts">
      <h1 className="font-display text-3xl font-bold">Payouts</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Properties', String(mineP.length)],
          ['Open / bookable', String(mineP.filter((p) => p.status === 'open').length)],
          ['Awaiting payout', fmtTZS(held.reduce((s, b) => s + b.hostNetTZS, 0))],
          ['Paid out', fmtTZS(paid.reduce((s, po) => s + po.netTZS, 0))],
        ].map(([label, val]) => (
          <div key={label} className="bg-white border border-[#E2E8F0] rounded-[20px] p-4">
            <div className="text-[11px] font-bold uppercase text-[#475569]">{label}</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1 truncate">{val}</div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-left text-[11px] font-bold uppercase text-[#475569]">
              <th className="p-3.5">Property & ID</th>
              <th className="p-3.5">Payments</th>
              <th className="p-3.5">Payout method</th>
              <th className="p-3.5">Payout timing</th>
              <th className="p-3.5">Account</th>
            </tr>
          </thead>
          <tbody>
            {mineP.length > 0 ? (
              mineP.map((p) => (
                <tr key={p.id} className="border-b border-[#F1F5F9] last:border-b-0">
                  <td className="p-3.5">
                    <b>{p.name}</b>
                    <div className="text-xs text-[#475569] tabular-nums">
                      {p.number} · {p.status === 'open' ? 'Open' : 'Closed'}
                    </div>
                  </td>
                  <td className="p-3.5">Manual payment verification</td>
                  <td className="p-3.5">{p.payout?.method || 'Not set'}</td>
                  <td className="p-3.5">After payment confirmation</td>
                  <td className="p-3.5 tabular-nums">{p.payout?.acct || 'Not configured'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="p-6 text-center text-[#475569]">
                  No properties linked to your account yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 className="font-display text-xl font-semibold">Confirmed paid bookings (awaiting payout)</h3>
      <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-left text-[11px] font-bold uppercase text-[#475569]">
              <th className="p-3.5">Booking</th>
              <th className="p-3.5">Property</th>
              <th className="p-3.5">Check-in</th>
              <th className="p-3.5 text-right">Gross</th>
              <th className="p-3.5 text-right">Commission</th>
              <th className="p-3.5 text-right">You receive</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {held.length > 0 ? (
              held.map((b) => (
                <tr key={b.ref} className="border-b border-[#F1F5F9] last:border-b-0">
                  <td className="p-3.5 font-semibold tabular-nums">{b.ref}</td>
                  <td className="p-3.5">{S.properties.find((p) => p.id === b.propertyId)?.name}</td>
                  <td className="p-3.5">{fmtDate(b.checkIn)}</td>
                  <td className="p-3.5 text-right tabular-nums">{fmtTZS(b.totalTZS)}</td>
                  <td className="p-3.5 text-right tabular-nums">{fmtTZS(b.commissionTZS)}</td>
                  <td className="p-3.5 text-right font-bold tabular-nums">{fmtTZS(b.hostNetTZS)}</td>
                  <td className="p-3.5 text-xs text-[#475569]">Reviewed by admin</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="p-6 text-center text-[#475569]">
                  No confirmed paid bookings awaiting payout. Unpaid booking requests do not appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 className="font-display text-xl font-semibold">History</h3>
      <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-left text-[11px] font-bold uppercase text-[#475569]">
              <th className="p-3.5">Payout</th>
              <th className="p-3.5">Booking</th>
              <th className="p-3.5">Method</th>
              <th className="p-3.5">Date</th>
              <th className="p-3.5 text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            {paid.length > 0 ? (
              paid.map((po) => (
                <tr key={po.id} className="border-b border-[#F1F5F9] last:border-b-0">
                  <td className="p-3.5 tabular-nums">{po.id}</td>
                  <td className="p-3.5 tabular-nums">{po.ref}</td>
                  <td className="p-3.5">{po.method}</td>
                  <td className="p-3.5">{new Date(po.at).toLocaleDateString('en-GB')}</td>
                  <td className="p-3.5 text-right font-bold tabular-nums">{fmtTZS(po.netTZS)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="p-6 text-center text-[#475569]">
                  No payouts recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[18px] p-4 text-sm flex items-center gap-2">
        <BookOpen className="w-4 h-4 text-[#475569]" />
        <span>Statement reflects verified paid bookings ({S.config.commissionPct}% commission).</span>
        <button type="button" onClick={() => setInvOpen(true)} className="text-[#D90429] font-semibold cursor-pointer">
          View summary
        </button>
      </div>

      <ModalSheet open={invOpen} onClose={() => setInvOpen(false)} title="Paid bookings summary">
        <table className="w-full text-sm mb-4">
          <tbody>
            <tr className="border-b border-[#E2E8F0]">
              <td className="py-2.5">Room nights</td>
              <td className="py-2.5 text-right tabular-nums">{totalNights}</td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="py-2.5">Confirmed guest payments</td>
              <td className="py-2.5 text-right tabular-nums">{fmtTZS(paidGrossTZS)}</td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="py-2.5">Commission ({S.config.commissionPct}%)</td>
              <td className="py-2.5 text-right tabular-nums">{fmtTZS(paidCommTZS)}</td>
            </tr>
            <tr>
              <td className="py-2.5">Status</td>
              <td className="py-2.5 text-right font-semibold text-[#15803D]">Deducted at payout</td>
            </tr>
          </tbody>
        </table>
        <button
          type="button"
          onClick={() => setInvOpen(false)}
          className="w-full min-h-[42px] rounded-full border border-[#E2E8F0] font-semibold text-sm cursor-pointer"
        >
          Close
        </button>
      </ModalSheet>
    </HostLayout>
  );
}

export function HostInsightsPage() {
  const { S, today } = useApp();
  const mineP = S.properties.filter((p) => Boolean(S.me.userId) && p.hostId === S.me.userId);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i));

  const rows = mineP.map((p) => {
    let sold = 0;
    let cap = 0;
    p.rooms.forEach((r) =>
      days.forEach((d) => {
        const n = night(S, r, d);
        cap += n.total;
        sold += n.total - n.left;
      })
    );
    const bs = S.bookings.filter((b) => b.propertyId === p.id && b.status === 'confirmed');
    const nights = bs.reduce((s, b) => s + nightsBetween(b.checkIn, b.checkOut).length, 0);
    const rev = bs.reduce((s, b) => s + b.totalTZS, 0);
    return { p, occ: cap ? sold / cap : 0, adr: nights ? rev / nights : 0 };
  });

  return (
    <HostLayout cur="host-insights">
      <div>
        <h1 className="font-display text-3xl font-bold">Insights</h1>
        <p className="text-sm text-[#475569]">
          Next 30 days occupancy and confirmed revenue from your active listings.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-4">
        {rows.length > 0 ? (
          rows.map((r) => (
            <div key={r.p.id} className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <b>{r.p.name}</b>
                <span className="tabular-nums">
                  {Math.round(r.occ * 100)}% · ADR {fmtTZS(r.adr)}
                </span>
              </div>
              <div className="relative h-3 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div className="h-full bg-[#020618] rounded-full" style={{ width: `${r.occ * 100}%` }} />
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-[#475569]">No property insights available yet.</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          [
            'Listing quality',
            'Keep descriptions, photos, and amenities accurate. Edits to those fields are reviewed before going live.',
          ],
          [
            'Photos',
            'Clear photos of every room help guests decide faster when browsing listings.',
          ],
          [
            'Pricing',
            'You can update base prices and calendar availability at any time without triggering re-review.',
          ],
        ].map(([title, desc]) => (
          <div key={title} className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 space-y-1.5">
            <b className="font-display text-base">{title}</b>
            <p className="text-sm text-[#475569]">{desc}</p>
          </div>
        ))}
      </div>
    </HostLayout>
  );
}
