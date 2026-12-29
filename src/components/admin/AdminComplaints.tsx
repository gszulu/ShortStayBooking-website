import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Lock,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  addComplaintInternalNote,
  appendAuditLog,
  fetchComplaintInternalNotes,
  fetchComplaintMessages,
  sendComplaintMessage,
  updateComplaintAdmin,
} from '../../lib/firestoreSync';
import type {
  Complaint,
  ComplaintInternalNote,
  ComplaintMessage,
  ComplaintPriority,
  ComplaintStatus,
} from '../../types/shortstay';

const STATUS_BADGE: Record<ComplaintStatus, string> = {
  open: 'bg-[#FEF3C7] text-[#92400E]',
  in_progress: 'bg-[#EFF6FF] text-[#003B95]',
  resolved: 'bg-[#DCFCE7] text-[#15803D]',
  closed: 'bg-[#F1F5F9] text-[#475569]',
};

const PRIORITY_BADGE: Record<ComplaintPriority, string> = {
  low: 'bg-[#F1F5F9] text-[#475569]',
  medium: 'bg-[#EFF6FF] text-[#003B95]',
  high: 'bg-[#FEF3C7] text-[#92400E]',
  urgent: 'bg-[#FCECEF] text-[#C41E3A]',
};

function fmtTs(ms: number): string {
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminComplaints() {
  const { S, adminComplaints, firebaseUser, toast } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ComplaintPriority>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [messages, setMessages] = useState<ComplaintMessage[]>([]);
  const [notes, setNotes] = useState<ComplaintInternalNote[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminComplaints.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
      if (!q) return true;
      return `${c.id} ${c.bookingRef} ${c.propertyName} ${c.reporterName} ${c.subject} ${c.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [adminComplaints, statusFilter, priorityFilter, search]);

  const selected: Complaint | undefined =
    filtered.find((c) => c.id === selectedId) || filtered[0];

  const linkedBooking = selected
    ? S.bookings.find((b) => b.ref === selected.bookingRef)
    : undefined;

  useEffect(() => {
    let active = true;
    if (!selected) {
      setMessages([]);
      setNotes([]);
      return;
    }
    setThreadLoading(true);
    Promise.all([
      fetchComplaintMessages(selected.id),
      fetchComplaintInternalNotes(selected.id),
    ])
      .then(([msgs, internal]) => {
        if (!active) return;
        setMessages(msgs);
        setNotes(internal);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (active) setThreadLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected?.id]);

  const handleStatusChange = async (next: ComplaintStatus) => {
    if (!selected || !firebaseUser) return;
    setBusy(true);
    try {
      await updateComplaintAdmin(selected.id, { status: next });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: `Complaint status → ${next}`,
        targetType: 'complaint',
        targetId: selected.id,
        reason: `Booking ${selected.bookingRef}: updated complaint status to ${next.replace('_', ' ')}`,
      });
      toast(`Complaint marked ${next.replace('_', ' ')}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusy(false);
    }
  };

  const handlePriorityChange = async (next: ComplaintPriority) => {
    if (!selected || !firebaseUser) return;
    setBusy(true);
    try {
      await updateComplaintAdmin(selected.id, { priority: next });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: `Complaint priority → ${next}`,
        targetType: 'complaint',
        targetId: selected.id,
        reason: `Booking ${selected.bookingRef}: updated priority to ${next}`,
      });
      toast(`Priority set to ${next}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update priority');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !firebaseUser || !replyBody.trim()) return;
    setBusy(true);
    try {
      await sendComplaintMessage({
        complaintId: selected.id,
        senderUid: firebaseUser.uid,
        senderRole: 'admin',
        senderName: 'Super Admin',
        body: replyBody.trim(),
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'Replied to complaint',
        targetType: 'complaint',
        targetId: selected.id,
        reason: replyBody.trim().slice(0, 140),
      });
      setReplyBody('');
      const updated = await fetchComplaintMessages(selected.id);
      setMessages(updated);
      toast('Reply posted to complaint thread');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setBusy(false);
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !firebaseUser || !noteBody.trim()) return;
    setBusy(true);
    try {
      await addComplaintInternalNote({
        complaintId: selected.id,
        authorUid: firebaseUser.uid,
        authorEmail: firebaseUser.email || '',
        body: noteBody.trim(),
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'Added internal complaint note',
        targetType: 'complaint',
        targetId: selected.id,
        reason: 'Private Super Admin note recorded',
      });
      setNoteBody('');
      const updated = await fetchComplaintInternalNotes(selected.id);
      setNotes(updated);
      toast('Internal note saved (admin-only)');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save internal note');
    } finally {
      setBusy(false);
    }
  };

  const openCount = adminComplaints.filter(
    (c) => c.status === 'open' || c.status === 'in_progress'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Complaints desk
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Track guest and host disputes linked to bookings. Open complaints block host payouts automatically.
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-[8px] bg-[#FEF3C7] text-[#92400E] text-xs font-bold tabular-nums">
          {openCount} open / in progress
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking ref, property, reporter, or subject…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ComplaintStatus)}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | ComplaintPriority)}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-[#94A3B8] mx-auto" />
          <div className="font-semibold text-sm text-[#0F172A]">No complaints found</div>
          <p className="text-xs text-[#475569]">
            Complaints submitted by guests or hosts from a booking will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
          {/* Complaint Queue */}
          <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
            {filtered.map((c) => {
              const active = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-4 rounded-[12px] border bg-white transition-colors cursor-pointer space-y-2 ${
                    active ? 'border-[#003B95] ring-1 ring-[#003B95]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold tabular-nums text-[#003B95]">{c.bookingRef}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${PRIORITY_BADGE[c.priority]}`}>
                      {c.priority}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#0F172A] line-clamp-1">{c.subject}</div>
                  <div className="text-xs text-[#475569] truncate">
                    {c.reporterRole.toUpperCase()}: {c.reporterName} · {c.propertyName}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${STATUS_BADGE[c.status]}`}>
                      {c.status.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{c.createdAtDate}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Complaint Detail */}
          {selected && (
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#003B95] tabular-nums">{selected.id}</span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="font-semibold text-[#0F172A]">Booking {selected.bookingRef}</span>
                    <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${STATUS_BADGE[selected.status]}`}>
                      {selected.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">{selected.subject}</h2>
                  <p className="text-xs text-[#475569]">
                    Reported by <b>{selected.reporterName}</b> ({selected.reporterRole}) on {fmtTs(selected.createdAtMs)} · {selected.propertyName}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Complaint status"
                    disabled={busy}
                    value={selected.status}
                    onChange={(e) => void handleStatusChange(e.target.value as ComplaintStatus)}
                    className="min-h-[36px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-xs font-semibold"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  <select
                    aria-label="Complaint priority"
                    disabled={busy}
                    value={selected.priority}
                    onChange={(e) => void handlePriorityChange(e.target.value as ComplaintPriority)}
                    className="min-h-[36px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-xs font-semibold"
                  >
                    <option value="low">Priority: Low</option>
                    <option value="medium">Priority: Medium</option>
                    <option value="high">Priority: High</option>
                    <option value="urgent">Priority: Urgent</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#0F172A] leading-relaxed">
                {selected.description}
              </div>

              {linkedBooking && (
                <div className="p-3.5 rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-xs flex flex-wrap gap-x-6 gap-y-1 text-[#003B95]">
                  <span><b>Linked booking:</b> {linkedBooking.ref}</span>
                  <span><b>Guest:</b> {linkedBooking.guest.name}</span>
                  <span><b>Dates:</b> {linkedBooking.checkIn} → {linkedBooking.checkOut}</span>
                  <span><b>Booking status:</b> {linkedBooking.status}</span>
                </div>
              )}

              {/* Public Reply Thread */}
              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#006CE4]" />
                  Reply thread (visible to guest &amp; host)
                </h3>
                {threadLoading ? (
                  <div className="text-xs text-[#64748B]">Loading thread…</div>
                ) : messages.length === 0 ? (
                  <div className="text-xs text-[#64748B] p-3 rounded-[8px] border border-dashed border-[#CBD5E1]">
                    No replies yet. Send a message to the parties below.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-[10px] text-sm ${
                          m.senderRole === 'admin'
                            ? 'bg-[#00224F] text-white ml-6'
                            : 'bg-[#F1F5F9] text-[#0F172A] mr-6'
                        }`}
                      >
                        <div className="text-[11px] font-bold opacity-80 mb-0.5">
                          {m.senderName} ({m.senderRole}) · {fmtTs(m.createdAtMs)}
                        </div>
                        <div>{m.body}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={(e) => void handleSendReply(e)} className="flex gap-2">
                  <input
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write a reply visible to guest and host…"
                    maxLength={2000}
                    className="flex-1 min-h-[40px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy || !replyBody.trim()}
                    className="min-h-[40px] px-4 rounded-[8px] bg-[#006CE4] hover:bg-[#0057B8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Reply
                  </button>
                </form>
              </div>

              {/* Admin-Only Internal Notes */}
              <div className="p-4 rounded-[12px] bg-[#FFFBEB] border border-[#FDE68A] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#92400E] flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    Internal notes (Super Admin only)
                  </h3>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]">
                    Hidden from guest &amp; host
                  </span>
                </div>
                {notes.length === 0 ? (
                  <div className="text-xs text-[#92400E]/80">No internal notes recorded yet.</div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {notes.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-[8px] bg-white border border-[#FDE68A] text-xs space-y-0.5">
                        <div className="font-bold text-[#92400E]">
                          {n.authorEmail} · {fmtTs(n.createdAtMs)}
                        </div>
                        <div className="text-[#0F172A]">{n.body}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={(e) => void handleAddInternalNote(e)} className="flex gap-2">
                  <input
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Add private investigation note…"
                    maxLength={2000}
                    className="flex-1 min-h-[38px] px-3 rounded-[8px] border border-[#FCD34D] bg-white text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy || !noteBody.trim()}
                    className="min-h-[38px] px-4 rounded-[8px] bg-[#92400E] hover:bg-[#78350F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Save note
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
