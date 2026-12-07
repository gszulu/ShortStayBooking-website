import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Search, Send, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { audit, normName } from '../../lib/engine';
import {
  markMessageReadByAdmin,
  postReviewReplyFirestore,
  sendMessageFirestore,
  type FirestoreMessage,
} from '../../lib/firestoreSync';
import { fmtDate } from '../ui';

interface ConversationThread {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  guestUid: string;
  guestName: string;
  hostUid: string;
  checkIn?: string;
  checkOut?: string;
  unreadCount: number;
  lastText: string;
  lastDate: string;
  messages: FirestoreMessage[];
}

export function AdminInboxReviews({ initialTab = 'inbox' }: { initialTab?: 'inbox' | 'reviews' }) {
  const { S, today, adminMessages, updateState, toast, firebaseUser } = useApp();
  const [subTab, setSubTab] = useState<'inbox' | 'reviews'>(initialTab);
  const [threadSearch, setThreadSearch] = useState('');
  const [selectedRef, setSelectedRef] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  // Reviews tab state
  const [reviewPropFilter, setReviewPropFilter] = useState('all');
  const [unansweredOnly, setUnansweredOnly] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, string>>({});
  const [savingReviewRef, setSavingReviewRef] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  // Combine Firestore messages with booking threads so every reservation inquiry is visible
  const threads = useMemo<ConversationThread[]>(() => {
    const map = new Map<string, ConversationThread>();

    for (const b of S.bookings) {
      const prop = S.properties.find((p) => p.id === b.propertyId);
      const localThread = S.threads.find((t) => t.ref === b.ref);
      const syntheticMsgs: FirestoreMessage[] = [];

      if (b.requests) {
        syntheticMsgs.push({
          id: `req-${b.ref}`,
          bookingRef: b.ref,
          propertyId: b.propertyId,
          propertyName: prop?.name || b.propertyId,
          guestUid: b.guestId || 'guest',
          guestName: b.guest.name,
          hostUid: prop?.hostId || 'h-vsg',
          senderRole: 'guest',
          senderName: b.guest.name,
          body: `Booking request: ${b.requests}`,
          readByAdmin: true,
          createdAtMs: b.bookedAt,
          createdAtDate: today,
        });
      }
      if (localThread) {
        localThread.messages.forEach((lm, idx) => {
          syntheticMsgs.push({
            id: `local-${b.ref}-${idx}`,
            bookingRef: b.ref,
            propertyId: b.propertyId,
            propertyName: prop?.name || b.propertyId,
            guestUid: b.guestId || 'guest',
            guestName: b.guest.name,
            hostUid: prop?.hostId || 'h-vsg',
            senderRole: lm.from === 'request' ? 'guest' : lm.from,
            senderName: lm.from === 'guest' ? b.guest.name : 'ShortStay',
            body: lm.text,
            readByAdmin: lm.from !== 'guest' || localThread.unread === 0,
            createdAtMs: b.bookedAt + idx,
            createdAtDate: lm.at || today,
          });
        });
      }

      map.set(b.ref, {
        bookingRef: b.ref,
        propertyId: b.propertyId,
        propertyName: prop?.name || b.propertyId,
        guestUid: b.guestId || 'guest',
        guestName: b.guest.name,
        hostUid: prop?.hostId || 'h-vsg',
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        unreadCount: 0,
        lastText: syntheticMsgs[syntheticMsgs.length - 1]?.body || 'Reservation conversation',
        lastDate: syntheticMsgs[syntheticMsgs.length - 1]?.createdAtDate || today,
        messages: syntheticMsgs,
      });
    }

    for (const fm of adminMessages) {
      const existing = map.get(fm.bookingRef);
      if (existing) {
        existing.messages.push(fm);
        if (!fm.readByAdmin && fm.senderRole === 'guest') {
          existing.unreadCount += 1;
        }
        existing.lastText = fm.body;
        existing.lastDate = fm.createdAtDate;
      } else {
        map.set(fm.bookingRef, {
          bookingRef: fm.bookingRef,
          propertyId: fm.propertyId,
          propertyName: fm.propertyName,
          guestUid: fm.guestUid,
          guestName: fm.guestName,
          hostUid: fm.hostUid,
          unreadCount: !fm.readByAdmin && fm.senderRole === 'guest' ? 1 : 0,
          lastText: fm.body,
          lastDate: fm.createdAtDate,
          messages: [fm],
        });
      }
    }

    return Array.from(map.values())
      .filter((t) => {
        if (!threadSearch.trim()) return true;
        return normName(`${t.guestName} ${t.bookingRef} ${t.propertyName}`).includes(normName(threadSearch));
      })
      .sort((a, b) => b.unreadCount - a.unreadCount);
  }, [S.bookings, S.properties, S.threads, adminMessages, threadSearch, today]);

  const activeThread = threads.find((t) => t.bookingRef === selectedRef) || threads[0] || null;

  const handleSelectThread = (thread: ConversationThread) => {
    setSelectedRef(thread.bookingRef);
    const unreadFirestoreIds = thread.messages
      .filter((m) => !m.readByAdmin && !m.id.startsWith('local-') && !m.id.startsWith('req-'))
      .map((m) => m.id);
    for (const mid of unreadFirestoreIds) {
      void markMessageReadByAdmin(mid).catch(() => {});
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    setSending(true);
    const body = replyText.trim();
    try {
      await sendMessageFirestore({
        bookingRef: activeThread.bookingRef,
        propertyId: activeThread.propertyId,
        propertyName: activeThread.propertyName,
        guestUid: activeThread.guestUid,
        guestName: activeThread.guestName,
        hostUid: activeThread.hostUid,
        senderRole: 'admin',
        senderName: firebaseUser?.displayName || 'ShortStay Extranet',
        body,
        readByAdmin: true,
      });
      updateState((d) => {
        const lt = d.threads.find((t) => t.ref === activeThread.bookingRef);
        if (lt) {
          lt.messages.push({ from: 'host', text: body, at: today });
          lt.unread = 0;
        }
        audit(d, `admin:${firebaseUser?.email || 'staff'}`, 'Sent guest reply', activeThread.bookingRef);
      });
      setReplyText('');
      toast('Reply sent to guest');
    } finally {
      setSending(false);
    }
  };

  const filteredReviews = S.reviews
    .filter((r) => (reviewPropFilter === 'all' ? true : r.propertyId === reviewPropFilter))
    .filter((r) => (unansweredOnly ? !r.reply : true));

  const handlePostReviewReply = async (reviewRef: string) => {
    const draft = (reviewDrafts[reviewRef] || '').trim();
    if (!draft) {
      toast('Write a reply before posting.');
      return;
    }
    setSavingReviewRef(reviewRef);
    try {
      await postReviewReplyFirestore(reviewRef, draft);
      updateState((d) => {
        const rev = d.reviews.find((x) => x.ref === reviewRef);
        if (rev) rev.reply = draft;
        audit(d, `admin:${firebaseUser?.email || 'staff'}`, 'Published review reply', reviewRef);
      });
      toast('Public reply posted');
    } finally {
      setSavingReviewRef(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Guest inbox &amp; reviews
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Respond to guest booking inquiries and post public replies to stay reviews.
          </p>
        </div>

        <div className="inline-flex rounded-[8px] border border-[#CBD5E1] bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('inbox')}
            className={`min-h-[34px] px-4 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'inbox' ? 'bg-[#003B95] text-white' : 'text-[#475569]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Guest Inbox
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reviews')}
            className={`min-h-[34px] px-4 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'reviews' ? 'bg-[#003B95] text-white' : 'text-[#475569]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            Reviews ({S.reviews.length})
          </button>
        </div>
      </div>

      {subTab === 'inbox' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] min-h-[520px]">
          {/* Left Pane: Thread List */}
          <aside className="border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col">
            <div className="p-3 border-b border-[#E2E8F0]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search guest or booking…"
                  className="w-full min-h-[36px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-xs"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9] max-h-[480px]">
              {threads.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#475569]">No reservation threads found.</div>
              ) : (
                threads.map((t) => {
                  const isActive = activeThread?.bookingRef === t.bookingRef;
                  return (
                    <button
                      key={t.bookingRef}
                      type="button"
                      onClick={() => handleSelectThread(t)}
                      className={`w-full text-left p-3.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
                        isActive ? 'bg-[#EFF6FF]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#0F172A] truncate">{t.guestName}</span>
                        {t.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#003B95] text-white text-[10px] font-bold tabular-nums">
                            {t.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-[#003B95] tabular-nums mt-0.5">
                        {t.bookingRef} · {t.propertyName}
                      </div>
                      <p className="text-xs text-[#475569] truncate mt-1">{t.lastText}</p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Pane: Conversation View */}
          <div className="flex flex-col">
            {activeThread ? (
              <>
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[#0F172A]">
                      {activeThread.guestName}{' '}
                      <span className="text-xs font-normal text-[#475569] tabular-nums">
                        · {activeThread.bookingRef}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      {activeThread.propertyName}
                      {activeThread.checkIn && activeThread.checkOut
                        ? ` · ${fmtDate(activeThread.checkIn)} – ${fmtDate(activeThread.checkOut)}`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
                  {activeThread.messages.length === 0 ? (
                    <div className="text-center py-10 text-xs text-[#475569]">
                      No messages yet for {activeThread.bookingRef}. Send a welcome or arrival message below.
                    </div>
                  ) : (
                    activeThread.messages.map((m) => {
                      const isStaff = m.senderRole === 'admin' || m.senderRole === 'host';
                      return (
                        <div
                          key={m.id}
                          className={`max-w-[82%] p-3 rounded-[10px] text-sm ${
                            isStaff
                              ? 'ml-auto bg-[#003B95] text-white'
                              : m.senderRole === 'platform'
                                ? 'bg-[#EFF6FF] text-[#003B95] border border-[#BFDBFE]'
                                : 'bg-[#F1F5F9] text-[#0F172A]'
                          }`}
                        >
                          <div className="text-[11px] font-semibold opacity-80 mb-0.5">
                            {m.senderName} ({m.senderRole})
                          </div>
                          <div>{m.body}</div>
                          <div className="text-[10px] opacity-70 mt-1 tabular-nums">{m.createdAtDate}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendReply} className="p-4 border-t border-[#E2E8F0] flex gap-2 bg-white">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${activeThread.guestName}…`}
                    maxLength={1000}
                    required
                    className="flex-1 min-h-[42px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#006CE4]"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    className="min-h-[42px] px-5 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 grid place-items-center p-10 text-sm text-[#475569]">
                Select a reservation conversation on the left to read and reply.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Filter reviews by property"
              value={reviewPropFilter}
              onChange={(e) => setReviewPropFilter(e.target.value)}
              className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
            >
              <option value="all">All properties</option>
              {S.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={unansweredOnly}
                onChange={(e) => setUnansweredOnly(e.target.checked)}
                className="w-4 h-4 accent-[#003B95]"
              />
              <span>Unanswered reviews only</span>
            </label>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center text-sm text-[#475569]">
              No reviews match this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReviews.map((r) => {
                const prop = S.properties.find((p) => p.id === r.propertyId);
                const draftVal = reviewDrafts[r.ref] ?? r.reply ?? '';
                const isSaving = savingReviewRef === r.ref;
                return (
                  <article
                    key={r.ref}
                    className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#0F172A]">{r.guest}</span>
                          <span className="text-xs text-[#475569] tabular-nums">· {r.ref}</span>
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5">
                          {prop?.name || r.propertyId} · {fmtDate(r.date)}
                        </div>
                      </div>
                      <span className="inline-flex items-center justify-center min-w-[40px] h-8 px-2 rounded-t-[8px] rounded-br-[8px] rounded-bl-[2px] bg-[#003B95] text-white font-display font-bold text-sm tabular-nums">
                        {r.score.toFixed(1)}
                      </span>
                    </div>

                    <div className="space-y-1 text-sm text-[#0F172A]">
                      <p>
                        <b className="text-[#15803D]">+</b> {r.liked}
                      </p>
                      {r.disliked && (
                        <p className="text-[#475569]">
                          <b className="text-[#B91C1C]">−</b> {r.disliked}
                        </p>
                      )}
                    </div>

                    {r.reply && (
                      <div className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#0F172A]">
                        <div className="font-semibold text-[#003B95] mb-0.5">Published host reply</div>
                        {r.reply}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="text"
                        value={draftVal}
                        onChange={(e) =>
                          setReviewDrafts((prev) => ({ ...prev, [r.ref]: e.target.value }))
                        }
                        placeholder="Write a public response to this guest review…"
                        maxLength={1000}
                        className="flex-1 min-w-[240px] min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] text-xs"
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handlePostReviewReply(r.ref)}
                        className="min-h-[38px] px-4 rounded-[8px] bg-[#003B95] hover:bg-[#00296B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {isSaving ? 'Posting…' : r.reply ? 'Update reply' : 'Post public reply'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
