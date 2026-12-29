import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Search, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  appendAuditLog,
  decideRefundRequestAdmin,
  markRefundPaidManuallyAdmin,
} from '../../lib/firestoreSync';
import type { RefundRequest, RefundStatus } from '../../types/shortstay';
import { ModalSheet, fmtTZS } from '../ui';

const STATUS_BADGE: Record<RefundStatus, string> = {
  requested: 'bg-[#FEF3C7] text-[#92400E]',
  approved_full: 'bg-[#EFF6FF] text-[#003B95]',
  approved_partial: 'bg-[#EFF6FF] text-[#003B95]',
  rejected: 'bg-[#FCECEF] text-[#C41E3A]',
  refunded: 'bg-[#DCFCE7] text-[#15803D]',
};

type DecisionMode = 'approved_full' | 'approved_partial' | 'rejected' | 'refunded';

export function AdminRefunds() {
  const { adminRefunds, firebaseUser, today, toast } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | RefundStatus>('all');
  const [search, setSearch] = useState('');
  const [activeRefund, setActiveRefund] = useState<RefundRequest | null>(null);
  const [mode, setMode] = useState<DecisionMode>('approved_full');
  const [amountStr, setAmountStr] = useState('');
  const [reason, setReason] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminRefunds.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.id} ${r.bookingRef} ${r.guestName} ${r.propertyName} ${r.reason}`
        .toLowerCase()
        .includes(q);
    });
  }, [adminRefunds, statusFilter, search]);

  const maxAllowedFor = (r: RefundRequest) =>
    Math.max(0, Math.round(r.paidTZS) - Math.round(r.earlierRefundedTZS));

  const openModal = (r: RefundRequest, nextMode: DecisionMode) => {
    const cap = maxAllowedFor(r);
    setActiveRefund(r);
    setMode(nextMode);
    setAmountStr(
      nextMode === 'approved_full'
        ? String(Math.min(cap, r.requestedTZS || cap))
        : nextMode === 'approved_partial'
          ? String(Math.min(cap, Math.round((r.requestedTZS || cap) / 2)))
          : '0'
    );
    setReason('');
    setPaymentRef('');
    setPaymentDate(today);
    setFormErr(null);
  };

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRefund || !firebaseUser) return;
    const cap = maxAllowedFor(activeRefund);

    if (mode === 'refunded') {
      if (!paymentRef.trim() || !paymentDate.trim()) {
        setFormErr('Payment reference and date are required to mark as Refunded.');
        return;
      }
      setBusy(true);
      setFormErr(null);
      try {
        await markRefundPaidManuallyAdmin({
          id: activeRefund.id,
          paymentRef: paymentRef.trim(),
          paymentDate: paymentDate.trim(),
          adminReason: reason.trim() || `Manual refund paid outside app (Ref: ${paymentRef.trim()})`,
          decidedBy: firebaseUser.email || '',
        });
        await appendAuditLog({
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action: 'Marked refund as Refunded (manual)',
          targetType: 'refund',
          targetId: activeRefund.id,
          reason: `Booking ${activeRefund.bookingRef} · ${fmtTZS(activeRefund.approvedTZS)} · Ref: ${paymentRef.trim()} · Date: ${paymentDate.trim()}`,
        });
        setActiveRefund(null);
        toast('Refund recorded as Refunded');
      } catch (err) {
        setFormErr(err instanceof Error ? err.message : 'Failed to mark refund paid.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if ((mode === 'rejected' || mode === 'approved_partial') && !reason.trim()) {
      setFormErr('A reason is required for this decision.');
      return;
    }

    const amt = mode === 'rejected' ? 0 : Math.round(Number(amountStr) || 0);
    if (mode !== 'rejected') {
      if (amt <= 0) {
        setFormErr('Approved amount must be greater than 0.');
        return;
      }
      if (amt > cap) {
        setFormErr(`Cannot exceed remaining paid balance (${fmtTZS(cap)}).`);
        return;
      }
    }

    setBusy(true);
    setFormErr(null);
    try {
      await decideRefundRequestAdmin({
        id: activeRefund.id,
        status: mode,
        approvedTZS: amt,
        adminReason: reason.trim() || `Approved ${fmtTZS(amt)}`,
        decidedBy: firebaseUser.email || '',
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: `Refund ${mode.replace('_', ' ')}`,
        targetType: 'refund',
        targetId: activeRefund.id,
        reason: `Booking ${activeRefund.bookingRef} · ${fmtTZS(amt)} · ${reason.trim() || 'Reviewed by Super Admin'}`,
      });
      setActiveRefund(null);
      toast(`Refund ${mode.replace('_', ' ')}`);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Failed to update refund.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Refunds</h1>
        <p className="text-sm text-[#475569]">
          Review guest refund requests. Approved amounts are strictly capped at paid minus earlier refunds.
        </p>
      </div>

      <div className="p-4 rounded-[12px] bg-[#FEF3C7] border border-[#FCD34D] flex items-start gap-3 text-sm text-[#92400E]">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Manual Settlement Only — No Live Payment Provider Connected</div>
          <p className="text-xs mt-0.5">
            No money transfer is simulated or executed by this application. Record a refund as{' '}
            <b>Refunded</b> only after transferring funds outside the app, and enter the payment reference and date.
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking ref, guest, or property…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm"
          />
        </div>
        <select
          aria-label="Filter refunds by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | RefundStatus)}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All statuses</option>
          <option value="requested">Requested</option>
          <option value="approved_full">Approved (full)</option>
          <option value="approved_partial">Approved (partial)</option>
          <option value="refunded">Refunded</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
            <tr>
              <th className="py-3 px-4">Request / Booking</th>
              <th className="py-3 px-4">Guest &amp; Property</th>
              <th className="py-3 px-4 text-right">Paid / Earlier</th>
              <th className="py-3 px-4 text-right">Requested</th>
              <th className="py-3 px-4 text-right">Approved</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#64748B]">
                  No refund requests match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const cap = maxAllowedFor(r);
                return (
                  <tr key={r.id} className="hover:bg-[#F8FAFC] align-top">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#003B95] tabular-nums">{r.bookingRef}</div>
                      <div className="text-[11px] text-[#64748B] tabular-nums">{r.id}</div>
                      <div className="text-xs text-[#475569] mt-1 max-w-[200px]">{r.reason}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{r.guestName}</div>
                      <div className="text-xs text-[#475569]">{r.propertyName}</div>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs">
                      <div className="font-semibold text-[#0F172A]">{fmtTZS(r.paidTZS)}</div>
                      <div className="text-[#64748B]">−{fmtTZS(r.earlierRefundedTZS)} earlier</div>
                      <div className="text-[#003B95] font-semibold">Cap: {fmtTZS(cap)}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {fmtTZS(r.requestedTZS)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-[#0F172A]">
                      {r.approvedTZS ? fmtTZS(r.approvedTZS) : '—'}
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${STATUS_BADGE[r.status]}`}>
                        {r.status.replace('_', ' ')}
                      </span>
                      {r.adminReason && (
                        <div className="text-[11px] text-[#475569] max-w-[180px]">{r.adminReason}</div>
                      )}
                      {r.paymentRef && (
                        <div className="text-[11px] text-[#15803D] font-semibold tabular-nums">
                          Ref: {r.paymentRef} ({r.paymentDate})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {r.status === 'requested' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openModal(r, 'approved_full')}
                              className="min-h-[30px] px-2.5 rounded-[6px] bg-[#003B95] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Full
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal(r, 'approved_partial')}
                              className="min-h-[30px] px-2.5 rounded-[6px] border border-[#003B95] text-[#003B95] text-xs font-semibold cursor-pointer"
                            >
                              Partial
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal(r, 'rejected')}
                              className="min-h-[30px] px-2.5 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {(r.status === 'approved_full' || r.status === 'approved_partial') && (
                          <button
                            type="button"
                            onClick={() => openModal(r, 'refunded')}
                            className="min-h-[30px] px-3 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Mark Refunded
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalSheet
        open={Boolean(activeRefund)}
        onClose={() => setActiveRefund(null)}
        title={
          mode === 'refunded'
            ? `Record manual refund · ${activeRefund?.bookingRef || ''}`
            : mode === 'rejected'
              ? `Reject refund · ${activeRefund?.bookingRef || ''}`
              : mode === 'approved_partial'
                ? `Approve partial refund · ${activeRefund?.bookingRef || ''}`
                : `Approve full refund · ${activeRefund?.bookingRef || ''}`
        }
      >
        {activeRefund && (
          <form onSubmit={(e) => void submitDecision(e)} className="space-y-3.5">
            {formErr && (
              <div className="p-2.5 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
                {formErr}
              </div>
            )}

            {mode === 'refunded' ? (
              <>
                <div className="p-2.5 rounded-[8px] bg-[#FEF3C7] text-[#92400E] text-xs">
                  Confirm you have already transferred <b>{fmtTZS(activeRefund.approvedTZS)}</b> outside ShortStay. No transfer is simulated here.
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Payment reference *</span>
                  <input
                    required
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. MPESA-TXN-89421"
                    className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Payment date *</span>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                  />
                </label>
              </>
            ) : mode !== 'rejected' ? (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">
                  Approved amount (TZS) · max {fmtTZS(maxAllowedFor(activeRefund))}
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  max={maxAllowedFor(activeRefund)}
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="min-h-[42px] px-3 rounded-[8px] border border-[#CBD5E1] text-sm tabular-nums"
                />
              </label>
            ) : null}

            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase text-[#475569]">
                {mode === 'rejected' || mode === 'approved_partial' ? 'Reason *' : 'Note (optional)'}
              </span>
              <textarea
                required={mode === 'rejected' || mode === 'approved_partial'}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document your decision for the audit log…"
                className="min-h-[90px] p-3 rounded-[8px] border border-[#CBD5E1] text-sm"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveRefund(null)}
                className="flex-1 min-h-[40px] rounded-[8px] border border-[#CBD5E1] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[40px] rounded-[8px] bg-[#003B95] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Confirm & log'}
              </button>
            </div>
          </form>
        )}
      </ModalSheet>
    </div>
  );
}
