import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Megaphone,
  Radio,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import type { AdminHealthSnapshot, AdminSectionId } from '../../types';
import {
  buildGenreBreakdown,
  computeAdminOverviewKpis,
  formatRelativeTime,
} from '../../utils/adminLogic';

interface AdminOverviewViewProps {
  health: AdminHealthSnapshot | null;
  onNavigate: (section: AdminSectionId) => void;
}

export const AdminOverviewView: React.FC<AdminOverviewViewProps> = ({
  health,
  onNavigate,
}) => {
  const {
    hasPermission,
    adminAllTracks,
    adCampaigns,
    adminUsers,
    adminUserStatuses,
    auditLogs,
    platformConfig,
  } = useStudio();
  const { hypeActivityFeed, hypeLiveStatus } = useMusic();

  const safeNavigate = (target: AdminSectionId) => {
    if (target === 'moderation' || target === 'catalog') {
      if (hasPermission('moderateTracks')) onNavigate(target);
      return;
    }
    if (target === 'ads') {
      if (hasPermission('manageAds')) onNavigate(target);
      return;
    }
    if (target === 'users') {
      if (hasPermission('manageUsers')) onNavigate(target);
      return;
    }
    if (target === 'charts') {
      if (hasPermission('manageCharts')) onNavigate(target);
      return;
    }
    if (target === 'operations') {
      if (hasPermission('manageFlags') || hasPermission('viewAuditLogs')) onNavigate(target);
    }
  };

  const kpis = useMemo(
    () =>
      computeAdminOverviewKpis({
        tracks: adminAllTracks,
        campaigns: adCampaigns,
        users: adminUsers,
        userStatuses: adminUserStatuses,
      }),
    [adminAllTracks, adCampaigns, adminUsers, adminUserStatuses]
  );

  const genreBreakdown = useMemo(
    () => buildGenreBreakdown(adminAllTracks, 6),
    [adminAllTracks]
  );

  const pendingPreview = useMemo(
    () => adminAllTracks.filter((t) => t.status === 'pending').slice(0, 5),
    [adminAllTracks]
  );

  const funnelStages = useMemo(() => {
    const maxVal = Math.max(1, kpis.totalImpressions, kpis.totalPlays, kpis.totalCompletes, kpis.totalClicks);
    return [
      { label: 'Impressions', value: kpis.totalImpressions, pct: (kpis.totalImpressions / maxVal) * 100, color: '#94A3B8' },
      { label: 'Ad Plays', value: kpis.totalPlays, pct: (kpis.totalPlays / maxVal) * 100, color: '#38BDF8' },
      { label: 'Completed', value: kpis.totalCompletes, pct: (kpis.totalCompletes / maxVal) * 100, color: '#10B981' },
      { label: 'Clicks', value: kpis.totalClicks, pct: (kpis.totalClicks / maxVal) * 100, color: '#FF3358' },
    ];
  }, [kpis]);

  const statusSegments = useMemo(() => {
    const total = Math.max(1, kpis.totalTracks);
    return [
      { label: 'Live Approved', count: kpis.approvedTracks, pct: (kpis.approvedTracks / total) * 100, color: '#10B981' },
      { label: 'Pending Review', count: kpis.pendingTracks, pct: (kpis.pendingTracks / total) * 100, color: '#F59E0B' },
      { label: 'Changes Requested', count: kpis.changesRequestedTracks, pct: (kpis.changesRequestedTracks / total) * 100, color: '#38BDF8' },
      { label: 'Rejected', count: kpis.rejectedTracks, pct: (kpis.rejectedTracks / total) * 100, color: '#FF3358' },
    ];
  }, [kpis]);

  return (
    <div className="space-y-6">
      {/* Alert bar if critical flags active */}
      {(platformConfig.maintenanceMode || !platformConfig.adsEnabled || !platformConfig.uploadsEnabled) && (
        <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#FCD34D]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {[
                platformConfig.maintenanceMode ? 'Maintenance Mode is ON (listeners paused)' : null,
                !platformConfig.adsEnabled ? 'Global Ad Kill-Switch is OFF' : null,
                !platformConfig.uploadsEnabled ? 'Creator Uploads are Paused' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => safeNavigate('operations')}
            className="font-semibold underline underline-offset-2 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Manage flags
          </button>
        </div>
      )}

      {/* Executive KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => safeNavigate('moderation')}
          className="text-left bg-[#0F0F14] hover:bg-[#14141B] border border-white/[0.08] rounded-xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#9E9EA9]">
            <span>Pending Queue</span>
            <Clock className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {kpis.pendingTracks}
          </div>
          <div className="mt-1 text-xs text-[#A8A8B3]">
            {kpis.changesRequestedTracks} awaiting edits · Open queue
          </div>
        </button>

        <button
          type="button"
          onClick={() => safeNavigate('catalog')}
          className="text-left bg-[#0F0F14] hover:bg-[#14141B] border border-white/[0.08] rounded-xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#9E9EA9]">
            <span>Live Releases</span>
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {kpis.approvedTracks}
          </div>
          <div className="mt-1 text-xs text-[#A8A8B3]">
            {kpis.featuredTracks} featured · {kpis.promotedTracks} promoted
          </div>
        </button>

        <button
          type="button"
          onClick={() => safeNavigate('ads')}
          className="text-left bg-[#0F0F14] hover:bg-[#14141B] border border-white/[0.08] rounded-xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#9E9EA9]">
            <span>Ad Performance</span>
            <Megaphone className="w-4 h-4 text-[#FF3358]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {kpis.ctrPercent}% <span className="text-sm font-normal text-[#9E9EA9]">CTR</span>
          </div>
          <div className="mt-1 text-xs text-[#A8A8B3] font-mono tabular-nums">
            {kpis.activeCampaigns} active · {kpis.totalImpressions.toLocaleString()} imp
          </div>
        </button>

        <button
          type="button"
          onClick={() => safeNavigate('users')}
          className="text-left bg-[#0F0F14] hover:bg-[#14141B] border border-white/[0.08] rounded-xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#9E9EA9]">
            <span>Listener Accounts</span>
            <Users className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {kpis.totalUsers}
          </div>
          <div className="mt-1 text-xs text-[#A8A8B3]">
            {kpis.verifiedCreators} verified · {kpis.suspendedUsers} suspended
          </div>
        </button>
      </section>

      {/* Secondary live pulse strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3 border-y border-white/[0.07] py-4">
        <div>
          <div className="text-[11px] text-[#8E8E9A]">Live SSE Listeners</div>
          <div className="mt-1 flex items-center gap-2 font-mono text-lg font-semibold text-white tabular-nums">
            <span
              className={`w-2 h-2 rounded-full ${
                hypeLiveStatus === 'live' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
              }`}
            />
            <span>{health?.sseClientCount ?? '—'}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#8E8E9A]">Leaderboard Signals</div>
          <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
            {health?.hypeTotalSignals?.toLocaleString() ?? '—'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#8E8E9A]">Ad Completion Rate</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#34D399] tabular-nums">
            {kpis.completionRatePercent}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#8E8E9A]">Ad Skip Rate</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#D4D4DC] tabular-nums">
            {kpis.skipRatePercent}%
          </div>
        </div>
      </section>

      {/* Analytics Row: Catalog Breakdown + Ad Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-white">Catalog Health & Status</h2>
            <span className="text-xs font-mono tabular-nums text-[#9E9EA9]">
              {kpis.totalTracks} total tracks
            </span>
          </div>

          <div className="h-3 w-full rounded-full overflow-hidden bg-white/[0.06] flex">
            {statusSegments.map((seg) =>
              seg.count > 0 ? (
                <div
                  key={seg.label}
                  style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                  title={`${seg.label}: ${seg.count}`}
                />
              ) : null
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            {statusSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#C5C5CE]">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="truncate">{seg.label}</span>
                </div>
                <span className="font-mono tabular-nums text-white font-semibold">{seg.count}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <div className="text-xs font-medium text-[#9E9EA9]">Top Submitted Genres</div>
            {genreBreakdown.length === 0 ? (
              <div className="text-xs text-[#73737E]">No creator tracks submitted yet.</div>
            ) : (
              genreBreakdown.map((g) => (
                <div key={g.genre} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#D4D4DC] truncate">{g.genre}</span>
                    <span className="font-mono tabular-nums text-[#9E9EA9]">
                      {g.count} · {g.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FF3358]"
                      style={{ width: `${Math.max(4, g.percent)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-white">Monetization Funnel</h2>
            <button
              type="button"
              onClick={() => safeNavigate('ads')}
              className="text-xs text-[#FF6B84] hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Ads Manager</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {funnelStages.map((stage) => (
              <div key={stage.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#C5C5CE]">{stage.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {stage.value.toLocaleString()}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-md bg-white/[0.05] overflow-hidden">
                  <div
                    className="h-full rounded-md transition-all duration-300"
                    style={{ width: `${stage.value > 0 ? Math.max(3, stage.pct) : 0}%`, backgroundColor: stage.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-white/[0.06] grid grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-[#8E8E9A]">Total Skips</div>
              <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                {kpis.totalSkips.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[#8E8E9A]">Ad Status</div>
              <div className={`mt-1 font-semibold ${platformConfig.adsEnabled ? 'text-[#34D399]' : 'text-[#FBBF24]'}`}>
                {platformConfig.adsEnabled ? 'Enabled' : 'Paused'}
              </div>
            </div>
            <div>
              <div className="text-[#8E8E9A]">Global Cap</div>
              <div className="mt-1 font-mono tabular-nums text-white font-semibold">
                Every {platformConfig.globalFrequencyCap} tracks
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 3-column operational view */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Fast-track pending queue */}
        <section className="lg:col-span-5 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">Pending Review Queue</h2>
            <button
              type="button"
              onClick={() => safeNavigate('moderation')}
              className="text-xs text-[#FF6B84] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Review all
            </button>
          </div>
          {pendingPreview.length === 0 ? (
            <div className="p-6 text-xs text-[#8E8E9A]">Queue is clear. No tracks awaiting approval.</div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {pendingPreview.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => safeNavigate('moderation')}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{t.title}</div>
                    <div className="text-xs text-[#9E9EA9] truncate">
                      {t.artist} · @{t.ownerUsername} · {t.mediaType}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#FBBF24] whitespace-nowrap">Pending</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Live chart pulse */}
        <section className="lg:col-span-3 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Live Signals</span>
            </h2>
            <button
              type="button"
              onClick={() => safeNavigate('charts')}
              className="text-xs text-[#9E9EA9] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Control
            </button>
          </div>
          {hypeActivityFeed.length === 0 ? (
            <div className="p-5 text-xs text-[#8E8E9A]">Waiting for real-time listener events.</div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {hypeActivityFeed.slice(0, 5).map((ev) => (
                <div key={ev.id} className="px-4 py-2.5 space-y-0.5">
                  <div className="text-xs text-white truncate">{ev.title}</div>
                  <div className="text-[11px] text-[#8E8E9A] flex items-center justify-between gap-2">
                    <span className="capitalize">
                      {ev.action} · #{ev.rank}
                    </span>
                    <span className="font-mono tabular-nums">{formatRelativeTime(ev.at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent admin audit trail */}
        <section className="lg:col-span-4 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Recent Admin Actions</span>
            </h2>
            <button
              type="button"
              onClick={() => safeNavigate('operations')}
              className="text-xs text-[#9E9EA9] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Logs
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-5 text-xs text-[#8E8E9A]">No audit actions recorded yet.</div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="px-5 py-2.5 space-y-0.5">
                  <div className="text-xs text-white truncate">
                    {log.action} · {log.targetLabel}
                  </div>
                  <div className="text-[11px] text-[#8E8E9A] flex items-center justify-between gap-2">
                    <span className="truncate">{log.category}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatRelativeTime(log.createdAtMs)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
