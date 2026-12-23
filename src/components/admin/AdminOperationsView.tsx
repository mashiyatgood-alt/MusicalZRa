import React, { useMemo, useState } from 'react';
import {
  Download,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import type { AdminHealthSnapshot, AnnouncementTone } from '../../types';
import {
  buildAuditLogsCsv,
  buildCampaignsCsv,
  buildTracksCsv,
  formatRelativeTime,
  formatUptime,
} from '../../utils/adminLogic';

interface AdminOperationsViewProps {
  health: AdminHealthSnapshot | null;
  loadingHealth: boolean;
  onRefreshHealth: () => void;
}

function downloadCsvFile(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminOperationsView: React.FC<AdminOperationsViewProps> = ({
  health,
  loadingHealth,
  onRefreshHealth,
}) => {
  const {
    hasPermission,
    platformConfig,
    savePlatformConfig,
    allAnnouncements,
    saveAnnouncement,
    toggleAnnouncementActive,
    deleteAnnouncement,
    auditLogs,
    adminAllTracks,
    adCampaigns,
  } = useStudio();
  const { showToast } = useMusic();
  const canManageFlags = hasPermission('manageFlags');
  const canManageAnnouncements = hasPermission('manageAnnouncements');
  const canViewAuditLogs = hasPermission('viewAuditLogs');

  // Feature flags local drafts
  const [freqCap, setFreqCap] = useState(platformConfig.globalFrequencyCap);
  const [maintMsg, setMaintMsg] = useState(platformConfig.maintenanceMessage);
  const [savingFlags, setSavingFlags] = useState(false);

  React.useEffect(() => {
    setFreqCap(platformConfig.globalFrequencyCap);
    setMaintMsg(platformConfig.maintenanceMessage);
  }, [platformConfig.globalFrequencyCap, platformConfig.maintenanceMessage]);

  // Announcement composer
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTone, setAnnTone] = useState<AnnouncementTone>('info');
  const [annCtaLabel, setAnnCtaLabel] = useState('');
  const [annCtaUrl, setAnnCtaUrl] = useState('');
  const [savingAnn, setSavingAnn] = useState(false);

  // Audit log filter
  const [logCategory, setLogCategory] = useState('all');

  const filteredLogs = useMemo(() => {
    if (logCategory === 'all') return auditLogs;
    return auditLogs.filter((l) => l.category === logCategory);
  }, [auditLogs, logCategory]);

  const handleToggleFlag = async (key: 'adsEnabled' | 'maintenanceMode' | 'uploadsEnabled' | 'allowHypeSignals') => {
    setSavingFlags(true);
    const nextVal = !platformConfig[key];
    const res = await savePlatformConfig({ [key]: nextVal });
    setSavingFlags(false);
    if (!res.ok) showToast(res.error || 'Could not update setting');
    else showToast(`Updated ${key} → ${nextVal ? 'ON' : 'OFF'}`);
  };

  const handleSaveFlagDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFlags(true);
    const res = await savePlatformConfig({
      globalFrequencyCap: freqCap,
      maintenanceMessage: maintMsg,
    });
    setSavingFlags(false);
    if (!res.ok) showToast(res.error || 'Could not save settings');
    else showToast('Platform settings saved');
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    const res = await saveAnnouncement({
      title: annTitle,
      message: annMessage,
      tone: annTone,
      ctaLabel: annCtaLabel,
      ctaUrl: annCtaUrl,
      active: true,
    });
    setSavingAnn(false);
    if (!res.ok) {
      showToast(res.error || 'Failed to publish announcement');
      return;
    }
    setAnnTitle('');
    setAnnMessage('');
    setAnnCtaLabel('');
    setAnnCtaUrl('');
    showToast('Broadcast announcement published live');
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Feature Flags + System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {canManageFlags && (
          <section className="lg:col-span-7 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF3358]" />
              <h2 className="font-display text-base font-semibold text-white">
                Feature Flags & Kill-Switches
              </h2>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {([
                {
                  key: 'adsEnabled' as const,
                  title: 'Global Ad Delivery',
                  desc: 'Master kill-switch for all banners, pop-ups, and audio/video pre-roll ads.',
                },
                {
                  key: 'uploadsEnabled' as const,
                  title: 'Creator Submissions',
                  desc: 'Allow verified users to submit new audio and video tracks for review.',
                },
                {
                  key: 'allowHypeSignals' as const,
                  title: 'Live Hype Voting',
                  desc: 'Accept real-time hype votes and leaderboard signal updates.',
                },
                {
                  key: 'maintenanceMode' as const,
                  title: 'Maintenance Mode',
                  desc: 'Pause the listener app and display a maintenance notice (Admins retain full access).',
                },
              ]).map((item) => {
                const on = platformConfig[item.key];
                const isDanger = item.key === 'maintenanceMode' && on;
                return (
                  <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{item.title}</div>
                      <div className="text-xs text-[#8E8E9A]">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={savingFlags}
                      aria-pressed={on}
                      onClick={() => void handleToggleFlag(item.key)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                        isDanger
                          ? 'bg-[#FF3358] border-[#FF3358] text-white'
                          : on
                          ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                          : 'bg-white/[0.05] border-white/[0.12] text-[#A8A8B3]'
                      }`}
                    >
                      {on ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSaveFlagDetails} className="pt-3 border-t border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="cfg-freq" className="text-xs text-[#C5C5CE]">
                  Global Minimum Tracks Between Ads (1 = Use each campaign's own schedule)
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    id="cfg-freq"
                    type="range"
                    min={1}
                    max={20}
                    value={freqCap}
                    onChange={(e) => setFreqCap(Number(e.target.value))}
                    className="accent-[#FF3358]"
                  />
                  <span className="font-mono tabular-nums text-xs text-white w-14 text-right">
                    {freqCap} {freqCap === 1 ? 'song' : 'songs'}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="cfg-maint-msg" className="block text-xs text-[#C5C5CE] mb-1">
                  Maintenance Notice Message
                </label>
                <textarea
                  id="cfg-maint-msg"
                  rows={2}
                  value={maintMsg}
                  onChange={(e) => setMaintMsg(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                />
              </div>

              <button
                type="submit"
                disabled={savingFlags}
                className="px-4 py-2 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Save Flag Parameters
              </button>
            </form>
          </section>
        )}

        <section className={canManageFlags ? 'lg:col-span-5 space-y-5' : 'lg:col-span-12 space-y-5'}>
          <div className="bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-[#38BDF8]" />
                <span>System Health</span>
              </h2>
              <button
                type="button"
                disabled={loadingHealth}
                onClick={onRefreshHealth}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] cursor-pointer"
                aria-label="Refresh system health"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="py-2 border-b border-white/[0.06]">
                <div className="text-[#8E8E9A]">Server Uptime</div>
                <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                  {health ? formatUptime(health.uptimeSeconds) : '—'}
                </div>
              </div>
              <div className="py-2 border-b border-white/[0.06]">
                <div className="text-[#8E8E9A]">Live SSE Clients</div>
                <div className="mt-1 font-mono tabular-nums text-[#34D399] font-semibold">
                  {health ? health.sseClientCount : '—'}
                </div>
              </div>
              <div className="py-2 border-b border-white/[0.06]">
                <div className="text-[#8E8E9A]">Memory (RSS / Heap)</div>
                <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                  {health ? `${health.memoryRssMb} / ${health.memoryHeapUsedMb} MB` : '—'}
                </div>
              </div>
              <div className="py-2 border-b border-white/[0.06]">
                <div className="text-[#8E8E9A]">API Cache Keys</div>
                <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                  {health ? health.apiCacheEntries : '—'}
                </div>
              </div>
              <div className="py-2">
                <div className="text-[#8E8E9A]">Uploaded Media Disk</div>
                <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                  {health ? `${health.studioUploadFiles} files · ${health.studioUploadMb} MB` : '—'}
                </div>
              </div>
              <div className="py-2">
                <div className="text-[#8E8E9A]">Runtime</div>
                <div className="mt-1 font-mono tabular-nums text-[#C5C5CE]">
                  {health?.nodeVersion || '—'}
                </div>
              </div>
            </div>
          </div>

          {/* CSV Exports */}
          <div className="bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">Export Operational Data (CSV)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadCsvFile('zunelora-tracks.csv', buildTracksCsv(adminAllTracks));
                  showToast('Exported tracks CSV');
                }}
                className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tracks</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadCsvFile('zunelora-campaigns.csv', buildCampaignsCsv(adCampaigns));
                  showToast('Exported campaigns CSV');
                }}
                className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Campaigns</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadCsvFile('zunelora-audit-logs.csv', buildAuditLogsCsv(auditLogs));
                  showToast('Exported audit logs CSV');
                }}
                className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Audit Logs</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Broadcast Announcements */}
      {canManageAnnouncements && (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreateAnnouncement}
          className="lg:col-span-5 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-3 h-fit"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#FF3358]" />
            <h2 className="font-display text-base font-semibold text-white">Broadcast Announcement</h2>
          </div>
          <input
            required
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Headline (e.g., Eid Live Sessions)"
            aria-label="Announcement title"
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
          <textarea
            required
            rows={2}
            value={annMessage}
            onChange={(e) => setAnnMessage(e.target.value)}
            placeholder="Message shown to listeners at top of app..."
            aria-label="Announcement message"
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              aria-label="Announcement tone"
              value={annTone}
              onChange={(e) => setAnnTone(e.target.value as AnnouncementTone)}
              className="bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            >
              <option value="info">Info</option>
              <option value="promo">Promotion</option>
              <option value="warning">Warning / Notice</option>
            </select>
            <input
              value={annCtaLabel}
              onChange={(e) => setAnnCtaLabel(e.target.value)}
              placeholder="CTA label (optional)"
              aria-label="Announcement CTA label"
              className="bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
          <input
            value={annCtaUrl}
            onChange={(e) => setAnnCtaUrl(e.target.value)}
            placeholder="https://... (optional link)"
            aria-label="Announcement CTA URL"
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
          <button
            type="submit"
            disabled={savingAnn}
            className="w-full py-2 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {savingAnn ? 'Publishing...' : 'Publish Live Banner'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-white/[0.06]">
            <h2 className="font-display text-sm font-semibold text-white">
              Announcements ({allAnnouncements.length})
            </h2>
          </div>
          {allAnnouncements.length === 0 ? (
            <div className="p-6 text-xs text-[#8E8E9A]">No announcements created yet.</div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {allAnnouncements.map((a) => (
                <div key={a.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-medium text-white">
                      {a.title}{' '}
                      <span
                        className={`ml-1.5 text-[11px] font-semibold ${
                          a.active ? 'text-[#34D399]' : 'text-[#8E8E9A]'
                        }`}
                      >
                        · {a.active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-[#A8A8B3]">{a.message}</p>
                    <div className="text-[11px] text-[#73737E] capitalize">
                      Tone: {a.tone} · {formatRelativeTime(a.updatedAtMs || a.createdAtMs)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleAnnouncementActive(a.id, !a.active, a.title)}
                      aria-label={a.active ? `Pause ${a.title}` : `Activate ${a.title}`}
                      className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] cursor-pointer"
                    >
                      {a.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAnnouncement(a.id, a.title)}
                      aria-label={`Delete ${a.title}`}
                      className="p-1.5 rounded-md bg-[#FF3358]/12 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}

      {/* Row 3: Audit Logs */}
      {canViewAuditLogs && (
      <section className="bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-white">
            Immutable Audit Trail ({filteredLogs.length})
          </h2>
          <select
            aria-label="Filter audit log category"
            value={logCategory}
            onChange={(e) => setLogCategory(e.target.value)}
            className="bg-[#09090D] border border-white/[0.1] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          >
            <option value="all">All Categories</option>
            <option value="track">Tracks</option>
            <option value="ad">Ads</option>
            <option value="user">Users</option>
            <option value="staff">Team & Roles</option>
            <option value="announcement">Announcements</option>
            <option value="config">Platform Flags</option>
            <option value="chart">Charts & Hype</option>
          </select>
        </div>
        {filteredLogs.length === 0 ? (
          <div className="p-6 text-xs text-[#8E8E9A]">No audit entries for this category.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-[#9E9EA9] border-b border-white/[0.06]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">When</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Target</th>
                  <th className="py-2.5 px-4 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#8E8E9A] whitespace-nowrap">
                      {formatRelativeTime(l.createdAtMs)}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-[#C5C5CE]">{l.category}</td>
                    <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">{l.action}</td>
                    <td className="py-2.5 px-3 text-[#D4D4DC] max-w-[200px] truncate">{l.targetLabel}</td>
                    <td className="py-2.5 px-4 text-[#8E8E9A] max-w-[260px] truncate">{l.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
    </div>
  );
};
