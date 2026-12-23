import React, { useEffect, useMemo, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import {
  Disc3,
  Mail,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Check,
  Search,
  Sparkles,
  Headphones,
  HardDrive,
  Loader2,
  X,
  Cloud,
} from 'lucide-react';
import { CREATORS_DIRECTORY, MUSIC_CATEGORIES } from '../data/tasteCatalog';
import { CreatorOption } from '../types';
import {
  filterCreatorsDirectory,
  getCircadianState,
  validatePasswordStrength,
  validateSignUpStep1,
} from '../utils/musicLogic';
import { HERO_BANNER_IMAGE } from '../data/mockMusic';
import { CoverArt } from './CoverArt';
import { ArtistPortrait } from './ArtistPortrait';
import { LanguagePicker } from './LanguagePicker';

export const AuthModal: React.FC = () => {
  const { user, signIn, signUp, continueAsGuest, signInWithGoogle, uiLang, savedDeviceProfiles } = useMusic();

  const isBn = uiLang === 'bn';
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const circadian = useMemo(() => getCircadianState(), []);

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Sign Up Step 1 fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usernameEdited, setUsernameEdited] = useState(false);

  // Sign Up Step 2 & 3 taste gathering
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedCreators, setSelectedCreators] = useState<string[]>([]);
  const [creatorQuery, setCreatorQuery] = useState('');
  const [liveCreators, setLiveCreators] = useState<CreatorOption[]>([]);
  const [isSearchingCreators, setIsSearchingCreators] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if (!res.ok) {
      setFormError(res.error || 'Could not sign in with Google.');
    }
  };

  // Auto-suggest clean @username from displayName until user edits it manually
  useEffect(() => {
    if (usernameEdited) return;
    const suggested = displayName
      .toLowerCase()
      .replace(/[^a-z0-9_.-]+/g, '')
      .slice(0, 20);
    setUsername(suggested);
  }, [displayName, usernameEdited]);

  // Debounced live creator search across global catalogs when user searches in Step 3
  useEffect(() => {
    const clean = creatorQuery.trim();
    if (mode !== 'signup' || step !== 3 || clean.length < 2) {
      setLiveCreators([]);
      setIsSearchingCreators(false);
      return;
    }

    let cancelled = false;
    setIsSearchingCreators(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/music/creators?q=${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (!cancelled && res.ok && Array.isArray(data.creators)) {
          setLiveCreators(data.creators);
        }
      } catch {
        if (!cancelled) setLiveCreators([]);
      } finally {
        if (!cancelled) setIsSearchingCreators(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [creatorQuery, mode, step]);

  const combinedCreators = useMemo(() => {
    const base = filterCreatorsDirectory(CREATORS_DIRECTORY, creatorQuery, selectedCategories);
    if (liveCreators.length === 0) return base;
    const seen = new Set(base.map((c) => c.name.toLowerCase()));
    const extra = liveCreators.filter((c) => !seen.has(c.name.toLowerCase()));
    return [...base, ...extra];
  }, [creatorQuery, selectedCategories, liveCreators]);

  if (user) return null;

  const passwordStrength = validatePasswordStrength(password);

  const handleModeSwitch = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setStep(1);
    setFormError(null);
  };

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = signIn(loginEmail, loginPassword);
    if (!res.ok) {
      setFormError(res.error || 'Could not sign in.');
    }
  };

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const handleClean = username.trim().replace(/^@/, '') || displayName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const validation = validateSignUpStep1(displayName, handleClean, email, password);
    if (!validation.valid) {
      setFormError(validation.error || 'Please check your account details.');
      return;
    }
    setUsername(handleClean);
    setStep(2);
  };

  const toggleCategory = (label: string) => {
    setFormError(null);
    setSelectedCategories((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const toggleCreator = (name: string) => {
    setFormError(null);
    setSelectedCreators((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleStep2Next = () => {
    setFormError(null);
    if (selectedCategories.length === 0) {
      setSelectedCategories(['Bangla Rock & Band', 'Global Pop & R&B']);
    }
    setStep(3);
  };

  const handleQuickFinishSignUp = () => {
    setFormError(null);
    const genresToUse =
      selectedCategories.length > 0
        ? selectedCategories
        : ['Bangla Rock & Band', 'Global Pop & R&B'];
    const creatorsToUse =
      selectedCreators.length > 0
        ? selectedCreators
        : ['Artcell', 'Arijit Singh', 'The Weeknd'];
    const res = signUp({
      email: email.trim(),
      password,
      username: username.trim().replace(/^@/, ''),
      displayName: displayName.trim(),
      favoriteGenres: genresToUse,
      favoriteCreators: creatorsToUse,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not complete registration.');
    }
  };

  const handleCompleteSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const genresToUse =
      selectedCategories.length > 0
        ? selectedCategories
        : ['Bangla Rock & Band', 'Global Pop & R&B'];
    const creatorsToUse =
      selectedCreators.length > 0
        ? selectedCreators
        : ['Artcell', 'Arijit Singh', 'The Weeknd'];

    const res = signUp({
      email: email.trim(),
      password,
      username: username.trim().replace(/^@/, ''),
      displayName: displayName.trim(),
      favoriteGenres: genresToUse,
      favoriteCreators: creatorsToUse,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not complete registration.');
    }
  };

  const cleanPreviewHandle = (username || displayName || 'listener')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '') || 'listener';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070709]/96 backdrop-blur-xl overflow-y-auto px-3 py-4 sm:px-6 sm:py-8 flex items-start md:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-5xl bg-[#111116] border border-white/[0.1] rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden text-[#F5F4F0] grid grid-cols-1 lg:grid-cols-12 items-stretch my-auto">
        {/* Left Editorial Brand & Taste Calibration Showcase */}
        <div
          className="lg:col-span-5 relative bg-[#0B0B10] border-b lg:border-b-0 lg:border-r border-white/[0.08] p-4 sm:p-7 lg:p-8 flex flex-col justify-between gap-4 sm:gap-6"
          style={{ backgroundImage: circadian.glowGradient }}
        >
          <div className="relative z-10 space-y-3 sm:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FF3358] flex items-center justify-center text-white shrink-0 shadow-[0_0_24px_rgba(255,51,88,0.4)]">
                  <Disc3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="auth-modal-title" className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
                    ZUNELORA
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#9E9EA9]">
                    Beyond the Sound.
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <LanguagePicker compact />
              </div>
            </div>

            {mode === 'signin' ? (
              <div className="space-y-2.5 sm:space-y-3 pt-1 sm:pt-2">
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] text-[#FF6B84] uppercase">
                  MUSIC • DISCOVERY • EXPERIENCE
                </p>
                <h1 className="font-display text-xl sm:text-3xl font-bold text-white leading-tight [text-wrap:balance]">
                  More than a place to listen. A place to feel.
                </h1>
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] text-[#9E9EA9] uppercase">
                  PREMIUM GLOBAL MUSIC EXPERIENCE
                </p>
                <p className="hidden sm:block text-xs sm:text-sm text-[#A8A8B3] leading-relaxed">
                  {isBn
                    ? 'আগে কখনো অ্যাপ ব্যবহার না করলেও চিন্তা নেই—লগইন করুন, নতুন অ্যাকাউন্ট খুলুন অথবা নিচের "এক ক্লিকেই গান শুনুন" বাটনে চেপে এখনই শুরু করুন।'
                    : `${circadian.moodSubtitle} Stream full songs worldwide, blend soothing rain or vinyl warmth, or recover forgotten tracks by memory.`}
                </p>
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3 pt-1 sm:pt-2">
                <div className="text-xs font-semibold text-[#FF3358] tabular-nums">
                  {isBn ? `ধাপ ${step} / ৩ · সহজ অ্যাকাউন্ট তৈরি` : `Step ${step} of 3 · Sound Fingerprint`}
                </div>
                <h1 className="font-display text-xl sm:text-3xl font-bold text-white leading-tight">
                  {isBn
                    ? step === 1
                      ? 'আপনার নাম ও পাসওয়ার্ড দিয়ে শুরু করুন।'
                      : step === 2
                      ? 'কোন ধরনের গান শুনতে ভালো লাগে?'
                      : 'পছন্দের দু-একজন শিল্পী বেছে নিন।'
                    : step === 1
                    ? 'Claim your private listening room.'
                    : step === 2
                    ? 'Tune the atmosphere of your Home.'
                    : 'Bring your favorite voices with you.'}
                </h1>
                <p className="hidden sm:block text-xs sm:text-sm text-[#A8A8B3] leading-relaxed">
                  {isBn
                    ? step === 1
                      ? 'মাত্র ২০ সেকেন্ড লাগবে—আপনার প্রিয় গান ও প্লেলিস্ট সবসময় সেভ থাকবে।'
                      : step === 2
                      ? 'ইচ্ছে হলে পছন্দের ধরন ট্যাপ করুন, অথবা সরাসরি "পরের ধাপ" বাটনে চাপ দিন।'
                      : 'চাইলে পছন্দের শিল্পী বেছে নিন অথবা এক ক্লিকেই হোমে চলে যান।'
                    : step === 1
                    ? 'Takes less than 20 seconds—your streak, listening report, offline songs, and playlists stay saved for you.'
                    : step === 2
                    ? 'Pick what moves you right now. Your opening stage adapts live to every mood you choose.'
                    : 'Choose artists you love below—every song unlocks full audio, music video, and zero-gap radio.'}
                </p>
              </div>
            )}

            {/* Dynamic Live Calibration Preview during Sign Up */}
            {mode === 'signup' && (
              <div className="rounded-xl bg-[#15151C]/90 border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white truncate">
                    {displayName.trim() || 'Your Sound Identity'}
                  </span>
                  <span className="text-[#9E9EA9] font-mono text-[11px] truncate">
                    @{cleanPreviewHandle}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs text-[#A8A8B3]">
                  <div className="flex items-center justify-between">
                    <span>Sound Archetype</span>
                    <span className="text-[11px] font-semibold text-[#FF6B84]">
                      {selectedCategories.length === 0
                        ? 'Warm Explorer'
                        : selectedCategories.some((c) => c.includes('Bangla'))
                        ? 'Bangla Soul & Melody Keeper'
                        : selectedCategories.some((c) => c.includes('Lo-Fi'))
                        ? 'Midnight Flow Seeker'
                        : 'Global Sound Curator'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Selected categories</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {selectedCategories.length}
                    </span>
                  </div>
                  {selectedCategories.length > 0 && (
                    <div className="text-[11px] text-[#C5C5CE] truncate">
                      {selectedCategories.slice(0, 3).join(' · ')}
                      {selectedCategories.length > 3 ? ` +${selectedCategories.length - 3}` : ''}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span>Followed creators</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {selectedCreators.length}
                    </span>
                  </div>
                  {selectedCreators.length > 0 && (
                    <div className="text-[11px] text-[#FF6B84] truncate">
                      {selectedCreators.slice(0, 3).join(' · ')}
                      {selectedCreators.length > 3 ? ` +${selectedCreators.length - 3}` : ''}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Studio Visual Card + Core Feature Pillars (Desktop/Large Showcase) */}
          <div className="hidden lg:block space-y-4 relative z-10">
            <div className="relative h-36 rounded-2xl overflow-hidden border border-white/[0.08]">
              <CoverArt
                src={HERO_BANNER_IMAGE}
                alt="ZUNELORA live studio stage"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B10] via-[#0B0B10]/30 to-transparent" />
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-[11px] text-[#B5B5C0]">
              <div className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-2.5 space-y-1">
                <Headphones className="w-3.5 h-3.5 text-[#FF3358]" />
                <div className="font-semibold text-white">Full Tracks</div>
                <div className="text-[10px] text-[#8A8A96]">Audio &amp; Video</div>
              </div>
              <div className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-2.5 space-y-1">
                <Sparkles className="w-3.5 h-3.5 text-[#FF3358]" />
                <div className="font-semibold text-white">Memory Search</div>
                <div className="text-[10px] text-[#8A8A96]">Find by feeling</div>
              </div>
              <div className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-2.5 space-y-1">
                <HardDrive className="w-3.5 h-3.5 text-[#FF3358]" />
                <div className="font-semibold text-white">Offline Vault</div>
                <div className="text-[10px] text-[#8A8A96]">Save in app</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Interactive Auth & Guided Onboarding Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Mode Segmented Toggle: Sign In | Create Account */}
            <div className="flex items-center gap-1 p-1 bg-[#181820] border border-white/[0.08] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => handleModeSwitch('signin')}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-[#9E9EA9] hover:text-white'
                }`}
              >
                {isBn ? 'লগইন করুন (আগে অ্যাকাউন্ট থাকলে)' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('signup')}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#FF3358] text-white shadow-sm'
                    : 'text-[#9E9EA9] hover:text-white'
                }`}
              >
                {isBn ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create Account'}
              </button>
            </div>

            {/* Progress Bar for Sign Up Flow */}
            {mode === 'signup' && (
              <div className="mb-6 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { num: 1, title: 'Account' },
                    { num: 2, title: 'Categories' },
                    { num: 3, title: 'Creators' },
                  ].map((s) => {
                    const active = step === s.num;
                    const done = step > s.num;
                    return (
                      <div key={s.num} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            done || active ? 'bg-[#FF3358]' : 'bg-white/[0.08]'
                          }`}
                        />
                        <div
                          className={`text-[11px] font-medium truncate ${
                            active ? 'text-white' : done ? 'text-[#C5C5CE]' : 'text-[#6B6B76]'
                          }`}
                        >
                          {s.num}. {s.title}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="mb-5 px-3.5 py-2.5 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/35 text-[#FF8599] text-xs font-medium"
              >
                {formError}
              </div>
            )}

            {/* SIGN IN FORM */}
            {mode === 'signin' && (
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                {/* 1-Tap Device Saved Account Prefill for returning beginners */}
                {savedDeviceProfiles.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#16161E] border border-white/[0.08] space-y-2">
                    <div className="text-[11px] font-medium text-[#A8A8B3]">
                      {isBn
                        ? 'এই ফোনে সেভ থাকা অ্যাকাউন্ট — ট্যাপ করে ইমেইল বসান:'
                        : 'Saved on this device — tap to fill your email:'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {savedDeviceProfiles.slice(0, 3).map((prof) => (
                        <button
                          key={prof.email}
                          type="button"
                          onClick={() => {
                            setLoginEmail(prof.email);
                            setFormError(null);
                          }}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0A0A0D] hover:bg-white/[0.08] border border-white/[0.1] text-xs text-white cursor-pointer"
                        >
                          <CoverArt
                            src={prof.avatarUrl}
                            alt={prof.displayName}
                            className="w-5 h-5 rounded object-cover"
                          />
                          <span className="font-medium truncate max-w-[140px]">{prof.displayName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="signin-email" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                    {isBn ? 'আপনার ইমেইল (Email)' : 'Email address'}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                    <input
                      id="signin-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="signin-password" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                    {isBn ? 'গোপন পাসওয়ার্ড (Password)' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                    <input
                      id="signin-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={isBn ? 'আপনার পাসওয়ার্ড লিখুন' : 'Enter your password'}
                      className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-16 py-3 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((s) => !s)}
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-[11px] font-medium text-[#9E9EA9] hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isBn ? (showLoginPassword ? 'লুকান' : 'দেখুন') : showLoginPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer mt-2"
                >
                  <span>{isBn ? 'লগইন করে গান শুরু করুন' : 'Sign In & Open My Stage'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="relative py-2 flex items-center justify-center">
                  <div className="absolute inset-x-0 h-px bg-white/[0.08]" />
                  <span className="relative bg-[#111116] px-3 text-[11px] text-[#73737E]">
                    {isBn ? 'অথবা অ্যাকাউন্ট ছাড়াই সরাসরি শুনুন' : 'or listen right away'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={googleLoading}
                    className="w-full bg-white text-[#111116] hover:bg-[#EAEAEF] font-semibold py-3 px-3 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#FF3358]" />
                    ) : (
                      <Cloud className="w-4 h-4 text-[#FF3358]" />
                    )}
                    <span>
                      {isBn ? 'Google Cloud দিয়ে চালু করুন' : 'Google Cloud Sync'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => continueAsGuest()}
                    className="w-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-[#F5F4F0] font-semibold py-3 px-3 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer"
                  >
                    <Headphones className="w-4 h-4 text-[#FF3358]" />
                    <span>
                      {isBn ? '১ ক্লিকে গেস্ট মোডে শুনুন' : 'Listen as Guest Now'}
                    </span>
                  </button>
                </div>

                <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9EA9]">
                  <span>
                    {isBn
                      ? 'প্রথমবার এসেছেন? নিজের প্লেলিস্ট সেভ করতে চাইলে:'
                      : 'Want to save your streak & weekly report?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('signup')}
                    className="text-[#FF3358] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {isBn ? 'সহজে নতুন অ্যাকাউন্ট খুলুন →' : 'Create personalized account →'}
                  </button>
                </div>
              </form>
            )}

            {/* SIGN UP STEP 1: ACCOUNT CREDENTIALS */}
            {mode === 'signup' && step === 1 && (
              <form onSubmit={handleStep1Next} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="signup-display-name" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                      {isBn ? 'আপনার নাম (Full Name)' : 'Your Name'}
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                      <input
                        id="signup-display-name"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={isBn ? 'যেমন: নাদিয়া ইসলাম' : 'e.g. Nadia Islam'}
                        className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-username" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                      {isBn ? 'ইউজারনেম (নিজে থেকেই তৈরি হবে)' : 'Username (auto-filled)'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-[#73737E] font-mono">
                        @
                      </span>
                      <input
                        id="signup-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => {
                          setUsernameEdited(true);
                          setUsername(e.target.value);
                        }}
                        placeholder="nadia_music"
                        className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-8 pr-4 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-email" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                    {isBn ? 'আপনার ইমেইল (Email)' : 'Email address'}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="signup-password" className="block text-xs font-medium text-[#C5C5CE]">
                      {isBn ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন' : 'Password (min 6 characters)'}
                    </label>
                    {password && (
                      <span
                        className={`text-[11px] font-medium ${
                          passwordStrength.score === 3
                            ? 'text-[#34D399]'
                            : passwordStrength.score === 2
                            ? 'text-[#FBBF24]'
                            : 'text-[#FF6B84]'
                        }`}
                      >
                        {passwordStrength.label}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isBn ? 'যেমন: 123456 বা যেকোনো ৬ অক্ষর' : 'At least 6 characters'}
                      className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-16 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-[11px] font-medium text-[#9E9EA9] hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isBn ? (showPassword ? 'লুকান' : 'দেখুন') : showPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer mt-2"
                >
                  <span>{isBn ? 'এগিয়ে যান: গানের ধরন পছন্দ করুন' : 'Continue: Pick Music Categories'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* SIGN UP STEP 2: MUSIC CATEGORIES SELECTION */}
            {mode === 'signup' && step === 2 && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Which categories do you enjoy listening to?
                    </h3>
                    <p className="text-xs text-[#9E9EA9]">
                      Pick 1 or more categories — or choose a quick taste pack below.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#FF3358] font-semibold">
                    {selectedCategories.length} selected
                  </span>
                </div>

                {/* 1-Tap Taste Starter Packs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCategories(['Bangla Rock & Band', 'Bangla Romantic & Adhunik', 'Coke Studio & Folk Fusion'])
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-[#D4D4DC] cursor-pointer"
                  >
                    + Bangla Favorites
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCategories(['Lo-Fi & Night Chill', 'Indie & Acoustic', 'Jazz & Neo-Soul'])
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-[#D4D4DC] cursor-pointer"
                  >
                    + Late Night Study
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCategories(['Global Pop & R&B', 'Bollywood & Sufi', 'Electronic & Synthwave'])
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-[#D4D4DC] cursor-pointer"
                  >
                    + Global Hits Mix
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {MUSIC_CATEGORIES.map((cat) => {
                    const active = selectedCategories.includes(cat.label);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCategory(cat.label)}
                        className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                          active
                            ? 'bg-[#FF3358]/14 border-[#FF3358] text-white'
                            : 'bg-[#0A0A0D] hover:bg-[#171720] border-white/[0.08] text-[#D4D4DC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold truncate">{cat.label}</div>
                          <div className="text-[11px] text-[#8E8E9B] mt-0.5 line-clamp-1">{cat.subtitle}</div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                            active
                              ? 'bg-[#FF3358] border-[#FF3358] text-white'
                              : 'border-white/[0.18] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setStep(1);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-[#C5C5CE] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isBn ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                    <button
                      type="button"
                      onClick={handleQuickFinishSignUp}
                      className="px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-[#D4D4DC] cursor-pointer whitespace-nowrap"
                    >
                      {isBn ? 'অটো-বাছাই করে শেষ করুন' : 'Skip & Auto-Pick'}
                    </button>
                    <button
                      type="button"
                      onClick={handleStep2Next}
                      className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2.5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{isBn ? 'পরের ধাপ' : 'Next'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SIGN UP STEP 3: CREATORS & ARTISTS PICKER WITH LIVE SEARCH */}
            {mode === 'signup' && step === 3 && (
              <form onSubmit={handleCompleteSignUp} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Choose your favorite creators &amp; artists
                    </h3>
                    <p className="text-xs text-[#9E9EA9]">
                      Search any artist worldwide or tap below to shape your First-Look recommendations.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#FF3358] font-semibold">
                    {selectedCreators.length} selected
                  </span>
                </div>

                {/* Live Creator Search Bar */}
                <div className="relative">
                  <label htmlFor="creator-directory-search" className="sr-only">
                    Search music creators and artists
                  </label>
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                  <input
                    id="creator-directory-search"
                    type="search"
                    value={creatorQuery}
                    onChange={(e) => setCreatorQuery(e.target.value)}
                    placeholder="Search any creator (e.g. Artcell, Arijit Singh, Coldplay, Shunno)..."
                    className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                  />
                  {isSearchingCreators && (
                    <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[#FF3358]" />
                  )}
                </div>

                {/* Selected Creators Strip */}
                {selectedCreators.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedCreators.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleCreator(name)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF3358] text-white text-xs font-medium hover:bg-[#E6294B] cursor-pointer"
                      >
                        <span>{name}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Creators Directory Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
                  {combinedCreators.length === 0 ? (
                    <div className="col-span-full py-8 text-center text-xs text-[#8E8E9B]">
                      {isSearchingCreators
                        ? 'Searching global artists...'
                        : 'No creators matched. Try another artist name.'}
                    </div>
                  ) : (
                    combinedCreators.map((cr) => {
                      const active = selectedCreators.includes(cr.name);
                      return (
                        <button
                          key={cr.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleCreator(cr.name)}
                          className={`text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                            active
                              ? 'bg-[#FF3358]/14 border-[#FF3358] text-white'
                              : 'bg-[#0A0A0D] hover:bg-[#171720] border-white/[0.08] text-[#D4D4DC]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ArtistPortrait
                              artistName={cr.name}
                              initialSrc={cr.avatarUrl}
                              className="w-9 h-9 rounded-lg object-cover object-top shrink-0"
                              fallbackTextClassName="text-xs"
                            />
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold truncate">{cr.name}</div>
                              <div className="text-[11px] text-[#8E8E9B] truncate">
                                {cr.genre} · {cr.region}
                              </div>
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                              active
                                ? 'bg-[#FF3358] border-[#FF3358] text-white'
                                : 'border-white/[0.18] text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setStep(2);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-[#C5C5CE] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isBn ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <button
                    type="submit"
                    className="flex-1 sm:flex-initial bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-6 py-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{isBn ? 'সম্পন্ন করুন ও গান শুনুন' : 'Finish & Start Listening'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
