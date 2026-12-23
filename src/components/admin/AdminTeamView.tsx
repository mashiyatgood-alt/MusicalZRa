import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import type { StaffRole } from '../../types';
import {
  ALL_STAFF_ROLES,
  STAFF_ROLE_META,
  canAssignStaffRole,
  formatRelativeTime,
} from '../../utils/adminLogic';
import { ADMIN_EMAILS } from '../../utils/studioLogic';

export const AdminTeamView: React.FC = () => {
  const { fbUser, staffRole, staffMembers, saveStaffMember, removeStaffMember } = useStudio();
  const { showToast } = useMusic();

  const assignableRoles = useMemo(
    () => ALL_STAFF_ROLES.filter((r) => canAssignStaffRole(staffRole, r)),
    [staffRole]
  );

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<StaffRole>(() =>
    assignableRoles.includes('moderator') ? 'moderator' : assignableRoles[0] || 'staff'
  );
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const primaryOwnerEmail = ADMIN_EMAILS[0] || 'mashiyathi@gmail.com';

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    const res = await saveStaffMember({
      email,
      displayName,
      role,
      active,
    });
    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not assign role.');
      return;
    }
    setSuccessMsg(`Live ${STAFF_ROLE_META[role].label} access granted to ${email.trim().toLowerCase()}`);
    showToast(`Granted ${STAFF_ROLE_META[role].label} access to ${email.trim().toLowerCase()}`);
    setEmail('');
    setDisplayName('');
    setActive(true);
  };

  const handleInlineRoleChange = async (memberId: string, memberEmail: string, memberName: string, memberActive: boolean, nextRole: StaffRole) => {
    setBusyId(memberId);
    const res = await saveStaffMember({
      email: memberEmail,
      displayName: memberName,
      role: nextRole,
      active: memberActive,
    });
    setBusyId(null);
    if (!res.ok) showToast(res.error || 'Could not update role');
    else showToast(`Updated ${memberEmail} → ${STAFF_ROLE_META[nextRole].label}`);
  };

  const handleToggleActive = async (memberId: string, memberEmail: string, memberName: string, memberRole: StaffRole, nextActive: boolean) => {
    setBusyId(memberId);
    const res = await saveStaffMember({
      email: memberEmail,
      displayName: memberName,
      role: memberRole,
      active: nextActive,
    });
    setBusyId(null);
    if (!res.ok) showToast(res.error || 'Could not update status');
    else showToast(nextActive ? `Activated ${memberEmail}` : `Paused access for ${memberEmail}`);
  };

  const handleDelete = async (memberId: string, memberEmail: string) => {
    setBusyId(memberId);
    const res = await removeStaffMember(memberId, memberEmail);
    setBusyId(null);
    if (!res.ok) showToast(res.error || 'Could not remove team member');
    else showToast(`Removed ${memberEmail} from staff`);
  };

  return (
    <div className="space-y-6">
      {/* Top Grid: Invite Form + Role Reference Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleInvite}
          className="lg:col-span-5 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#FF3358]" />
            <h2 className="font-display text-base font-semibold text-white">
              Add Admin or Mod by Email
            </h2>
          </div>

          <p className="text-xs text-[#9E9EA9]">
            Changes take effect in real time. As soon as the person signs in with this verified Google email, their dashboard unlocks automatically.
          </p>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 text-xs text-[#FF8FA3]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div role="status" className="p-3 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#34D399] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label htmlFor="staff-email" className="block text-xs text-[#C5C5CE] mb-1">
              Google Account Email *
            </label>
            <input
              id="staff-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g., colleague@gmail.com"
              className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-name" className="block text-xs text-[#C5C5CE] mb-1">
                Name / Label (optional)
              </label>
              <input
                id="staff-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Tariq"
                className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>

            <div>
              <label htmlFor="staff-role" className="block text-xs text-[#C5C5CE] mb-1">
                Assigned Role *
              </label>
              <select
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              >
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {STAFF_ROLE_META[r].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#C5C5CE] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded accent-[#FF3358]"
            />
            <span>Active immediately upon save</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Grant Live Role Access</span>
          </button>
        </form>

        <section className="lg:col-span-7 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="font-display text-base font-semibold text-white">Role Permissions Matrix</h2>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {ALL_STAFF_ROLES.map((r) => {
              const meta = STAFF_ROLE_META[r];
              const isSelected = role === r;
              return (
                <div
                  key={r}
                  className={`py-2.5 px-3 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isSelected ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#73737E]">Tier {meta.rank}</span>
                    </div>
                    <p className="text-xs text-[#A8A8B3]">{meta.description}</p>
                  </div>
                  <div className="text-[11px] font-mono text-[#8E8E9A] shrink-0 whitespace-nowrap">
                    {meta.permissions.length} perms
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Live Team Roster */}
      <section className="bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-white">
            Active Team & Assigned Emails ({staffMembers.length + 1})
          </h2>
          <span className="text-[11px] text-[#34D399] font-medium">Real-time Firestore sync</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#9E9EA9] border-b border-white/[0.06]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Email / Name</th>
                <th className="py-2.5 px-3 font-medium">Role</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Added By</th>
                <th className="py-2.5 px-3 font-medium">Updated</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {/* Pinned Immutable Primary Super Admin */}
              <tr className="bg-[#FF3358]/[0.04]">
                <td className="py-3 px-4">
                  <div className="font-medium text-white flex items-center gap-1.5">
                    <span>{primaryOwnerEmail}</span>
                    {fbUser?.email?.toLowerCase() === primaryOwnerEmail && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.08] text-[#D4D4DC]">You</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#9E9EA9]">Protected Primary Owner</div>
                </td>
                <td className="py-3 px-3">
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${STAFF_ROLE_META.super_admin.badgeClass}`}>
                    Super Admin
                  </span>
                </td>
                <td className="py-3 px-3">
                  <span className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#34D399] text-[10px] font-semibold uppercase">
                    Active
                  </span>
                </td>
                <td className="py-3 px-3 text-[#8E8E9A]">system</td>
                <td className="py-3 px-3 text-[#8E8E9A]">Permanent</td>
                <td className="py-3 px-4 text-right">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#8E8E9A]">
                    <Lock className="w-3 h-3" />
                    <span>Protected</span>
                  </span>
                </td>
              </tr>

              {staffMembers.map((m) => {
                const meta = STAFF_ROLE_META[m.role] || STAFF_ROLE_META.staff;
                const lockedSuper = m.role === 'super_admin' && staffRole !== 'super_admin';
                const isSelf = fbUser?.email?.toLowerCase() === m.email.toLowerCase();
                const isBusy = busyId === m.id;
                return (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <div className="font-medium text-white flex items-center gap-1.5">
                        <span>{m.email}</span>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.08] text-[#D4D4DC]">You</span>
                        )}
                      </div>
                      {m.displayName && (
                        <div className="text-[11px] text-[#8E8E9A]">{m.displayName}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {lockedSuper || isSelf ? (
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      ) : (
                        <select
                          aria-label={`Role for ${m.email}`}
                          disabled={isBusy}
                          value={m.role}
                          onChange={(e) =>
                            void handleInlineRoleChange(
                              m.id,
                              m.email,
                              m.displayName,
                              m.active,
                              e.target.value as StaffRole
                            )
                          }
                          className="bg-[#09090D] border border-white/[0.12] rounded-md px-2 py-1 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                        >
                          {assignableRoles.map((r) => (
                            <option key={r} value={r}>
                              {STAFF_ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          m.active
                            ? 'bg-[#10B981]/15 text-[#34D399]'
                            : 'bg-white/[0.08] text-[#9E9EA9]'
                        }`}
                      >
                        {m.active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#8E8E9A] max-w-[160px] truncate">{m.addedBy || '—'}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#8E8E9A]">
                      {formatRelativeTime(m.updatedAtMs || m.createdAtMs)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {lockedSuper || isSelf ? (
                        <span className="text-[11px] text-[#73737E]">
                          {isSelf ? 'Current session' : 'Super Admin only'}
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleActive(m.id, m.email, m.displayName, m.role, !m.active)
                            }
                            aria-label={m.active ? `Pause ${m.email}` : `Activate ${m.email}`}
                            title={m.active ? 'Pause role' : 'Resume role'}
                            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] cursor-pointer disabled:opacity-50"
                          >
                            {m.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(m.id, m.email)}
                            aria-label={`Remove ${m.email}`}
                            title="Revoke access"
                            className="p-1.5 rounded-md bg-[#FF3358]/12 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      </section>
    </div>
  );
};
