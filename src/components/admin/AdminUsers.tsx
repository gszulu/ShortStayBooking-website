import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isSuperAdminEmail } from '../../lib/firebase';
import { appendAuditLog, updateUserSuspensionAdmin } from '../../lib/firestoreSync';
import type { UserRecord } from '../../types/shortstay';
import { ModalSheet } from '../ui';

export function AdminUsers() {
  const { adminUsers, firebaseUser, refreshAdminData, toast } = useApp();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'host' | 'guest'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [targetUser, setTargetUser] = useState<UserRecord | null>(null);
  const [nextSuspended, setNextSuspended] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminUsers.filter((u) => {
      const isHost = Boolean(u.hostActivated || u.role === 'host');
      if (roleFilter === 'host' && !isHost) return false;
      if (roleFilter === 'guest' && isHost) return false;
      if (statusFilter === 'suspended' && !u.suspended) return false;
      if (statusFilter === 'active' && u.suspended) return false;
      if (!q) return true;
      return `${u.name} ${u.email || ''} ${u.phone || ''} ${u.id}`.toLowerCase().includes(q);
    });
  }, [adminUsers, search, roleFilter, statusFilter]);

  const submitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser || !firebaseUser) return;
    if (nextSuspended && !reason.trim()) {
      toast('Enter a reason for suspension');
      return;
    }
    setBusy(true);
    try {
      const logReason = nextSuspended
        ? reason.trim()
        : reason.trim() || 'Reinstated by Super Admin';
      await updateUserSuspensionAdmin(targetUser.id, nextSuspended, logReason);
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: nextSuspended ? 'Suspended user account' : 'Reinstated user account',
        targetType: 'user',
        targetId: targetUser.id,
        reason: `${targetUser.email || targetUser.name} · ${logReason}`,
      });
      setTargetUser(null);
      setReason('');
      await refreshAdminData();
      toast(nextSuspended ? 'User suspended' : 'User reinstated');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">Users</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Manage guest and host accounts. Suspensions are persisted in Firestore and logged to the audit log.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, or UID…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] text-sm"
          />
        </div>
        <select
          aria-label="Filter users by account type"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'host' | 'guest')}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All roles</option>
          <option value="host">Hosts</option>
          <option value="guest">Guests</option>
        </select>
        <select
          aria-label="Filter users by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
          className="min-h-[38px] px-3 rounded-[8px] border border-[#CBD5E1] bg-white text-sm"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
            <tr>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Account Type</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#64748B]">
                  No users found.
                </td>
              </tr>
            ) : (
              filtered.map((u) => {
                const isSelfSuperAdmin = isSuperAdminEmail(u.email);
                const isHost = Boolean(u.hostActivated || u.role === 'host');
                return (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                        <span>{u.name}</span>
                        {isSelfSuperAdmin && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#0B1F3A] text-white">
                            <ShieldCheck className="w-3 h-3" />
                            Super Admin
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] font-mono">{u.id}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      <div>{u.email || '—'}</div>
                      <div>{u.phone || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {isHost ? 'Host' : 'Guest'}
                    </td>
                    <td className="py-3 px-4">
                      {u.suspended ? (
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-[#FCECEF] text-[#C41E3A] text-[10px] font-bold uppercase">
                            Suspended
                          </span>
                          {u.suspendedReason && (
                            <div className="text-[11px] text-[#C41E3A] mt-0.5 max-w-[200px]">
                              {u.suspendedReason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold uppercase">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isSelfSuperAdmin ? (
                        <span className="text-[11px] text-[#64748B]">Protected</span>
                      ) : u.suspended ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetUser(u);
                            setNextSuspended(false);
                            setReason('');
                          }}
                          className="min-h-[32px] px-3 rounded-[6px] bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Reinstate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetUser(u);
                            setNextSuspended(true);
                            setReason('');
                          }}
                          className="min-h-[32px] px-3 rounded-[6px] border border-[#C41E3A] text-[#C41E3A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalSheet
        open={Boolean(targetUser)}
        onClose={() => setTargetUser(null)}
        title={
          nextSuspended
            ? `Suspend account · ${targetUser?.name || ''}`
            : `Reinstate account · ${targetUser?.name || ''}`
        }
      >
        <form onSubmit={(e) => void submitAction(e)} className="space-y-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase text-[#475569]">
              {nextSuspended ? 'Suspension reason *' : 'Note (optional)'}
            </span>
            <textarea
              required={nextSuspended}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                nextSuspended
                  ? 'Reason for suspending this account (recorded in audit log)…'
                  : 'Optional note for reinstating this account…'
              }
              className="min-h-[96px] p-3 rounded-[8px] border border-[#CBD5E1] text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTargetUser(null)}
              className="flex-1 min-h-[40px] rounded-[8px] border border-[#CBD5E1] text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`flex-1 min-h-[40px] rounded-[8px] text-white text-sm font-semibold cursor-pointer disabled:opacity-50 ${
                nextSuspended ? 'bg-[#C41E3A]' : 'bg-[#15803D]'
              }`}
            >
              {busy ? 'Saving…' : nextSuspended ? 'Suspend user' : 'Reinstate user'}
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
