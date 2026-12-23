import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Radio,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Upload,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import type { AdminHealthSnapshot, AdminSectionId } from '../../types';
import { STAFF_ROLE_META } from '../../utils/adminLogic';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminModerationView } from './AdminModerationView';
import { AdminUsersView } from './AdminUsersView';
import { AdminChartsOpsView } from './AdminChartsOpsView';
import { AdminOperationsView } from './AdminOperationsView';
import { AdminTeamView } from './AdminTeamView';
import { StudioAdsTab } from '../StudioAdsTab';
import { AdBreakOverlay } from '../AdBreakOverlay';
import { PromoPopupModal } from '../PromoPopupModal';
import { SPRING_SNAPPY } from '../MotionPrimitives';

const SECTION_META: Record<AdminSectionId, { label: string; subtitle: string }> = {
  overview: {
    label: 'Executive Overview',
    subtitle: 'Live operations snapshot across catalog, ads, users, and streaming signals.',
  },
  moderation: {
    label: 'Moderation Queue',
    subtitle: 'Audit creator submissions with isolated preview playback before publishing live.',
  },
  catalog: {
    label: 'Live Catalog',
    subtitle: 'Manage published tracks, edit metadata, feature releases, or unpublish items.',
  },
  upload: {
    label: 'Direct Upload',
    subtitle: 'Publish official audio and video releases directly to ZUNELORA.',
  },
  users: {
    label: 'Users & Creators',
    subtitle: 'Verify creators, issue warnings, suspend spam accounts, and maintain private notes.',
  },
  team: {
    label: 'Team & Roles',
    subtitle: 'Assign live Super Admin, Admin, Manager, Moderator, and Staff roles by email.',
  },
  ads: {
    label: 'Ads & Monetization',
    subtitle: 'Launch multi-format audio, video, banner, and pop-up campaigns in real time.',
  },
  charts: {
    label: 'Charts & Hype',
    subtitle: 'Monitor the real-time SSE leaderboard, force regional syncs, and moderate entries.',
  },
  operations: {
    label: 'Operations & Logs',
    subtitle: 'Feature flags, ad kill-switch, maintenance mode, broadcasts, CSV export, and audit trail.',
  },
};

export const AdminDashboardShell: React.FC = () => {
  const {
    fbUser,
    staffRole,
    hasPermission,
    staffMembers,
    pendingCount,
    adminUsers,
    adCampaigns,
    platformConfig,
    fetchAdminHealth,
  } = useStudio();
  const { logout, toastMessage, dismissToast } = useMusic();

  const [section, setSection] = useState<AdminSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<AdminHealthSnapshot | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [promotePrefill, setPromotePrefill] = useState<{
    trackId: string;
    title: string;
    coverUrl: string;
  } | null>(null);

  const loadHealth = useCallback(async () => {
    setLoadingHealth(true);
    const res = await fetchAdminHealth();
    setLoadingHealth(false);
    if (res.ok && res.data) setHealth(res.data);
  }, [fetchAdminHealth]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const activeCampaignCount = adCampaigns.filter((c) => c.status === 'active').length;

  const navItems = useMemo(() => {
    const all: Array<{
      id: AdminSectionId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      allowed: boolean;
    }> = [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, allowed: hasPermission('viewOverview') },
      {
        id: 'moderation',
        label: 'Moderation',
        icon: ShieldCheck,
        badge: pendingCount || undefined,
        allowed: hasPermission('moderateTracks'),
      },
      { id: 'catalog', label: 'Live Catalog', icon: FolderKanban, allowed: hasPermission('moderateTracks') },
      { id: 'upload', label: 'Direct Upload', icon: Upload, allowed: hasPermission('uploadTracks') },
      {
        id: 'users',
        label: 'Users',
        icon: Users,
        badge: adminUsers.length || undefined,
        allowed: hasPermission('manageUsers'),
      },
      {
        id: 'team',
        label: 'Team & Roles',
        icon: UserCog,
        badge: staffMembers.filter((m) => m.active).length + 1,
        allowed: hasPermission('manageStaff'),
      },
      {
        id: 'ads',
        label: 'Ads Manager',
        icon: Megaphone,
        badge: activeCampaignCount || undefined,
        allowed: hasPermission('manageAds'),
      },
      { id: 'charts', label: 'Charts & Hype', icon: Radio, allowed: hasPermission('manageCharts') },
      {
        id: 'operations',
        label: 'Operations',
        icon: Settings2,
        allowed:
          hasPermission('manageFlags') ||
          hasPermission('manageAnnouncements') ||
          hasPermission('viewAuditLogs'),
      },
    ];
    return all.filter((item) => item.allowed);
  }, [hasPermission, pendingCount, adminUsers.length, staffMembers, activeCampaignCount]);

  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((item) => item.id === section)) {
      setSection(navItems[0].id);
    }
  }, [navItems, section]);

  const roleMeta = staffRole ? STAFF_ROLE_META[staffRole] : STAFF_ROLE_META.staff;

  const handleSelectSection = (next: AdminSectionId) => {
    if (!navItems.some((item) => item.id === next)) return;
    setSection(next);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-white/[0.07]">
        <div className="font-display text-lg font-bold tracking-tight text-white">
          ZUNELORA
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="text-[11px] text-[#9E9EA9]">Command Center</span>
          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${roleMeta.badgeClass}`}>
            {roleMeta.label}
          </span>
        </div>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#FF3358] text-white'
                  : 'text-[#A8A8B3] hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded ${
                    active ? 'bg-black/25 text-white' : 'bg-white/[0.08] text-[#D4D4DC]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/[0.07] space-y-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {fbUser?.photoURL ? (
            <img
              src={fbUser.photoURL}
              alt="Admin profile"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-white/[0.12] shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#1C1C26] flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {roleMeta.label[0]}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-white truncate">
              {fbUser?.displayName || roleMeta.label}
            </div>
            <div className="text-[11px] text-[#8E8E9A] truncate">{fbUser?.email || ''}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#D4D4DC] hover:text-white flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[#07070A] text-[#F5F4F0] overflow-hidden">
      {/* Isolated ad/popup preview hosts (preview mode only — never triggers real listener playback) */}
      <AdBreakOverlay />
      <PromoPopupModal />

      {/* Toast notifications */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={dismissToast}
            className="fixed bottom-5 right-5 z-[95] bg-[#14141C] border border-white/[0.15] text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-2xl cursor-pointer max-w-sm truncate"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-[#0B0B10] border-r border-white/[0.07]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-[70] bg-black/70 lg:hidden"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={SPRING_SNAPPY}
              className="fixed inset-y-0 left-0 z-[80] w-64 bg-[#0B0B10] border-r border-white/[0.08] lg:hidden"
            >
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/[0.06] text-white"
              >
                <X className="w-4 h-4" />
              </button>
              {renderSidebarContent()}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="h-14 shrink-0 px-4 sm:px-6 lg:px-8 border-b border-white/[0.07] bg-[#09090D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-lg bg-white/[0.05] text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium text-[#8E8E9A] truncate">
              {roleMeta.label} <span className="mx-1.5">/</span>
              <span className="text-white font-semibold">{SECTION_META[section].label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#8E8E9A] whitespace-nowrap">
              {platformConfig.maintenanceMode
                ? 'Maintenance ON'
                : platformConfig.adsEnabled
                ? 'Ads Live'
                : 'Ads Paused'}
            </span>
            <button
              type="button"
              disabled={loadingHealth}
              onClick={() => void loadHealth()}
              aria-label="Refresh dashboard metrics"
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {hasPermission('uploadTracks') && (
              <button
                type="button"
                onClick={() => handleSelectSection('upload')}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-white tracking-tight">
                {SECTION_META[section].label}
              </h1>
              <p className="text-xs sm:text-sm text-[#9E9EA9] mt-1">
                {SECTION_META[section].subtitle}
              </p>
            </div>

            {section === 'overview' && (
              <AdminOverviewView health={health} onNavigate={handleSelectSection} />
            )}
            {(section === 'moderation' || section === 'catalog' || section === 'upload') && (
              <AdminModerationView
                mode={section}
                onPromoteTrack={(prefill) => {
                  setPromotePrefill(prefill);
                  if (hasPermission('manageAds')) setSection('ads');
                }}
              />
            )}
            {section === 'users' && hasPermission('manageUsers') && <AdminUsersView />}
            {section === 'team' && hasPermission('manageStaff') && <AdminTeamView />}
            {section === 'ads' && hasPermission('manageAds') && (
              <div className="space-y-6">
                <StudioAdsTab
                  mode="ads"
                  initialLinkedTrackId={promotePrefill?.trackId}
                  initialTitle={promotePrefill?.title}
                  initialCoverUrl={promotePrefill?.coverUrl}
                  onClearPrefill={() => setPromotePrefill(null)}
                />
                <div className="pt-4 border-t border-white/[0.07]">
                  <div className="flex items-center gap-2 mb-4 text-sm font-semibold text-white">
                    <BarChart3 className="w-4 h-4 text-[#FF3358]" />
                    <span>Campaign Performance Analytics</span>
                  </div>
                  <StudioAdsTab mode="analytics" />
                </div>
              </div>
            )}
            {section === 'charts' && hasPermission('manageCharts') && <AdminChartsOpsView />}
            {section === 'operations' && (
              <AdminOperationsView
                health={health}
                loadingHealth={loadingHealth}
                onRefreshHealth={() => void loadHealth()}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
