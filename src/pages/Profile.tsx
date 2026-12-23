import React, { useState, useRef } from 'react';
import { useMusic } from '../context/MusicContext';
import { Check, Upload, ShieldCheck, Sliders, Download, FolderUp, Wifi, Cloud, RefreshCw, Loader2, HelpCircle } from 'lucide-react';
import { PRESET_AVATARS } from '../data/mockMusic';
import { CoverArt } from '../components/CoverArt';
import { TasteEditorModal } from '../components/TasteEditorModal';
import { WeeklyReportCard } from '../components/WeeklyReportCard';
import { validateProfileUpdate } from '../utils/musicLogic';

export const Profile: React.FC = () => {
  const {
    user,
    updateProfile,
    tracks,
    playlists,
    isDataSaver,
    toggleDataSaver,
    exportAccountBackup,
    importAccountBackup,
    uiLang,
    firebaseUid,
    isSyncingCloud,
    cloudLastSyncedAt,
    cloudSyncError,
    signInWithGoogle,
    syncToCloud,
    setActiveTab,
    setIsGuideOpen,
  } = useMusic();
  const isBn = uiLang === 'bn';
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [successMsg, setSuccessMsg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [backupBanner, setBackupBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) return null;

  const likedCount = tracks.filter((t) => t.isLiked).length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('Please choose an image smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const check = validateProfileUpdate(displayName, username);
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid profile fields.');
      return;
    }
    updateProfile({
      displayName: displayName.trim(),
      username: username.trim().replace(/^@/, ''),
      bio: bio.trim(),
      avatarUrl: avatarUrl.trim() || user.avatarUrl,
    });
    setSuccessMsg(true);
    setTimeout(() => setSuccessMsg(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-36">
      <TasteEditorModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />

      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F4F0]">Profile &amp; Listening Report</h1>
        <p className="text-xs md:text-sm text-[#9E9EA9] mt-1">
          Review your Weekly Report, tune music preferences, and update your profile details
        </p>
      </div>

      {/* Full Weekly / 30-Day / Year Listening Report */}
      <WeeklyReportCard />

      {/* Music Taste Summary Card */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h2 className="font-display text-base font-bold text-white">Your Personalized Taste</h2>
          <p className="text-xs text-[#A8A8B3]">
            Categories: {(user.favoriteGenres || []).join(' · ') || 'None selected'}
          </p>
          <p className="text-xs text-[#9E9EA9]">
            Creators: {(user.favoriteCreators || []).join(' · ') || 'None selected'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsTasteModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-[#FF3358]" />
          <span>Edit Categories &amp; Creators</span>
        </button>
      </section>

      {/* Quick Access: Creator Upload Studio & Guide (especially handy on mobile 5-tab nav) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('studio')}
          className="bg-[#121217] hover:bg-[#171720] border border-white/[0.08] rounded-2xl p-4 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
            <Upload className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {isBn ? 'ক্রিয়েটর স্টুডিও (গান আপলোড)' : 'Creator Studio & Uploads'}
            </div>
            <div className="text-xs text-[#9E9EA9] truncate">
              {isBn ? 'অডিও বা ভিডিও রিলিজ জমা দিন' : 'Submit audio or video releases'}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setIsGuideOpen(true)}
          className="bg-[#121217] hover:bg-[#171720] border border-white/[0.08] rounded-2xl p-4 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-[#FF6B84] shrink-0">
            <HelpCircle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {isBn ? 'সহজ ব্যবহার গাইড' : '1-Minute App Guide'}
            </div>
            <div className="text-xs text-[#9E9EA9] truncate">
              {isBn ? 'সব ফিচার দ্রুত বুঝে নিন' : 'Learn tips, shortcuts & features'}
            </div>
          </div>
        </button>
      </section>

      {/* Cross-Device Firebase Cloud Sync Card */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Cloud className={`w-4 h-4 ${firebaseUid ? 'text-[#34D399]' : 'text-[#FF3358]'}`} />
            <h2 className="font-display text-base font-bold text-white">
              {isBn ? 'ক্লাউড অ্যাকাউন্ট সিঙ্ক (Cross-Device Sync)' : 'Cloud Account Sync'}
            </h2>
            {firebaseUid && (
              <span className="px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/35 text-[10px] font-bold text-[#34D399]">
                {isBn ? 'সংযুক্ত' : 'Connected'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#9E9EA9]">
            {firebaseUid
              ? cloudLastSyncedAt
                ? isBn
                  ? `সর্বশেষ ক্লাউড সিঙ্ক: ${new Date(cloudLastSyncedAt).toLocaleTimeString()}`
                  : `Synced to Cloud · Last updated ${new Date(cloudLastSyncedAt).toLocaleTimeString()}`
                : isBn
                ? 'আপনার লাইব্রেরি, প্লেলিস্ট ও প্রোফাইল ক্লাউডে সংযুক্ত আছে।'
                : 'Your library, playlists, and profile are connected to Cloud Sync.'
              : isBn
              ? 'Google দিয়ে লগইন করলে আপনার প্লেলিস্ট, প্রিয় গান ও হিস্ট্রি অন্য ডিভাইসেও অটো-সিঙ্ক থাকবে।'
              : 'Connect Google Cloud Sync to keep your playlists, liked songs, and taste synced across devices.'}
          </p>
          {cloudSyncError && (
            <p className="text-xs text-[#FF8599] pt-1">{cloudSyncError}</p>
          )}
        </div>

        <div className="shrink-0">
          {firebaseUid ? (
            <button
              type="button"
              onClick={() => void syncToCloud()}
              disabled={isSyncingCloud}
              className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isSyncingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3358]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#34D399]" />
              )}
              <span>{isSyncingCloud ? (isBn ? 'সিঙ্ক হচ্ছে...' : 'Syncing...') : isBn ? 'এখনই সিঙ্ক করুন' : 'Sync Now'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={googleConnecting}
              onClick={async () => {
                setErrorMsg(null);
                setGoogleConnecting(true);
                const res = await signInWithGoogle();
                setGoogleConnecting(false);
                if (!res.ok && res.error) setErrorMsg(res.error);
              }}
              className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {googleConnecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>
                {googleConnecting
                  ? isBn
                    ? 'সংযুক্ত হচ্ছে...'
                    : 'Connecting...'
                  : isBn
                  ? 'Google Cloud সিঙ্ক চালু করুন'
                  : 'Connect Google Cloud Sync'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Data Saver & Library Backup / Restore */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.07]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-[#FF3358]" />
              <h2 className="font-display text-base font-bold text-white">
                {isBn ? 'ডেটা সেভার মোড (Data Saver)' : 'Playback Data Saver Mode'}
              </h2>
            </div>
            <p className="text-xs text-[#9E9EA9]">
              {isBn
                ? 'অন থাকলে ব্যাকগ্রাউন্ডে পরের গান প্রি-লোড বন্ধ থাকে—মোবাইল ডেটা সাশ্রয় হয়।'
                : 'Skips automatic next-track preloading to save mobile bandwidth on slower networks.'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleDataSaver}
            aria-pressed={isDataSaver}
            className={`px-4 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isDataSaver
                ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#34D399]'
                : 'bg-white/[0.06] border-white/[0.1] text-[#D4D4DC] hover:text-white'
            }`}
          >
            {isDataSaver
              ? isBn
                ? 'Data Saver চালু আছে'
                : 'Data Saver On'
              : isBn
              ? 'Data Saver বন্ধ আছে'
              : 'Data Saver Off'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white">
              {isBn ? 'অ্যাকাউন্ট ও লাইব্রেরি ব্যাকআপ (.json)' : 'Library & Account Backup (.json)'}
            </h3>
            <p className="text-xs text-[#9E9EA9]">
              {isBn
                ? 'আপনার লাইক করা গান, সব প্লেলিস্ট, প্রোফাইল ও শোনার ইতিহাস ফাইল হিসেবে সেভ বা রিস্টোর করুন।'
                : 'Export or restore your liked songs, playlists, taste choices, and listening history anytime.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const json = exportAccountBackup();
                const blob = new Blob([json], { type: 'application/json' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `ZUNELORA_Backup_${user.username}.json`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
                setBackupBanner({
                  ok: true,
                  text: isBn ? 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে!' : 'Backup JSON file downloaded!',
                });
              }}
              className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'ব্যাকআপ ডাউনলোড' : 'Download Backup'}</span>
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Import backup JSON file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const text = typeof reader.result === 'string' ? reader.result : '';
                  const res = importAccountBackup(text);
                  if (res.ok) {
                    setBackupBanner({ ok: true, text: res.summary || 'Library restored!' });
                  } else {
                    setBackupBanner({ ok: false, text: res.error || 'Could not restore backup.' });
                  }
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/35 text-xs font-semibold text-[#FF8599] flex items-center gap-1.5 cursor-pointer"
            >
              <FolderUp className="w-3.5 h-3.5" />
              <span>{isBn ? 'ফাইল রিস্টোর' : 'Restore Backup'}</span>
            </button>
          </div>
        </div>

        {backupBanner && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold border ${
              backupBanner.ok
                ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]'
                : 'bg-[#FF3358]/10 border-[#FF3358]/30 text-[#FF8599]'
            }`}
          >
            {backupBanner.text}
          </div>
        )}
      </section>

      {successMsg && (
        <div className="bg-[#10B981]/10 border border-[#10B981]/30 text-[#34D399] p-3.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
          <Check className="w-4 h-4 shrink-0" />
          <span>Profile updated successfully.</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-[#FF3358]/10 border border-[#FF3358]/30 text-[#FF6B84] p-3.5 rounded-xl text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-[#121217] border border-white/[0.08] rounded-2xl p-6 md:p-8 space-y-6"
      >
        <div className="flex flex-col sm:flex-row items-center gap-5 pb-6 border-b border-white/[0.08]">
          <div className="relative shrink-0">
            <CoverArt
              src={avatarUrl || user.avatarUrl}
              alt={displayName || user.displayName}
              className="w-24 h-24 rounded-2xl object-cover border border-white/[0.12]"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <h2 className="font-display text-xl font-bold text-white truncate">{user.displayName}</h2>
              {user.isVerified && <ShieldCheck className="w-4 h-4 text-[#FF3358] shrink-0" />}
            </div>
            <p className="text-xs text-[#9E9EA9]">
              @{user.username} · {user.email}
            </p>
            <p className="text-xs text-[#73737E] tabular-nums">
              {likedCount} liked songs · {playlists.length} playlists
            </p>
            <div className="pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload profile picture file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-[#F5F4F0] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#FF3358]" />
                <span>Upload Photo</span>
              </button>
            </div>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#C5C5CE] mb-2">Studio avatars</span>
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {PRESET_AVATARS.map((url, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setAvatarUrl(url)}
                aria-label={`Select studio avatar ${i + 1}`}
                className={`w-12 h-12 rounded-xl overflow-hidden border-2 transition-transform shrink-0 cursor-pointer ${
                  avatarUrl === url ? 'border-[#FF3358] scale-105' : 'border-transparent opacity-75 hover:opacity-100'
                }`}
              >
                <CoverArt src={url} alt={`Studio avatar ${i + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="profile-display-name" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              Display name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div>
            <label htmlFor="profile-username" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              Username
            </label>
            <input
              id="profile-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div>
            <label htmlFor="profile-avatar-url" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              Profile picture URL
            </label>
            <input
              id="profile-avatar-url"
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="/src/assets/images/..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div>
            <label htmlFor="profile-bio" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold py-3 rounded-xl transition-colors text-sm cursor-pointer"
        >
          Save Profile
        </button>
      </form>
    </div>
  );
};

