import React, { useMemo, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AuditLogEntry } from '../../types/shortstay';

function fmtTs(ms: number): string {
  if (!ms) return 'Pending timestamp';
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminAuditLog() {
  const { adminAuditLogs } = useApp();
  const [search, setSearch] = useState('');
  const [targetFilter, setTargetFilter] = useState<'all' | AuditLogEntry['targetType']>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminAuditLogs.filter((l) => {
      if (targetFilter !== 'all' && l.targetType !== targetFilter) return false;
      if (!q) return true;
      return `${l.actorEmail} ${l.action} ${l.targetType} ${l.targetId} ${l.reason}`
        .toLowerCase()
        .includes(q);
    });
  }, [adminAuditLogs, search, targetFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Audit log</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Append-only record of every Super Admin decision. Entries cannot be edited or deleted.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, target ID, or reason…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm"
          />
        </div>
        <select
          aria-label="Filter audit log by target type"
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value as 'all' | AuditLogEntry['targetType'])}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All targets</option>
          <option value="application">Applications</option>
          <option value="listing">Listings</option>
          <option value="complaint">Complaints</option>
          <option value="refund">Refunds</option>
          <option value="payout">Payouts</option>
          <option value="user">Users</option>
          <option value="booking">Bookings</option>
          <option value="system">System</option>
        </select>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
            <tr>
              <th className="py-3 px-4">When</th>
              <th className="py-3 px-4">Who</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Reason / Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-10 text-center text-[#64748B]">
                  <ScrollText className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
                  <div>No audit log entries match your filters yet.</div>
                </td>
              </tr>
            ) : (
              filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#F8FAFC] align-top">
                  <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap tabular-nums">
                    {fmtTs(entry.createdAtMs)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                    {entry.actorEmail}
                  </td>
                  <td className="py-3 px-4 text-xs font-bold text-[#003B95]">
                    {entry.action}
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A] font-semibold uppercase text-[10px] mr-1.5">
                      {entry.targetType}
                    </span>
                    <span className="font-mono text-[#475569]">{entry.targetId}</span>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#475569] max-w-[360px]">
                    {entry.reason}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
