import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  BadgeCheck,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  Clock,
  Lock,
  MessageSquare,
  Phone,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PASSES,
  addDays,
  cancelBooking,
  cancellationFee,
  confirmHold,
  createHold,
  quote,
  releaseExpiredHolds,
  releaseHold,
} from '../lib/engine';
import { createFirestoreBooking, updateFirestoreBookingStatus } from '../lib/firestoreSync';
import type { Booking, PassType } from '../types/shortstay';
import { ModalSheet, SceneArtwork, fmtDate, fmtTZS, fmtUSD2 } from '../components/ui';

const STEPS = ['Your selection', 'Your details', 'Final step: pay', 'Done'];
const METHODS = [
  ['mpesa', 'M-Pesa', 'Vodacom'],
  ['airtel', 'Airtel Money', 'Airtel'],
  ['mixx', 'Mixx by Yas', 'Yas (Tigo)'],
  ['halo', 'HaloPesa', 'Halotel'],
  ['card', 'Card', 'Visa · Mastercard → nTZS'],
] as const;

function QRCanvas({ code }: { code: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    QRCode.toCanvas(ref.current, code, {
      width: 176,
      margin: 1,
      color: { dark: '#0E2A33', light: '#FFFFFF' },
    }).catch(() => {});
  }, [code]);
  return <canvas ref={ref} className="w-[176px] h-[176px]" aria-label={`QR code ${code}`} />;
}

export function StayPassCard({ booking, fresh = false }: { booking: Booking; fresh?: boolean }) {
  const { S, today, updateState, toast, firebaseUser } = useApp();
  const [cancelOpen, setCancelOpen] = useState(false);

  const p = S.properties.find((x) => x.id === booking.propertyId);
  const r = p?.rooms.find((x) => x.id === booking.roomTypeId);
  if (!p || !r) return null;

  const first = (booking.guest.name || '').split(' ')[0];
  const feePreview = cancellationFee(booking, Date.now(), today);

  const handleConfirmCancel = () => {
    let refundAmt = 0;
    let nextEscrow: Booking['payment']['escrow'] = 'refunded';
    updateState((draft) => {
      const res = cancelBooking(draft, booking.ref, Date.now(), today);
      if (res.ok) {
        refundAmt = res.refund;
        const updated = draft.bookings.find((x) => x.ref === booking.ref);
        if (updated) nextEscrow = updated.payment.escrow;
      }
    });
    if (firebaseUser) {
      void updateFirestoreBookingStatus(booking.ref, 'cancelled', nextEscrow).catch((err) => {
        console.error('Booking cancel sync failed:', err);
      });
    }
    setCancelOpen(false);
    toast(`Cancelled. Refund ${fmtTZS(refundAmt)}`);
  };

  return (
    <div className="space-y-4">
      {fresh && (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
            <Check className="w-4 h-4" />
            Payment received
          </span>
          <h1 className="font-display text-3xl font-bold text-[#0F172A]">You&apos;re booked, {first}</h1>
          <p className="text-sm text-[#475569]">We&apos;ve also sent your pass by WhatsApp, SMS and email.</p>
        </div>
      )}

      <div className="bg-[#0E2A33] text-white rounded-[24px] p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between text-xs text-[#9DB7BF]">
          <span className="font-bold uppercase tracking-wider">
            StayToken · {PASSES[booking.pass]?.label || 'Night'} pass
          </span>
          <span className="tabular-nums">#{booking.ref.slice(3, 7)}</span>
        </div>
        <h3 className="font-display text-xl font-semibold text-white">
          {p.name} · {r.code}
        </h3>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#9DB7BF]">Check-in</div>
            <div className="font-semibold">
              {fmtDate(booking.checkIn)}, from {p.checkIn[0]}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#9DB7BF]">Check-out</div>
            <div className="font-semibold">
              {fmtDate(booking.checkOut)}, by {p.checkOut[1]}
            </div>
          </div>
        </div>
        <div className="bg-white rounded-[14px] p-3 w-[200px] h-[200px] mx-auto grid place-items-center">
          <QRCanvas code={`SSPASS:${booking.ref}:${p.number}`} />
        </div>
        <p className="text-xs text-center text-[#9DB7BF]">
          {booking.status === 'cancelled'
            ? 'This pass was cancelled'
            : 'Show this code at reception or the door lock'}
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-hidden">
        <table className="w-full text-sm">
          <tbody>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Paid</td>
              <td className="p-3.5 text-right tabular-nums">
                <b>{fmtTZS(booking.totalTZS)}</b> via {booking.payment.method}
              </td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Funds</td>
              <td className="p-3.5 text-right">
                {booking.payment.escrow === 'held'
                  ? 'In escrow until check-in'
                  : booking.payment.escrow === 'released'
                    ? 'Released to host'
                    : booking.payment.escrow === 'refunded'
                      ? 'Refunded'
                      : 'Partly refunded'}
              </td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Free cancellation</td>
              <td className="p-3.5 text-right">
                {booking.nonref ? 'Non-refundable' : booking.freeUntil ? `Until ${fmtDate(booking.freeUntil)}, 14:00` : '—'}
              </td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Booking ref</td>
              <td className="p-3.5 text-right font-bold tabular-nums">{booking.ref}</td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Property no.</td>
              <td className="p-3.5 text-right tabular-nums">
                {p.number} · {r.unitNo}
              </td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Address</td>
              <td className="p-3.5 text-right">{p.address}</td>
            </tr>
            <tr className="border-b border-[#E2E8F0]">
              <td className="p-3.5 text-[#475569]">Key collection</td>
              <td className="p-3.5 text-right text-xs">{p.keyCollection}</td>
            </tr>
            <tr>
              <td className="p-3.5 text-[#475569]">Status</td>
              <td className="p-3.5 text-right">
                {booking.status === 'confirmed' ? (
                  <span className="font-semibold text-[#15803D]">Confirmed</span>
                ) : (
                  <span className="font-semibold text-[#D90429]">
                    Cancelled · refund {fmtTZS(booking.refundTZS || 0)}
                  </span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {booking.status === 'confirmed' && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              toast('Transfer: enter the new guest’s +255 number — the pass moves to them, the old QR stops working')
            }
            className="min-h-[42px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F1F5F9]"
          >
            <ArrowLeftRight className="w-4 h-4" />
            Transfer pass
          </button>
          <button
            type="button"
            onClick={() => setCancelOpen(true)}
            className="min-h-[42px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
            Cancel booking
          </button>
          <a
            href="#messages"
            className="min-h-[42px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F1F5F9]"
          >
            <MessageSquare className="w-4 h-4" />
            Message the host
          </a>
          <button
            type="button"
            onClick={() => toast('Calendar invite ready for download')}
            className="min-h-[42px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F1F5F9]"
          >
            <Calendar className="w-4 h-4" />
            Add to calendar
          </button>
        </div>
      )}

      <div className="flex items-center justify-center gap-3 text-sm pt-1">
        <a href="https://basescan.org" target="_blank" rel="noopener noreferrer" className="text-[#D90429] font-semibold">
          View pass on Base
        </a>
        <span className="text-[#94A3B8]">·</span>
        <a href="#trips" className="text-[#D90429] font-semibold">
          My trips
        </a>
        <span className="text-[#94A3B8]">·</span>
        <a href="#home" className="text-[#D90429] font-semibold">
          Back to start
        </a>
      </div>

      <ModalSheet open={cancelOpen} onClose={() => setCancelOpen(false)} title={`Cancel ${booking.ref}?`}>
        <p className="text-sm text-[#475569] mb-5">
          {feePreview.why}. Fee <b className="tabular-nums">{fmtTZS((booking.totalTZS * feePreview.pct) / 100)}</b>, refund{' '}
          <b className="text-[#15803D] tabular-nums">{fmtTZS((booking.totalTZS * (100 - feePreview.pct)) / 100)}</b> to your{' '}
          {booking.payment.method}.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setCancelOpen(false)}
            className="flex-1 min-h-[44px] rounded-full border border-[#E2E8F0] font-semibold text-sm cursor-pointer"
          >
            Keep booking
          </button>
          <button
            type="button"
            onClick={handleConfirmCancel}
            className="flex-1 min-h-[44px] rounded-full bg-[#D90429] text-white font-semibold text-sm cursor-pointer"
          >
            Cancel booking
          </button>
        </div>
      </ModalSheet>
    </div>
  );
}

export function CheckoutPage() {
  const { S, co, setCo, today, go, updateState, toast } = useApp();

  if (!co) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-12 text-center space-y-3">
          <h2 className="font-display text-2xl font-bold">Nothing selected yet</h2>
          <p className="text-sm text-[#475569]">Pick a stay and press “I&apos;ll reserve”.</p>
          <a href="#search" className="inline-block px-6 py-3 rounded-full bg-[#D90429] text-white font-semibold">
            Find a stay
          </a>
        </div>
      </div>
    );
  }

  const qt = quote(S, { ...co, member: S.me.signedIn, now: today });
  const p = qt.property;

  const submitDetails = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const first = String(f.get('first') || '');
    const last = String(f.get('last') || '');
    setCo((prev) =>
      prev
        ? {
            ...prev,
            step: 2,
            guest: {
              first,
              last,
              name: `${first} ${last}`.trim(),
              email: String(f.get('email') || ''),
              phone: String(f.get('phone') || ''),
              country: String(f.get('country') || 'Tanzania'),
              for: (f.get('for') as 'me' | 'other') || 'me',
              arrival: String(f.get('arrival') || ''),
              bed: String(f.get('bed') || ''),
              req: String(f.get('req') || ''),
            },
            extras: { taxi: Boolean(f.get('taxi')), car: Boolean(f.get('car')) },
          }
        : null
    );
    window.scrollTo(0, 0);
  };

  const submitPay = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const method = String(f.get('m') || 'mpesa');
    const mm = String(f.get('mm') || '').trim();
    if (method !== 'card' && !/^\+?255\s?[67]\d{2}\s?\d{3}\s?\d{3}$/.test(mm)) {
      toast('Enter a Tanzanian mobile number: +255 7XX XXX XXX');
      return;
    }

    let holdResult: ReturnType<typeof createHold> | null = null;
    updateState((draft) => {
      holdResult = createHold(draft, {
        ...co,
        member: draft.me.signedIn,
        now: today,
        requests: [co.guest.req, co.guest.arrival].filter(Boolean).join(' · '),
      });
    });

    if (!holdResult || !(holdResult as ReturnType<typeof createHold>).ok) {
      const failReason = (holdResult as { reason?: string } | null)?.reason;
      setCo((prev) => (prev ? { ...prev, step: 0 } : null));
      toast(failReason === 'unavailable' ? 'Those dates were just taken — please choose again' : 'These dates can’t be booked');
      return;
    }

    const okHold = (holdResult as { ok: true; hold: { id: string } }).hold;
    setCo((prev) =>
      prev ? { ...prev, method, mm, holdId: okHold.id, payState: 1, fail: null } : null
    );
    go('pay');
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-3 text-sm font-semibold mb-6">
        {STEPS.map((label, idx) => (
          <React.Fragment key={label}>
            <span
              className={`inline-flex items-center gap-1.5 pb-1 border-b-2 ${
                idx < co.step
                  ? 'text-[#15803D] border-transparent'
                  : idx === co.step
                    ? 'text-[#0F172A] border-[#D90429]'
                    : 'text-[#94A3B8] border-transparent'
              }`}
            >
              {idx < co.step ? <Check className="w-4 h-4" /> : <span>{idx + 1}</span>}
              <span>{label}</span>
            </span>
            {idx < STEPS.length - 1 && <span className="text-[#94A3B8]">—</span>}
          </React.Fragment>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-8 items-start">
        <section className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-xs">
          {co.step === 0 && (
            <div className="space-y-6">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2">Pass type</div>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.entries(PASSES) as [PassType, { label: string; min: number; pct: number }][]).map(
                    ([k, v]) => {
                      const active = co.pass === k;
                      const pctLabel =
                        k === 'week' ? p.weeklyPct ?? v.pct : k === 'month' ? p.monthlyPct ?? v.pct : 0;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() =>
                            setCo((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    pass: k,
                                    checkOut: v.min > 1 ? addDays(prev.checkIn, v.min) : prev.checkOut,
                                  }
                                : null
                            )
                          }
                          className={`p-3 rounded-[16px] border-2 text-center cursor-pointer transition-colors ${
                            active ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                          }`}
                        >
                          <div className="font-semibold text-sm">{v.label}</div>
                          <div className="text-xs text-[#475569]">
                            {pctLabel ? `−${pctLabel}%` : 'per night'}
                            {v.min > 1 ? ` · ${v.min}+ nights` : ''}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Check-in</span>
                  <input
                    type="date"
                    value={co.checkIn}
                    min={today}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCo((prev) =>
                        prev
                          ? {
                              ...prev,
                              checkIn: val,
                              checkOut: prev.checkOut <= val ? addDays(val, 1) : prev.checkOut,
                            }
                          : null
                      );
                    }}
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Check-out</span>
                  <input
                    type="date"
                    value={co.checkOut}
                    min={addDays(co.checkIn, 1)}
                    onChange={(e) =>
                      setCo((prev) => (prev ? { ...prev, checkOut: e.target.value } : null))
                    }
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">Room and rate</div>
                {p.rooms.flatMap((r) =>
                  p.ratePlans.map((pl) => {
                    const active = co.roomTypeId === r.id && co.ratePlanId === pl.id;
                    return (
                      <button
                        key={`${r.id}-${pl.id}`}
                        type="button"
                        onClick={() =>
                          setCo((prev) => (prev ? { ...prev, roomTypeId: r.id, ratePlanId: pl.id } : null))
                        }
                        className={`w-full p-4 rounded-[16px] border-2 flex items-center justify-between text-left cursor-pointer ${
                          active ? 'border-[#D90429] bg-[#FDE8EB]' : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{r.name}</div>
                          <div className="text-xs text-[#475569]">
                            {pl.name} · {pl.meals} · sleeps {r.maxGuests}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            pl.type === 'nonref' ? 'text-[#D90429]' : 'text-[#15803D]'
                          }`}
                        >
                          {pl.type === 'nonref' ? `−${pl.discount}% non-refundable` : 'Free cancellation'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {!qt.ok && (
                <div className="p-4 rounded-[16px] bg-[#FDE8EB] text-[#D90429] text-sm font-semibold">
                  {qt.reason === 'unavailable'
                    ? `Sorry — ${fmtDate(qt.unavailableDate)} was just taken. Choose other dates.`
                    : qt.reason === 'too_long'
                      ? `Stays are limited to ${p.maxNights} nights here.`
                      : 'These dates can’t be booked.'}
                </div>
              )}

              <button
                type="button"
                disabled={!qt.ok}
                onClick={() => {
                  setCo((prev) => (prev ? { ...prev, step: 1 } : null));
                  window.scrollTo(0, 0);
                }}
                className="w-full min-h-[46px] rounded-full bg-[#D90429] hover:bg-[#B00321] disabled:opacity-45 text-white font-semibold cursor-pointer"
              >
                Next: your details
              </button>
            </div>
          )}

          {co.step === 1 && (
            <form onSubmit={submitDetails} className="space-y-5">
              {(() => {
                const activeUser = S.users.find((u) => u.id === S.me.userId) || S.users[0];
                const [firstDef, ...restDef] = (activeUser?.name || '').split(' ');
                const lastDef = restDef.join(' ');
                return (
                  <>
                    {S.me.signedIn ? (
                      <div className="p-4 rounded-[16px] bg-[#FDE8EB] flex items-center gap-2.5 text-sm">
                        <BadgeCheck className="w-5 h-5 text-[#D90429] shrink-0" />
                        <span>
                          <b>Signed in as {activeUser?.name || S.users[0].name}</b> — member price applied (−{S.config.memberPct}%).
                        </span>
                      </div>
                    ) : (
                      <div className="p-4 rounded-[16px] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-sm">
                        <span>
                          Book as a guest right away, or sign in for <b>member prices (−{S.config.memberPct}%)</b>.
                        </span>
                        <a
                          href="#signin"
                          className="min-h-[36px] px-4 rounded-full bg-[#FDE8EB] text-[#D90429] font-semibold inline-flex items-center"
                        >
                          Sign in
                        </a>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">First name *</span>
                        <input
                          name="first"
                          required
                          defaultValue={co.guest.first ?? (S.me.signedIn ? firstDef || 'Amina' : '')}
                          className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Last name *</span>
                        <input
                          name="last"
                          required
                          defaultValue={co.guest.last ?? (S.me.signedIn ? lastDef || 'Guest' : '')}
                          className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Email *</span>
                        <input
                          name="email"
                          type="email"
                          required
                          defaultValue={co.guest.email ?? (S.me.signedIn ? activeUser?.email || 'amina@example.co.tz' : '')}
                          className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0]"
                        />
                        <span className="text-xs text-[#475569]">Confirmation goes here</span>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                          Phone (mobile money) *
                        </span>
                        <input
                          name="phone"
                          type="tel"
                          required
                          pattern="\+?255\s?[67]\d{2}\s?\d{3}\s?\d{3}"
                          placeholder="+255 7XX XXX XXX"
                          defaultValue={co.guest.phone ?? (S.me.signedIn ? activeUser?.phone || '+255 712 345 678' : '+255 ')}
                          className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0]"
                        />
                        <span className="text-xs text-[#475569]">Format +255 7XX XXX XXX</span>
                      </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Country</span>
                  <select
                    name="country"
                    defaultValue={co.guest.country || 'Tanzania'}
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  >
                    {['Tanzania', 'Kenya', 'Uganda', 'Rwanda', 'United Kingdom', 'United States', 'Other'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                    Who is the booking for?
                  </span>
                  <div className="flex items-center gap-4 min-h-[46px] text-sm">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="radio" name="for" value="me" defaultChecked={co.guest.for !== 'other'} />
                      I&apos;m the main guest
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="radio" name="for" value="other" defaultChecked={co.guest.for === 'other'} />
                      Someone else
                    </label>
                  </div>
                </div>
              </div>
            </>
          );
        })()}

              <h3 className="font-display text-lg font-semibold pt-2">Add requests (optional)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Arrival time</span>
                  <select
                    name="arrival"
                    defaultValue={co.guest.arrival || 'I don’t know'}
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  >
                    <option value="I don’t know">I don’t know</option>
                    {Array.from({ length: 11 }, (_, i) => {
                      const slot = `${String(12 + i).padStart(2, '0')}:00 – ${String(13 + i).padStart(2, '0')}:00`;
                      return (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Bed preference</span>
                  <select
                    name="bed"
                    defaultValue={co.guest.bed || 'No preference'}
                    className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
                  >
                    {['No preference', 'Large bed', 'Twin beds'].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Special requests to the host
                </span>
                <textarea
                  name="req"
                  maxLength={500}
                  defaultValue={co.guest.req || ''}
                  placeholder="e.g. late arrival, baby cot, quiet room"
                  className="min-h-[92px] p-3 rounded-[12px] border border-[#E2E8F0]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3.5 rounded-[16px] border border-[#E2E8F0] flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" name="taxi" defaultChecked={co.extras.taxi} className="w-4 h-4" />
                  <Car className="w-5 h-5 text-[#475569] shrink-0" />
                  <div className="text-sm">
                    <div className="font-semibold">Airport taxi</div>
                    <div className="text-xs text-[#475569]">Julius Nyerere Int&apos;l → stay · pay driver</div>
                  </div>
                </label>
                <label className="p-3.5 rounded-[16px] border border-[#E2E8F0] flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" name="car" defaultChecked={co.extras.car} className="w-4 h-4" />
                  <Car className="w-5 h-5 text-[#475569] shrink-0" />
                  <div className="text-sm">
                    <div className="font-semibold">Car rental</div>
                    <div className="text-xs text-[#475569]">We’ll send local options</div>
                  </div>
                </label>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setCo((prev) => (prev ? { ...prev, step: 0 } : null))}
                  className="min-h-[46px] px-5 rounded-full border border-[#E2E8F0] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-full bg-[#D90429] hover:bg-[#B00321] text-white font-semibold cursor-pointer"
                >
                  Next: final details
                </button>
              </div>
            </form>
          )}

          {co.step === 2 && (
            <form onSubmit={submitPay} className="space-y-5">
              <h3 className="font-display text-xl font-semibold">How do you want to pay?</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {METHODS.map(([k, label, sub]) => (
                  <label key={k} className="cursor-pointer">
                    <input
                      type="radio"
                      name="m"
                      value={k}
                      defaultChecked={(co.method || 'mpesa') === k}
                      className="sr-only peer"
                    />
                    <div className="p-3.5 rounded-[16px] border-2 border-[#E2E8F0] peer-checked:border-[#D90429] peer-checked:bg-[#FDE8EB] transition-colors h-full">
                      <div className="font-semibold text-sm">{label}</div>
                      <div className="text-xs text-[#475569]">{sub}</div>
                    </div>
                  </label>
                ))}
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Mobile money number</span>
                <input
                  name="mm"
                  type="tel"
                  defaultValue={co.guest.phone || '+255 '}
                  className="min-h-[46px] px-3 rounded-[12px] border border-[#E2E8F0]"
                />
                <span className="text-xs text-[#475569]">
                  We send a payment prompt to this number. You enter your PIN on your phone — never on this site.
                </span>
              </label>

              <div className="p-4 rounded-[16px] bg-[#F1F5F9] space-y-1">
                <div className="flex items-center justify-between">
                  <b>Pay now</b>
                  <b className="font-display text-xl tabular-nums">{fmtTZS(qt.subtotalTZS)}</b>
                </div>
                <p className="text-xs text-[#475569]">
                  Converted 1:1 to nTZS and held in escrow until check-in. The host is paid at check-in; ShortStay keeps
                  a {S.config.commissionPct}% commission from the host, not from you.
                </p>
              </div>

              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input type="checkbox" required className="w-4 h-4 mt-0.5" />
                <span>I agree to the booking conditions, house rules and the cancellation policy shown.</span>
              </label>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setCo((prev) => (prev ? { ...prev, step: 1 } : null))}
                  className="min-h-[46px] px-5 rounded-full border border-[#E2E8F0] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-full bg-[#D90429] hover:bg-[#B00321] text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Complete booking
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-4 lg:sticky lg:top-24 order-first lg:order-last shadow-xs">
          <div className="flex gap-3 items-start">
            <div className="w-24 aspect-[4/3] rounded-[12px] overflow-hidden shrink-0 bg-[#F1F5F9]">
              <SceneArtwork vibe={p.vibe} palette={p.palette} variant={0} />
            </div>
            <div>
              <div className="font-display font-semibold text-base text-[#0F172A]">{p.name}</div>
              <div className="text-xs text-[#475569] tabular-nums">
                {qt.room.name} · {qt.room.unitNo}
              </div>
              <div className="text-xs text-[#475569]">
                {p.area}, {p.city}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-[14px] border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Check-in</div>
              <div className="font-semibold text-sm">{fmtDate(qt.lines[0]?.date || co.checkIn)}</div>
              <div className="text-xs text-[#475569]">from {p.checkIn[0]}</div>
            </div>
            <div className="p-3 rounded-[14px] border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Check-out</div>
              <div className="font-semibold text-sm">{fmtDate(co.checkOut)}</div>
              <div className="text-xs text-[#475569]">by {p.checkOut[1]}</div>
            </div>
          </div>

          <div className="text-sm text-[#0F172A]">
            {qt.nights} night{qt.nights > 1 ? 's' : ''} · {qt.adults} adult{qt.adults > 1 ? 's' : ''}
            {qt.children.length ? ` · ${qt.children.length} child` : ''} · {qt.plan.name}
          </div>

          <div className="border-t border-[#E2E8F0] pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between tabular-nums">
              <span>
                {qt.currency === 'TZS' ? fmtTZS(qt.baseNight) : fmtUSD2(qt.baseNight)} × {qt.nights} nights
              </span>
              <span>
                {qt.currency === 'TZS'
                  ? fmtTZS(qt.baseNight * qt.nights)
                  : fmtUSD2(qt.baseNight * qt.nights)}
              </span>
            </div>
            {qt.steps.map((s) => (
              <div key={s.label} className="flex justify-between items-center">
                <span>{s.label}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#FDE8EB] text-[#D90429] text-xs font-bold">
                  −{s.pct}%
                </span>
              </div>
            ))}
            <div className="flex justify-between text-[#475569]">
              <span>VAT and levies</span>
              <span>Included</span>
            </div>
            <div className="flex justify-between text-[#475569] tabular-nums">
              <span>City tax, paid at property</span>
              <span>{fmtUSD2(qt.cityTaxUSD)}</span>
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-3 flex items-end justify-between">
            <b className="font-display text-lg">Total</b>
            <div className="text-right">
              <div className="font-display text-2xl font-bold tabular-nums">{fmtTZS(qt.subtotalTZS)}</div>
              <div className="text-xs text-[#475569] tabular-nums">≈ {fmtUSD2(qt.subtotalUSD)}</div>
            </div>
          </div>

          <div className="text-xs text-[#475569]">
            Paid in nTZS at 1 nTZS = 1 TZS. You can pay with mobile money or card.
          </div>

          <div
            className={`text-xs flex items-start gap-1.5 ${
              qt.plan.type === 'nonref' ? 'text-[#475569]' : 'text-[#15803D] font-medium'
            }`}
          >
            {qt.plan.type === 'nonref' ? <Lock className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>
              {qt.plan.type === 'nonref'
                ? 'Non-refundable: full price on any cancellation (free within 24 h of booking).'
                : `Free cancellation until ${fmtDate(qt.freeUntil)}, 14:00. After that 50%; no-show pays in full.`}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function PayPage() {
  const { S, co, setCo, today, go, updateState, toast, firebaseUser } = useApp();
  const [secsLeft, setSecsLeft] = useState(14 * 60);

  const hold = co && S.holds.find((x) => x.id === co.holdId);

  useEffect(() => {
    if (!co || !hold) return;
    const tick = () => {
      const rem = Math.max(0, Math.round((hold.expiresAt - Date.now()) / 1000));
      setSecsLeft(rem);
      if (rem === 0) {
        updateState((draft) => {
          releaseExpiredHolds(draft);
        });
        setCo((prev) => (prev ? { ...prev, fail: 'timeout' } : null));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [co?.holdId, hold?.expiresAt]);

  if (!co || (!hold && !co.fail)) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center space-y-4">
          <Clock className="w-10 h-10 mx-auto text-[#475569]" />
          <h2 className="font-display text-2xl font-bold">Your hold has ended</h2>
          <p className="text-sm text-[#475569]">
            The dates were released after {S.config.holdMinutes} minutes so other guests could book them.
          </p>
          <div className="flex justify-center gap-3">
            <a href="#checkout" className="min-h-[44px] px-5 rounded-full bg-[#D90429] text-white font-semibold inline-flex items-center">
              Try again
            </a>
            <a href="#search" className="min-h-[44px] px-5 rounded-full border border-[#E2E8F0] font-semibold inline-flex items-center">
              Back to search
            </a>
          </div>
        </div>
      </div>
    );
  }

  const qt = quote(S, { ...co, member: S.me.signedIn, now: today });
  const m = METHODS.find((x) => x[0] === co.method) || METHODS[0];
  const st = co.payState || 1;
  const steps = ['Payment requested', 'Waiting for your approval', 'Converting to nTZS, into escrow', 'Issuing your StayToken pass'];

  const failInfo = co.fail
    ? {
        declined: ['Payment declined', 'The prompt was declined or the PIN was wrong. Nothing was charged.'],
        timeout: ['Payment timed out', 'We didn’t get an answer from your phone in time. Nothing was charged.'],
        taken: ['Those dates were just taken', 'Another guest completed a booking first. Nothing was charged — pick new dates.'],
      }[co.fail]
    : null;

  const approvePayment = () => {
    setCo((prev) => (prev ? { ...prev, payState: 2 } : null));
    setTimeout(() => {
      setCo((prev) => (prev ? { ...prev, payState: 3 } : null));
      setTimeout(() => {
        let confirmedRef: string | null = null;
        let createdBooking: Booking | null = null;
        let failReason: 'timeout' | 'taken' | null = null;
        updateState((draft) => {
          if (!co.holdId) {
            failReason = 'timeout';
            return;
          }
          const res = confirmHold(
            draft,
            co.holdId,
            {
              name: co.guest.name || 'Guest',
              email: co.guest.email,
              phone: co.guest.phone,
              country: co.guest.country,
            },
            { method: m[1] }
          );
          if (!res.ok) {
            failReason = res.reason === 'hold_expired' ? 'timeout' : 'taken';
            return;
          }
          res.booking.guestId = firebaseUser?.uid || (draft.me.signedIn ? draft.me.userId : null);
          confirmedRef = res.booking.ref;
          createdBooking = res.booking;
          draft.threads.push({
            id: `t${Date.now()}`,
            ref: res.booking.ref,
            propertyId: res.booking.propertyId,
            guest: res.booking.guest.name,
            unread: 1,
            messages: [
              {
                from: 'platform',
                text: `New booking ${res.booking.ref} confirmed and paid in nTZS.`,
                at: today,
              },
              ...(co.guest.req ? [{ from: 'guest' as const, text: co.guest.req, at: today }] : []),
            ],
          });
        });
        if (failReason) {
          setCo((prev) => (prev ? { ...prev, fail: failReason } : null));
        } else if (confirmedRef) {
          if (createdBooking) {
            const prop = S.properties.find((x) => x.id === (createdBooking as Booking).propertyId);
            const effectiveGuestUid = firebaseUser ? firebaseUser.uid : 'guest';
            void createFirestoreBooking(
              createdBooking,
              effectiveGuestUid,
              prop?.hostId || 'h-vsg',
              prop?.name || 'ShortStay Property'
            ).catch((err) => {
              console.error('Booking Firestore sync failed:', err);
            });
          }
          setCo((prev) => (prev ? { ...prev, payState: 4 } : null));
          go(`booked-${confirmedRef}`);
        }
      }, 900);
    }, 900);
  };

  const retryPayment = () => {
    let newHoldId: string | null = null;
    updateState((draft) => {
      const res = createHold(draft, { ...co, member: draft.me.signedIn, now: today });
      if (res.ok) newHoldId = res.hold.id;
    });
    if (!newHoldId) {
      setCo((prev) => (prev ? { ...prev, fail: 'taken' } : null));
      return;
    }
    setCo((prev) => (prev ? { ...prev, holdId: newHoldId!, fail: null, payState: 1 } : null));
    toast('New prompt sent');
  };

  const mmDisplay = `${String(Math.floor(secsLeft / 60)).padStart(2, '0')}:${String(secsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="max-w-[500px] mx-auto px-4 py-10">
      <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 text-center space-y-5 shadow-xs">
        {failInfo ? (
          <>
            <div className="w-16 h-16 rounded-full bg-[#FDE8EB] text-[#D90429] grid place-items-center mx-auto">
              <X className="w-7 h-7" />
            </div>
            <h2 className="font-display text-2xl font-bold">{failInfo[0]}</h2>
            <p className="text-sm text-[#475569]">{failInfo[1]}</p>
            {co.fail === 'taken' ? (
              <a
                href={`#stay-${co.propertyId}`}
                className="w-full min-h-[46px] rounded-full bg-[#D90429] text-white font-semibold inline-flex items-center justify-center"
              >
                Choose new dates
              </a>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={retryPayment}
                  className="w-full min-h-[46px] rounded-full bg-[#D90429] text-white font-semibold cursor-pointer"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCo((prev) => (prev ? { ...prev, fail: null, step: 2 } : null));
                    go('checkout');
                  }}
                  className="w-full min-h-[44px] rounded-full border border-[#E2E8F0] font-semibold text-sm cursor-pointer"
                >
                  Change payment method
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-[#020618] text-white grid place-items-center mx-auto">
              <Phone className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold">Check your phone</h2>
              <p className="text-sm text-[#475569]">
                We sent a {m[1]} prompt to <b>{co.mm || co.guest.phone}</b>. Enter your PIN to pay{' '}
                <b className="tabular-nums">{fmtTZS(qt.subtotalTZS)}</b>.
              </p>
            </div>

            <div className="p-4 rounded-[16px] border border-[#E2E8F0] text-left space-y-3">
              {steps.map((label, idx) => (
                <div key={label} className="flex items-center gap-3 text-sm">
                  <span
                    className={`w-6 h-6 rounded-full border-2 grid place-items-center shrink-0 ${
                      idx < st
                        ? 'bg-[#15803D] border-[#15803D] text-white'
                        : idx === st
                          ? 'border-[#D90429] border-t-transparent animate-spin'
                          : 'border-[#E2E8F0]'
                    }`}
                  >
                    {idx < st && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className={idx > st ? 'text-[#94A3B8]' : 'text-[#0F172A] font-medium'}>{label}</span>
                </div>
              ))}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">Your dates are held for</div>
              <div className="font-display text-4xl font-bold tabular-nums text-[#0F172A] mt-1" aria-live="polite">
                {mmDisplay}
              </div>
              <div className="text-xs text-[#475569]">Keep this screen open; it updates on its own.</div>
            </div>

            {st <= 1 ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={approvePayment}
                  className="w-full min-h-[46px] rounded-full bg-[#0F172A] hover:bg-[#020618] text-white font-semibold cursor-pointer"
                >
                  I&apos;ve approved it
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (co.holdId) {
                      updateState((draft) => {
                        releaseHold(draft, co.holdId!);
                      });
                    }
                    setCo((prev) => (prev ? { ...prev, fail: null, step: 2 } : null));
                    go('checkout');
                  }}
                  className="w-full min-h-[44px] rounded-full border border-[#E2E8F0] font-semibold text-sm cursor-pointer"
                >
                  Resend prompt or change method
                </button>
              </div>
            ) : (
              <p className="text-sm text-[#475569]">Almost done…</p>
            )}

            <details className="text-xs text-[#475569] text-left pt-2 border-t border-[#F1F5F9]">
              <summary className="cursor-pointer font-semibold">Simulate a payment failure</summary>
              <div className="flex flex-wrap gap-2 mt-2">
                {(['declined', 'timeout', 'taken'] as const).map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      if (co.holdId) {
                        updateState((draft) => {
                          releaseHold(draft, co.holdId!);
                        });
                      }
                      setCo((prev) => (prev ? { ...prev, fail: reason } : null));
                    }}
                    className="px-3 py-1.5 rounded-full border border-[#E2E8F0] hover:bg-[#F1F5F9] font-semibold cursor-pointer"
                  >
                    {reason === 'declined' ? 'Prompt declined' : reason === 'timeout' ? 'Timed out' : 'Dates taken'}
                  </button>
                ))}
              </div>
            </details>
          </>
        )}
      </div>
    </div>
  );
}

export function BookedPage({ bookingRef }: { bookingRef: string }) {
  const { S } = useApp();
  const booking = S.bookings.find((x) => x.ref === bookingRef);

  if (!booking) {
    return (
      <div className="max-w-[560px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center space-y-3">
          <h2 className="font-display text-2xl font-bold">Booking not found</h2>
          <a href="#trips" className="inline-block px-6 py-2.5 rounded-full bg-[#D90429] text-white font-semibold">
            My trips
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[560px] mx-auto px-4 py-8">
      <StayPassCard booking={booking} fresh />
    </div>
  );
}
