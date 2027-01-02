import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Gift,
  Globe,
  Heart,
  LogOut,
  MessageSquare,
  RotateCcw,
  Share2,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canReview, search } from '../lib/engine';
import {
  createComplaintFirestore,
  createFirestoreReview,
  createRefundRequestFirestore,
} from '../lib/firestoreSync';
import { ListingCard, ModalSheet, PropertyPhoto, fmtDate, fmtTZS } from '../components/ui';
import { CURRENCIES } from '../lib/currencies';
import { StayPassCard } from './CheckoutPages';

function AccountTabs({ active }: { active: 'trips' | 'wishlist' | 'messages' | 'profile' }) {
  const items = [
    ['trips', 'My trips', BookOpen],
    ['wishlist', 'Saved', Heart],
    ['messages', 'Messages', MessageSquare],
    ['profile', 'Profile & rewards', User],
  ] as const;

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
      {items.map(([id, label, Icon]) => (
        <a
          key={id}
          href={`/${id}`}
          className={`min-h-[40px] px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            active === id ? 'bg-[#003B95] text-white' : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
          }`}
        >
          <Icon className="w-4 h-4" />
          {label}
        </a>
      ))}
    </div>
  );
}

function SignedOutPrompt() {
  const { setAuthIntent, go } = useApp();
  return (
    <div className="max-w-[520px] mx-auto px-4 py-12">
      <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-10 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold">Sign in to see your account</h2>
        <p className="text-sm text-[#475569]">One account for guests and hosts. Sign in with email or Google.</p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setAuthIntent(null);
              go('signin');
            }}
            className="min-h-[44px] px-6 rounded-[8px] bg-[#006CE4] text-white font-semibold cursor-pointer"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthIntent(null);
              go('register');
            }}
            className="min-h-[44px] px-6 rounded-[8px] border border-[#006CE4] text-[#006CE4] font-semibold cursor-pointer"
          >
            Register
          </button>
        </div>
      </div>
    </div>
  );
}

export function TripsPage() {
  const { S, today } = useApp();
  if (!S.me.signedIn) return <SignedOutPrompt />;

  const mine = S.bookings.filter((b) => b.guestId === S.me.userId);
  // Every booking lands in exactly one group. A checked-in guest stays under Upcoming until the stay is completed.
  const isPast = (b: (typeof mine)[number]) =>
    b.status === 'completed' || b.status === 'no_show' || (b.status !== 'checked_in' && b.checkOut <= today);
  const groups = [
    ['Upcoming', mine.filter((b) => b.status !== 'cancelled' && !isPast(b))],
    ['Past', mine.filter((b) => b.status !== 'cancelled' && isPast(b))],
    ['Cancelled', mine.filter((b) => b.status === 'cancelled')],
  ] as const;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <AccountTabs active="trips" />
      <h1 className="font-display text-3xl sm:text-4xl font-bold mb-6">My trips</h1>

      <div className="space-y-8">
        {groups.map(([title, list]) => (
          <section key={title} className="space-y-3">
            <h3 className="font-display text-xl font-semibold">
              {title} <span className="text-sm text-[#475569] font-normal">({list.length})</span>
            </h3>
            {list.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {list.map((b) => {
                  const p = S.properties.find((x) => x.id === b.propertyId);
                  if (!p) return null;
                  const reviewReady = canReview(S, b.ref, today);
                  return (
                    <a
                      key={b.ref}
                      href={`/trip/${encodeURIComponent(b.ref)}`}
                      className="bg-white border border-[#E2E8F0] rounded-[20px] p-3 flex items-center gap-4 hover:shadow-sm transition-shadow"
                    >
                      <div className="w-28 aspect-[4/3] rounded-[12px] overflow-hidden shrink-0 bg-[#F1F5F9]">
                        <PropertyPhoto src={p.imageUrls?.[0]} alt={p.name} vibe={p.vibe} palette={p.palette} variant={0} />
                      </div>
                      <div className="space-y-1">
                        <div className="font-display font-semibold text-lg text-[#0F172A]">{p.name}</div>
                        <div className="text-sm text-[#0F172A]">
                          {fmtDate(b.checkIn)} – {fmtDate(b.checkOut)}
                        </div>
                        <div className="text-xs text-[#475569] tabular-nums">
                          {b.ref} · {fmtTZS(b.totalTZS)}
                        </div>
                        <div className="text-xs font-semibold">
                          {reviewReady ? (
                            <span className="text-[#D90429]">Rate your stay</span>
                          ) : b.status === 'cancelled' ? (
                            <span className="text-[#475569]">Cancelled</span>
                          ) : b.status === 'no_show' ? (
                            <span className="text-[#475569]">No-show</span>
                          ) : b.status === 'checked_in' ? (
                            <span className="text-[#15803D]">Checked in</span>
                          ) : b.status === 'completed' ? (
                            <span className="text-[#0F172A]">Completed</span>
                          ) : b.status === 'pending' && isPast(b) ? (
                            <span className="text-[#475569]">Not confirmed</span>
                          ) : b.status === 'pending' || b.payment.escrow === 'unpaid' ? (
                            <span className="text-[#92400E]">Pending payment confirmation</span>
                          ) : (
                            <span className="text-[#15803D]">Confirmed</span>
                          )}
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-6 text-sm text-[#475569]">
                No {title.toLowerCase()} trips.
                {title === 'Upcoming' && (
                  <>
                    {' '}
                    <a href="/search" className="text-[#D90429] font-semibold">
                      Find a stay
                    </a>
                  </>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

export function TripDetailPage({ bookingRef }: { bookingRef: string }) {
  const { S, today, updateState, toast, firebaseUser, myComplaints, myRefunds } = useApp();
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpBusy, setCmpBusy] = useState(false);
  const [cmpErr, setCmpErr] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refAmount, setRefAmount] = useState('');
  const [refReason, setRefReason] = useState('');
  const [refBusy, setRefBusy] = useState(false);
  const [refErr, setRefErr] = useState<string | null>(null);
  const booking = S.bookings.find((x) => x.ref === bookingRef);

  if (!booking) {
    return (
      <div className="max-w-[1000px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center">
          <h2 className="font-display text-2xl font-bold">Booking not found</h2>
        </div>
      </div>
    );
  }

  const p = S.properties.find((x) => x.id === booking.propertyId);
  const reviewEligible = canReview(S, bookingRef, today);
  const doneReview = S.reviews.find((r) => r.ref === bookingRef);
  const cats = ['Cleanliness', 'Comfort', 'Staff', 'Location', 'Facilities', 'Value for money'];
  const currentUser = S.users.find((u) => u.id === S.me.userId) || S.users[0];
  const bookingComplaints = myComplaints.filter((c) => c.bookingRef === bookingRef);
  const bookingRefunds = myRefunds.filter((r) => r.bookingRef === bookingRef);
  const earlierRefundedTZS = Math.max(0, Math.round(booking.refundedTZS || 0));
  const isPaidBooking = booking.payment.escrow !== 'unpaid';
  const maxRefundableTZS = isPaidBooking ? Math.max(0, booking.totalTZS - earlierRefundedTZS) : 0;

  const submitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setCmpErr('Please sign in first to submit a complaint.');
      return;
    }
    if (!cmpSubject.trim() || !cmpDesc.trim()) {
      setCmpErr('Enter both a subject and details.');
      return;
    }
    setCmpBusy(true);
    setCmpErr(null);
    try {
      await createComplaintFirestore({
        bookingRef: booking.ref,
        propertyId: booking.propertyId,
        propertyName: p?.name || booking.propertyId,
        guestUid: firebaseUser.uid,
        hostUid: p?.hostId || '',
        reporterUid: firebaseUser.uid,
        reporterRole: 'guest',
        reporterName: firebaseUser.displayName || currentUser.name,
        subject: cmpSubject.trim(),
        description: cmpDesc.trim(),
      });
      setComplaintOpen(false);
      setCmpSubject('');
      setCmpDesc('');
      toast('Complaint submitted to ShortStay Support');
    } catch (err) {
      setCmpErr(err instanceof Error ? err.message : 'Could not submit complaint.');
    } finally {
      setCmpBusy(false);
    }
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setRefErr('Please sign in first to request a refund.');
      return;
    }
    if (!isPaidBooking) {
      setRefErr('Refund requests are only available for confirmed paid bookings.');
      return;
    }
    const amt = Math.round(Number(refAmount) || 0);
    if (amt <= 0 || amt > maxRefundableTZS) {
      setRefErr(`Enter an amount between 1 and ${fmtTZS(maxRefundableTZS)}.`);
      return;
    }
    if (!refReason.trim()) {
      setRefErr('Please provide a reason for your refund request.');
      return;
    }
    setRefBusy(true);
    setRefErr(null);
    try {
      await createRefundRequestFirestore({
        bookingRef: booking.ref,
        propertyId: booking.propertyId,
        propertyName: p?.name || booking.propertyId,
        guestUid: firebaseUser.uid,
        guestName: firebaseUser.displayName || currentUser.name,
        hostUid: p?.hostId || '',
        paidTZS: booking.totalTZS,
        earlierRefundedTZS,
        requestedTZS: amt,
        reason: refReason.trim(),
      });
      setRefundOpen(false);
      setRefAmount('');
      setRefReason('');
      toast('Refund request sent for Super Admin review');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not request refund.';
      setRefErr(
        msg.toLowerCase().includes('permission')
          ? 'This booking is not yet synced as a live Firestore record under your account, so a refund request cannot be filed online.'
          : msg
      );
    } finally {
      setRefBusy(false);
    }
  };

  const submitReview = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const catScores = Object.fromEntries(cats.map((c) => [c, Number(f.get(c) || 9)]));
    const score = Math.round((Object.values(catScores).reduce((a, b) => a + b, 0) / cats.length) * 10) / 10;
    const currentUser = S.users.find((u) => u.id === S.me.userId) || S.users[0];
    const newReview = {
      ref: bookingRef,
      propertyId: booking.propertyId,
      guest: currentUser.name.split(' ')[0],
      score,
      cats: catScores,
      liked: String(f.get('liked') || ''),
      disliked: String(f.get('disliked') || ''),
      date: today,
      reply: '',
    };
    updateState((draft) => {
      draft.reviews.push(newReview);
    });
    if (firebaseUser && p) {
      void createFirestoreReview(newReview, firebaseUser.uid, p.hostId).catch((err) => {
        console.error('Review sync failed:', err);
      });
    }
    toast('Asante! Your review is live');
  };

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8">
      <AccountTabs active="trips" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <StayPassCard booking={booking} />

        <div>
          {reviewEligible && p ? (
            <form onSubmit={submitReview} className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-4">
              <h3 className="font-display text-xl font-semibold">How was {p.name}?</h3>
              <p className="text-xs text-[#475569]">Only guests who stayed can review. Scores 1–10.</p>
              {cats.map((c) => (
                <label key={c} className="flex items-center justify-between gap-3 text-sm">
                  <span>{c}</span>
                  <input type="range" min={1} max={10} defaultValue={9} name={c} className="w-44 accent-[#D90429]" />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">What did you like?</span>
                <textarea
                  name="liked"
                  required
                  maxLength={1000}
                  className="min-h-[84px] p-3 rounded-[12px] border border-[#E2E8F0]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">What could be better?</span>
                <textarea
                  name="disliked"
                  maxLength={1000}
                  className="min-h-[84px] p-3 rounded-[12px] border border-[#E2E8F0]"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-full bg-[#D90429] text-white font-semibold cursor-pointer"
              >
                Submit review
              </button>
            </form>
          ) : doneReview ? (
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-2">
              <h3 className="font-display text-xl font-semibold">Your review</h3>
              <span className="inline-flex items-center justify-center min-w-[40px] h-8 px-2 rounded-t-[10px] rounded-br-[10px] rounded-bl-[2px] bg-[#020618] text-white font-display font-bold tabular-nums">
                {doneReview.score.toFixed(1)}
              </span>
              <p className="text-sm text-[#0F172A]">{doneReview.liked}</p>
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
              <h3 className="font-display text-xl font-semibold">Manage booking</h3>
              <p className="text-sm text-[#475569]">
                Change dates by cancelling under the policy shown and rebooking, or message the host to ask. You&apos;ll
                be invited to review after check-out.
              </p>
              {p && (
                <a
                  href={`/stays/${encodeURIComponent(p.id)}`}
                  className="inline-flex items-center min-h-[40px] px-5 rounded-full bg-[#FDE8EB] text-[#D90429] font-semibold text-sm"
                >
                  View property
                </a>
              )}
            </div>
          )}

          <div className="mt-4 bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
            <h3 className="font-display text-lg font-semibold">Support &amp; refunds</h3>
            <p className="text-xs text-[#475569]">
              Report an issue with this stay or request a manual refund review. Refund requests are capped at your
              remaining refundable balance ({fmtTZS(maxRefundableTZS)}).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCmpErr(null);
                  setComplaintOpen(true);
                }}
                className="min-h-[38px] px-4 rounded-full border border-[#E2E8F0] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F8FAFC]"
              >
                <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                Submit complaint
              </button>
              <button
                type="button"
                disabled={maxRefundableTZS <= 0}
                onClick={() => {
                  setRefErr(null);
                  setRefAmount(String(maxRefundableTZS));
                  setRefundOpen(true);
                }}
                className="min-h-[38px] px-4 rounded-full border border-[#E2E8F0] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4 text-[#006CE4]" />
                Request refund
              </button>
            </div>

            {bookingComplaints.length > 0 && (
              <div className="pt-2 border-t border-[#F1F5F9] space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Your complaints</div>
                {bookingComplaints.map((c) => (
                  <div key={c.id} className="text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{c.subject}</span>
                    <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-white border border-[#E2E8F0]">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {bookingRefunds.length > 0 && (
              <div className="pt-2 border-t border-[#F1F5F9] space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">Your refund requests</div>
                {bookingRefunds.map((r) => (
                  <div key={r.id} className="text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold tabular-nums">
                        {fmtTZS(r.approvedTZS || r.requestedTZS)}
                      </span>
                      <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-white border border-[#E2E8F0]">
                        {r.status.replace('_', ' ')}
                      </span>
                    </div>
                    {r.adminReason && <div className="text-[#475569]">Admin note: {r.adminReason}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ModalSheet open={complaintOpen} onClose={() => setComplaintOpen(false)} title="Submit a complaint">
        <form onSubmit={submitComplaint} className="space-y-3">
          {cmpErr && <div className="p-2.5 rounded-[10px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">{cmpErr}</div>}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">Subject</span>
            <input
              required
              maxLength={120}
              value={cmpSubject}
              onChange={(e) => setCmpSubject(e.target.value)}
              placeholder="e.g. Check-in access issue"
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
              placeholder="Describe what happened for booking reference and review."
              className="min-h-[100px] p-3 rounded-[10px] border border-[#E2E8F0] text-sm"
            />
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setComplaintOpen(false)} className="flex-1 min-h-[40px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={cmpBusy} className="flex-1 min-h-[40px] rounded-full bg-[#0B1F3A] text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {cmpBusy ? 'Submitting…' : 'Submit'}
            </button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={refundOpen} onClose={() => setRefundOpen(false)} title="Request a refund">
        <form onSubmit={submitRefund} className="space-y-3">
          <div className="p-2.5 rounded-[10px] bg-[#FEF3C7] text-[#92400E] text-xs">
            Manual settlement only — no live payment provider is connected. Approved refunds are processed manually outside this app.
          </div>
          {refErr && <div className="p-2.5 rounded-[10px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">{refErr}</div>}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">
              Amount (TZS) · max {fmtTZS(maxRefundableTZS)}
            </span>
            <input
              type="number"
              required
              min={1}
              max={maxRefundableTZS}
              value={refAmount}
              onChange={(e) => setRefAmount(e.target.value)}
              className="min-h-[42px] px-3 rounded-[10px] border border-[#E2E8F0] text-sm tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">Reason</span>
            <textarea
              required
              maxLength={1000}
              value={refReason}
              onChange={(e) => setRefReason(e.target.value)}
              placeholder="Explain why you are requesting this refund."
              className="min-h-[90px] p-3 rounded-[10px] border border-[#E2E8F0] text-sm"
            />
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setRefundOpen(false)} className="flex-1 min-h-[40px] rounded-full border border-[#E2E8F0] text-sm font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={refBusy} className="flex-1 min-h-[40px] rounded-full bg-[#006CE4] text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {refBusy ? 'Sending…' : 'Send request'}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}

export function WishlistPage() {
  const { S, q, today, toast } = useApp();
  const savedProps = S.wishlist.map((id) => S.properties.find((p) => p.id === id)).filter(Boolean);

  const shareList = async () => {
    const url = `${window.location.origin}/#wishlist`;
    try {
      await navigator.clipboard.writeText(url);
      toast('Saved list link copied');
    } catch {
      toast(url);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <AccountTabs active="wishlist" />
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold">Saved stays</h1>
        {savedProps.length > 0 && (
          <button
            type="button"
            onClick={shareList}
            className="min-h-[40px] px-4 rounded-full border border-[#E2E8F0] bg-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Share list
          </button>
        )}
      </div>

      {savedProps.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedProps.map((p) =>
            p ? (
              <ListingCard
                key={p.id}
                p={p}
                S={S}
                best={search(S, { ...q, dest: p.name, member: S.me.signedIn, today })[0]?.best}
              />
            ) : null
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center text-sm text-[#475569]">
          Tap the heart on any stay to save it here.
        </div>
      )}
    </div>
  );
}

export function GuestMessagesPage() {
  const { S, today, updateState, toast } = useApp();
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftMsg, setDraftMsg] = useState('');

  if (!S.me.signedIn) return <SignedOutPrompt />;

  const myRefs = S.bookings.filter((b) => b.guestId === S.me.userId).map((b) => b.ref);
  const threads = S.threads.filter((t) => myRefs.includes(t.ref));
  const cur = threads.find((t) => t.id === selectedId) || threads[0];

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cur || !draftMsg.trim()) return;
    if (/(\+?\d[\d\s]{8,}|@\w+\.\w+)/.test(draftMsg)) {
      toast('Keep phone numbers and emails out of chat — share arrival info after check-in');
      return;
    }
    const text = draftMsg.trim();
    updateState((draft) => {
      const target = draft.threads.find((t) => t.id === cur.id);
      if (target) {
        target.messages.push({ from: 'guest', text, at: today });
        target.unread += 1;
      }
    });
    setDraftMsg('');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <AccountTabs active="messages" />
      <h1 className="font-display text-3xl sm:text-4xl font-bold mb-4">Messages</h1>

      <div className="p-3.5 rounded-[16px] bg-[#FDE8EB] flex items-center gap-2.5 text-sm mb-4">
        <ShieldCheck className="w-5 h-5 text-[#D90429] shrink-0" />
        <span>
          Keep payments and personal data on ShortStay. Never share card details or PINs; report suspicious links.
        </span>
      </div>

      {cur ? (
        <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] gap-4">
          <div className="space-y-2">
            {threads.map((t) => {
              const prop = S.properties.find((x) => x.id === t.propertyId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-4 rounded-[18px] border bg-white cursor-pointer ${
                    t.id === cur.id ? 'border-[#D90429]' : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="font-semibold text-sm">{prop?.name}</div>
                  <div className="text-xs text-[#475569] tabular-nums">{t.ref}</div>
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 space-y-3">
            {cur.messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[80%] p-3 rounded-[16px] text-sm ${
                  m.from === 'guest' ? 'ml-auto bg-[#020618] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
                }`}
              >
                {m.from === 'request' && <b>{m.kind}: </b>}
                {m.from === 'platform' && <b>ShortStay: </b>}
                {m.text}
                <div className="text-[11px] opacity-70 mt-1">{m.at}</div>
              </div>
            ))}

            <form onSubmit={sendMessage} className="flex gap-2 pt-2">
              <input
                value={draftMsg}
                onChange={(e) => setDraftMsg(e.target.value)}
                placeholder="Write a message…"
                required
                className="flex-1 min-h-[44px] px-3.5 rounded-[12px] border border-[#E2E8F0]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-full bg-[#D90429] text-white font-semibold cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 text-center text-sm text-[#475569]">
          No conversations yet. Each booking gets its own thread with the host.
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { S, today, updateState, go, toast, signOutUser, syncProfilePatch, isSuperAdminSignedIn } = useApp();
  if (!S.me.signedIn) return <SignedOutPrompt />;

  const u = S.users.find((x) => x.id === S.me.userId) || S.users[0];
  const completedStays = S.bookings.filter(
    (b) => b.guestId === u.id && b.status === 'confirmed' && b.checkOut <= today
  ).length;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <AccountTabs active="profile" />
      <h1 className="font-display text-3xl sm:text-4xl font-bold mb-6">Profile</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
          <h3 className="font-display text-xl font-semibold flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#D90429]" />
            ShortStay Rewards
          </h3>
          <p className="text-sm text-[#475569]">
            Member prices (−{S.config.memberPct}%) at participating stays while signed in. Level 2 after 5 completed
            stays.
          </p>
          <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
            <div className="h-full bg-[#D90429] rounded-full" style={{ width: `${Math.min(100, completedStays * 20)}%` }} />
          </div>
          <div className="text-xs text-[#475569] tabular-nums">{completedStays} of 5 stays</div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
          <h3 className="font-display text-xl font-semibold flex items-center gap-2">
            <User className="w-5 h-5" />
            Details
          </h3>
          <p className="text-sm leading-relaxed">
            {u.name}
            <br />
            {u.email}
            <br />
            {u.phone}
          </p>
          <button
            type="button"
            onClick={() => {
              void signOutUser().then(() => {
                toast('Signed out');
                go('home');
              });
            }}
            className="min-h-[38px] px-4 rounded-full border border-[#E2E8F0] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-2">
          <h3 className="font-display text-xl font-semibold flex items-center gap-2">
            <Wallet className="w-5 h-5" />
            Payment methods
          </h3>
          <p className="text-sm">
            M-Pesa {u.phone?.slice(0, 8)} ••• {u.phone?.slice(-3)}
          </p>
          <p className="text-xs text-[#475569]">
            Payments are coordinated manually after booking request review. ShortStay never stores card numbers or PINs.
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
          <h3 className="font-display text-xl font-semibold flex items-center gap-2">
            <Globe className="w-5 h-5" />
            Preferences
          </h3>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Currency</span>
            <select
              value={S.me.currency}
              onChange={(e) => {
                const nextCur = e.target.value;
                updateState((d) => {
                  d.me.currency = nextCur;
                });
                syncProfilePatch({ currency: nextCur });
              }}
              className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">Language</span>
            <select
              value={S.me.lang}
              onChange={(e) => {
                const nextLang = e.target.value as 'en' | 'sw';
                updateState((d) => {
                  d.me.lang = nextLang;
                });
                syncProfilePatch({ lang: nextLang });
              }}
              className="min-h-[44px] px-3 rounded-[12px] border border-[#E2E8F0] bg-white"
            >
              <option value="sw">Kiswahili</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-3">
          <h3 className="font-display text-xl font-semibold">Hosting</h3>
          <p className="text-sm text-[#475569]">Turn on a host profile to list a property. Same sign-in.</p>
          {S.me.hostActivated ? (
            <div className="flex flex-wrap gap-2">
              <a
                href="/host"
                className="inline-flex items-center min-h-[40px] px-5 rounded-[8px] bg-[#006CE4] text-white font-semibold text-sm"
              >
                Host dashboard
              </a>
              <a
                href="/host/onboarding"
                className="inline-flex items-center min-h-[40px] px-5 rounded-[8px] border border-[#E2E8F0] text-[#0F172A] font-semibold text-sm"
              >
                Register property
              </a>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => go('host-activation')}
              className="inline-flex items-center min-h-[40px] px-5 rounded-[8px] bg-[#006CE4] text-white font-semibold text-sm cursor-pointer"
            >
              Activate your Hosting Account
            </button>
          )}
        </div>

        {isSuperAdminSignedIn && (
          <div className="bg-[#0B1F3A] text-white rounded-[24px] p-6 space-y-3">
            <h3 className="font-display text-xl font-semibold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#369BED]" />
              Super Admin
            </h3>
            <p className="text-sm text-white/75">
              Open the platform review queue, complaints desk, refunds, payouts, users, and audit log.
            </p>
            <button
              type="button"
              onClick={() => go('admin')}
              className="inline-flex items-center min-h-[40px] px-5 rounded-[8px] bg-[#369BED] text-[#0B1F3A] font-semibold text-sm cursor-pointer"
            >
              Open Super Admin dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
