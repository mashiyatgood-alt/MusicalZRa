import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Search,
  StickyNote,
  TriangleAlert,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import {
  filterUsersForAdmin,
  formatRelativeTime,
  joinAdminUsers,
} from '../../utils/adminLogic';

export const AdminUsersView: React.FC = () => {
  const {
    adminUsers,
    adminUserStatuses,
    adminUserNotes,
    adminAllTracks,
    updateUserModeration,
    saveAdminUserNote,
  } = useStudio();
  const { showToast } = useMusic();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'warned' | 'suspended' | 'verified'>('all');
  const [query, setQuery] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [savingUid, setSavingUid] = useState<string | null>(null);

  const joined = useMemo(
    () =>
      joinAdminUsers({
        users: adminUsers,
        userStatuses: adminUserStatuses,
        adminNotes: adminUserNotes,
        tracks: adminAllTracks,
      }),
    [adminUsers, adminUserStatuses, adminUserNotes, adminAllTracks]
  );

  const filtered = useMemo(
    () => filterUsersForAdmin(joined, { status: statusFilter, query }),
    [joined, statusFilter, query]
  );

  const handleSaveNote = async (uid: string, label: string) => {
    setSavingUid(uid);
    const res = await saveAdminUserNote(uid, noteDrafts[uid] ?? adminUserNotes[uid] ?? '', label);
    setSavingUid(null);
    if (res.ok) showToast(`Internal note saved for @${label}`);
    else showToast(res.error || 'Could not save note');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0F0F14] border border-white/[0.08] rounded-lg w-fit">
          {([
            { id: 'all', label: `All (${joined.length})` },
            { id: 'verified', label: `Verified (${joined.filter((u) => u.isVerified).length})` },
            { id: 'warned', label: `Warned (${joined.filter((u) => u.accountStatus === 'warned').length})` },
            { id: 'suspended', label: `Suspended (${joined.filter((u) => u.accountStatus === 'suspended').length})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id ? 'bg-white/[0.14] text-white' : 'text-[#9E9EA9] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#73737E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, @username, genre..."
            aria-label="Search users"
            className="w-full bg-[#0F0F14] border border-white/[0.1] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#0F0F14] border border-white/[0.08] rounded-xl p-10 text-center text-sm text-[#8E8E9A]">
          No listener accounts match this filter yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((u) => {
            const statusTextColor =
              u.accountStatus === 'suspended'
                ? 'text-[#FF8FA3]'
                : u.accountStatus === 'warned'
                ? 'text-[#FBBF24]'
                : 'text-[#34D399]';
            return (
              <div
                key={u.uid}
                className="bg-[#0F0F14] border border-white/[0.08] rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt={u.displayName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover border border-white/[0.1] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#1B1B24] border border-white/[0.1] flex items-center justify-center text-sm font-semibold text-white shrink-0">
                        {u.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-semibold text-sm text-white truncate">
                          {u.displayName}
                        </span>
                        <span className="text-xs text-[#9E9EA9]">@{u.username}</span>
                        {u.isVerified && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#38BDF8] font-medium">
                            <BadgeCheck className="w-3.5 h-3.5" /> Verified
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E8E9A] flex flex-wrap items-center gap-x-2">
                        <span className={`font-semibold capitalize ${statusTextColor}`}>
                          {u.accountStatus}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {u.totalUploads} uploads ({u.approvedUploads} live, {u.pendingUploads} pending)
                        </span>
                        <span>·</span>
                        <span>Active {formatRelativeTime(u.updatedAtMs || u.createdAtMs)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void updateUserModeration(
                          u.uid,
                          { isVerified: !u.isVerified },
                          `@${u.username}`
                        ).then((res) =>
                          showToast(
                            res.ok
                              ? u.isVerified
                                ? 'Removed verified badge'
                                : `@${u.username} verified`
                              : res.error || 'Could not update verification'
                          )
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                        u.isVerified
                          ? 'bg-[#38BDF8]/15 border-[#38BDF8]/35 text-[#7DD3FC]'
                          : 'bg-white/[0.04] border-white/[0.1] text-[#D4D4DC] hover:text-white'
                      }`}
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>{u.isVerified ? 'Unverify' : 'Verify'}</span>
                    </button>

                    {u.accountStatus !== 'active' && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateUserModeration(
                            u.uid,
                            { status: 'active', publicReason: '' },
                            `@${u.username}`
                          ).then((res) =>
                            showToast(
                              res.ok
                                ? `@${u.username} restored to active`
                                : res.error || 'Could not restore user'
                            )
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-[#34D399] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}

                    {u.accountStatus !== 'warned' && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateUserModeration(
                            u.uid,
                            {
                              status: 'warned',
                              publicReason:
                                reasonDrafts[u.uid] || 'Please review community upload guidelines.',
                            },
                            `@${u.username}`
                          ).then((res) =>
                            showToast(
                              res.ok
                                ? `Warning issued to @${u.username}`
                                : res.error || 'Could not warn user'
                            )
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FBBF24] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <TriangleAlert className="w-3.5 h-3.5" />
                        <span>Warn</span>
                      </button>
                    )}

                    {u.accountStatus !== 'suspended' && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateUserModeration(
                            u.uid,
                            {
                              status: 'suspended',
                              publicReason:
                                reasonDrafts[u.uid] || 'Upload privileges suspended by moderation.',
                            },
                            `@${u.username}`
                          ).then((res) =>
                            showToast(
                              res.ok
                                ? `@${u.username} suspended`
                                : res.error || 'Could not suspend user'
                            )
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/35 text-[#FF8FA3] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Suspend</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/[0.06]">
                  <div>
                    <label htmlFor={`reason-${u.uid}`} className="block text-[11px] text-[#8E8E9A] mb-1">
                      Moderation reason (visible to user if warned/suspended)
                    </label>
                    <input
                      id={`reason-${u.uid}`}
                      value={reasonDrafts[u.uid] ?? u.publicReason}
                      onChange={(e) => setReasonDrafts((p) => ({ ...p, [u.uid]: e.target.value }))}
                      placeholder="Optional warning/suspension reason..."
                      className="w-full bg-[#09090D] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                    />
                  </div>
                  <div>
                    <label htmlFor={`note-${u.uid}`} className="flex items-center gap-1 text-[11px] text-[#8E8E9A] mb-1">
                      <StickyNote className="w-3 h-3" />
                      <span>Private internal admin note</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`note-${u.uid}`}
                        value={noteDrafts[u.uid] ?? u.adminNote}
                        onChange={(e) => setNoteDrafts((p) => ({ ...p, [u.uid]: e.target.value }))}
                        placeholder="Only visible to Admins..."
                        className="flex-1 bg-[#09090D] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                      />
                      <button
                        type="button"
                        disabled={savingUid === u.uid}
                        onClick={() => void handleSaveNote(u.uid, u.username)}
                        className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        Save note
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
