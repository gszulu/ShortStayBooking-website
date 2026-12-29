import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, PauseCircle, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { appendAuditLog, savePayoutRecordAdmin } from '../../lib/firestoreSync';
import type { HostPayoutStatus } from '../../types/shortstay';
import { ModalSheet, fmtTZS } from '../ui';

const STATUS_BADGE: Record<HostPayoutStatus, string> = {
  pending: 'bg-[#FEF3C7] text-[#92400E]',
  on_hold: 'bg-[#FCECEF] text-[#C41E3A]',
  approved: 'bg-[#EFF6FF] text-[#003B95]',
  paid: 'bg-[#DCFCE7] text-[#15803D]',
};

interface PayoutRow {
  bookingRef: string;
  propertyId: string;
  propertyName: string;
  hostUid: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  grossTZS: number;
  commissionPct: number;
  commissionTZS: number;
  refundedTZS: number;
  netDueTZS: number;
  status: HostPayoutStatus;
  holdReason?: string;
  paymentRef?: string;
  paymentDate?: string;
  blockedByComplaint: boolean;
  blockedByRefund: boolean;
}

export function AdminPayouts() {
  const { S, adminPayouts, adminComplaints, adminRefunds, firebaseUser, today, toast } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | HostPayoutStatus>('all');
  const [modalRow, setModalRow] = useState<PayoutRow | null>(null);
  const [modalMode, setModalMode] = useState<'on_hold' | 'paid'>('paid');
  const [holdReason, setHoldReason] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const rows: PayoutRow[] = useMemo(() => {
    const commPct = S.config.commissionPct;
    return S.bookings
      .filter((b) => b.status !== 'cancelled' && b.payment.escrow !== 'unpaid')
      .map((b) => {
        const prop = S.properties.find((p) => p.id === b.propertyId);
        const rec = adminPayouts.find((p) => p.bookingRef === b.ref);
        const bookingRefunds = adminRefunds.filter((r) => r.bookingRef === b.ref);
        const refundedTZS = bookingRefunds
          .filter((r) => r.status === 'refunded' || r.status === 'approved_full' || r.status === 'approved_partial')
          .reduce((sum, r) => sum + (r.approvedTZS || 0), 0);
        const grossTZS = Math.max(0, Math.round(b.totalTZS || 0));
        const commissionTZS = Math.round((grossTZS * commPct) / 100);
        const netDueTZS = Math.max(0, grossTZS - commissionTZS - refundedTZS);
        const blockedByComplaint = adminComplaints.some(
          (c) => c.bookingRef === b.ref && (c.status === 'open' || c.status === 'in_progress')
        );
        const blockedByRefund = bookingRefunds.some(
          (r) =>
            r.status === 'requested' ||
            r.status === 'approved_full' ||
            r.status === 'approved_partial'
        );
        return {
          bookingRef: b.ref,
          propertyId: b.propertyId,
          propertyName: prop?.name || b.propertyId,
          hostUid: prop?.hostId || '',
          guestName: b.guest.name,
          checkIn: b.checkIn,
          checkOut: b.checkOut,
          grossTZS,
          commissionPct: commPct,
          commissionTZS,
          refundedTZS,
          netDueTZS,
          status: rec?.status || 'pending',
          holdReason: rec?.holdReason,
          paymentRef: rec?.paymentRef,
          paymentDate: rec?.paymentDate,
          blockedByComplaint,
          blockedByRefund,
        };
      });
  }, [S.bookings, S.properties, S.config.commissionPct, adminPayouts, adminComplaints, adminRefunds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.bookingRef} ${r.propertyName} ${r.guestName} ${r.hostUid}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, statusFilter]);

  const blockedCount = rows.filter((r) => r.blockedByComplaint || r.blockedByRefund).length;
  const totalNetDue = rows
    .filter((r) => r.status !== 'paid')
    .reduce((sum, r) => sum + r.netDueTZS, 0);

  const handleApprove = async (row: PayoutRow) => {
    if (!firebaseUser) return;
    if (row.blockedByComplaint || row.blockedByRefund) {
      toast('Blocked: resolve open complaints/refunds first.');
      return;
    }
    setBusy(true);
    try {
      await savePayoutRecordAdmin({
        bookingRef: row.bookingRef,
        propertyId: row.propertyId,
        propertyName: row.propertyName,
        hostUid: row.hostUid,
        grossTZS: row.grossTZS,
        commissionPct: row.commissionPct,
        commissionTZS: row.commissionTZS,
        refundedTZS: row.refundedTZS,
        netDueTZS: row.netDueTZS,
        status: 'approved',
        updatedBy: firebaseUser.email || '',
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'Approved host payout',
        targetType: 'payout',
        targetId: row.bookingRef,
        reason: `Net due ${fmtTZS(row.netDueTZS)} (gross ${fmtTZS(row.grossTZS)}, fee ${row.commissionPct}%, refunds ${fmtTZS(row.refundedTZS)})`,
      });
      toast(`Payout approved for ${row.bookingRef}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to approve payout');
    } finally {
      setBusy(false);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRow || !firebaseUser) return;
    if (modalMode === 'on_hold' && !holdReason.trim()) {
      setFormErr('Enter a reason to place this payout on hold.');
      return;
    }
    if (modalMode === 'paid') {
      if (modalRow.blockedByComplaint || modalRow.blockedByRefund) {
        setFormErr('Cannot mark paid while an open complaint or refund exists.');
        return;
      }
      if (!paymentRef.trim() || !paymentDate.trim()) {
        setFormErr('Payment reference and date are required.');
        return;
      }
    }
    setBusy(true);
    setFormErr(null);
    try {
      await savePayoutRecordAdmin({
        bookingRef: modalRow.bookingRef,
        propertyId: modalRow.propertyId,
        propertyName: modalRow.propertyName,
        hostUid: modalRow.hostUid,
        grossTZS: modalRow.grossTZS,
        commissionPct: modalRow.commissionPct,
        commissionTZS: modalRow.commissionTZS,
        refundedTZS: modalRow.refundedTZS,
        netDueTZS: modalRow.netDueTZS,
        status: modalMode,
        holdReason: modalMode === 'on_hold' ? holdReason.trim() : undefined,
        paymentRef: modalMode === 'paid' ? paymentRef.trim() : undefined,
        paymentDate: modalMode === 'paid' ? paymentDate.trim() : undefined,
        updatedBy: firebaseUser.email || '',
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: modalMode === 'paid' ? 'Marked host payout Paid (manual)' : 'Placed host payout On Hold',
        targetType: 'payout',
        targetId: modalRow.bookingRef,
        reason:
          modalMode === 'paid'
            ? `Manual payout ${fmtTZS(modalRow.netDueTZS)} · Ref: ${paymentRef.trim()} · Date: ${paymentDate.trim()}`
            : holdReason.trim(),
      });
      setModalRow(null);
      toast(modalMode === 'paid' ? 'Payout marked Paid (manual)' : 'Payout placed on hold');
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Failed to save payout.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Host payouts</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Per-booking gross, {S.config.commissionPct}% commission, refunds, and net due to host.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
          <span className="px-3 py-1.5 rounded-[8px] bg-[#EFF6FF] text-[#003B95]">
            Unpaid net: {fmtTZS(totalNetDue)}
          </span>
          <span className="px-3 py-1.5 rounded-[8px] bg-[#FCECEF] text-[#C41E3A]">
            {blockedCount} blocked
          </span>
        </div>
      </div>

      <div className="p-4 rounded-[12px] bg-[#FEF3C7] border border-[#FCD34D] flex items-start gap-3 text-sm text-[#92400E]">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Manual Payout Ledger — No Live Payment Provider Connected</div>
          <p className="text-xs mt-0.5">
            No bank or mobile money transfer is simulated here. Mark a payout as <b>Paid</b> only after sending funds outside the app, entering the external payment reference and date. Payouts are automatically blocked while an open complaint or open refund exists on the booking.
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
            placeholder="Search booking ref, property, or guest…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm"
          />
        </div>
        <select
          aria-label="Filter payouts by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | HostPayoutStatus)}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="on_hold">On hold</option>
          <option value="approved">Approved</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
            <tr>
              <th className="py-3 px-4">Booking / Property</th>
              <th className="py-3 px-4 text-right">Gross</th>
              <th className="py-3 px-4 text-right">Fee ({S.config.commissionPct}%)</th>
              <th className="py-3 px-4 text-right">Refunds</th>
              <th className="py-3 px-4 text-right">Net due</th>
              <th className="py-3 px-4">Status / Flags</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((row) => {
              const blocked = row.blockedByComplaint || row.blockedByRefund;
              return (
                <tr key={row.bookingRef} className="hover:bg-[#F8FAFC] align-top">
                  <td className="py-3 px-4">
                    <div className="font-bold text-[#003B95] tabular-nums">{row.bookingRef}</div>
                    <div className="text-xs font-semibold text-[#0F172A]">{row.propertyName}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {row.guestName} · {row.checkIn} → {row.checkOut}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{fmtTZS(row.grossTZS)}</td>
                  <td className="py-3 px-4 text-right tabular-nums text-[#64748B]">−{fmtTZS(row.commissionTZS)}</td>
                  <td className="py-3 px-4 text-right tabular-nums text-[#C41E3A]">
                    {row.refundedTZS ? `−${fmtTZS(row.refundedTZS)}` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-bold tabular-nums text-[#0F172A]">
                    {fmtTZS(row.netDueTZS)}
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${STATUS_BADGE[row.status]}`}>
                      {row.status.replace('_', ' ')}
                    </span>
                    {blocked && (
                      <div className="text-[11px] font-semibold text-[#C41E3A] flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Blocked ({[row.blockedByComplaint && 'complaint', row.blockedByRefund && 'refund'].filter(Boolean).join(' & ')})
                      </div>
                    )}
                    {row.holdReason && (
                      <div className="text-[11px] text-[#92400E] max-w-[190px]">{row.holdReason}</div>
                    )}
                    {row.paymentRef && (
                      <div className="text-[11px] text-[#15803D] font-semibold tabular-nums">
                        Ref: {row.paymentRef} ({row.paymentDate})
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {row.status !== 'paid' && (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy || blocked || row.status === 'approved'}
                          onClick={() => void handleApprove(row)}
                          className="min-h-[30px] px-2.5 rounded-[6px] bg-[#003B95] text-white text-xs font-semibold cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setModalRow(row);
                            setModalMode('on_hold');
                            setHoldReason(row.holdReason || '');
                            setFormErr(null);
                          }}
                          className="min-h-[30px] px-2.5 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          Hold
                        </button>
                        <button
                          type="button"
                          disabled={busy || blocked}
                          onClick={() => {
                            setModalRow(row);
                            setModalMode('paid');
                            setPaymentRef('');
                            setPaymentDate(today);
                            setFormErr(null);
                          }}
                          className="min-h-[30px] px-2.5 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                        >
                          Mark Paid
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ModalSheet
        open={Boolean(modalRow)}
        onClose={() => setModalRow(null)}
        title={
          modalMode === 'paid'
            ? `Record manual payout · ${modalRow?.bookingRef || ''}`
            : `Place payout on hold · ${modalRow?.bookingRef || ''}`
        }
      >
        {modalRow && (
          <form onSubmit={(e) => void handleModalSubmit(e)} className="space-y-3.5">
            {formErr && (
              <div className="p-2.5 rounded-[8px] bg-[#FCECEF] text-[#C41E3A] text-xs font-semibold">
                {formErr}
              </div>
            )}
            {modalMode === 'paid' ? (
              <>
                <div className="p-2.5 rounded-[8px] bg-[#FEF3C7] text-[#92400E] text-xs">
                  Confirm you already paid <b>{fmtTZS(modalRow.netDueTZS)}</b> to the host outside ShortStay. No transfer is simulated here.
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-bold uppercase text-[#475569]">Payment reference *</span>
                  <input
                    required
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. BANK-WIRE-2026-041"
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
            ) : (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold uppercase text-[#475569]">Hold reason *</span>
                <textarea
                  required
                  maxLength={500}
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                  placeholder="Explain why this payout is on hold…"
                  className="min-h-[90px] p-3 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </label>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalRow(null)}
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
