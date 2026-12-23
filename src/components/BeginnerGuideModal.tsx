import React, { useState } from 'react';
import { useMusic } from '../context/MusicContext';
import {
  X,
  Play,
  Search,
  Youtube,
  Download,
  Sparkles,
  CheckCircle2,
  Headphones,
  Compass,
  Mic,
  Mic2,
  Sliders,
  Users,
  Wand2,
  Radio,
  Library,
  User,
  Home as HomeIcon,
  Keyboard,
  Smartphone,
} from 'lucide-react';
import { LanguagePicker } from './LanguagePicker';

type GuideTabId = 'nav' | 'search' | 'player' | 'social';

export const BeginnerGuideModal: React.FC = () => {
  const {
    isGuideOpen,
    setIsGuideOpen,
    uiLang,
    tracks,
    playTrack,
    setActiveTab,
    setIsJamModalOpen,
  } = useMusic();

  const [guideTab, setGuideTab] = useState<GuideTabId>('nav');

  if (!isGuideOpen) return null;

  const isBn = uiLang === 'bn';

  const tabs: Array<{ id: GuideTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'nav', label: isBn ? 'শুরু ও নেভিগেশন' : 'Start & Navigation', icon: Compass },
    { id: 'search', label: isBn ? 'ভয়েস ও সার্চ' : 'Voice & Search', icon: Mic },
    { id: 'player', label: isBn ? 'ভিডিও, কারাওকে ও সাউন্ড' : 'Video, Karaoke & EQ', icon: Sliders },
    { id: 'social', label: isBn ? 'জ্যাম পার্টি, রুটিন ও অফলাইন' : 'Jam, Routines & Offline', icon: Users },
  ];

  const navCards = isBn
    ? [
        {
          icon: HomeIcon,
          title: '১. হোম (Discover / Home)',
          desc: 'অ্যাপ খুললেই আপনার পছন্দের শিল্পী, দিনের সময় অনুযায়ী মুড ক্যাপসুল, স্মার্ট ১-ট্যাপ রুটিন এবং আগে যেখানে গান থামিয়েছিলেন সেখান থেকে আবার চালানোর (Resume) কার্ড পাবেন।',
        },
        {
          icon: Search,
          title: '২. খুঁজুন (Global Search)',
          desc: 'দুনিয়ার যেকোনো বাংলা, ইংরেজি, হিন্দি, কোরিয়ান বা যেকোনো ভাষার গান লেখা বা মুখে বলে খুঁজতে পারবেন। ভুলে যাওয়া গানও মনে করা কথা লিখে খুঁজে বের করা যায়।',
        },
        {
          icon: Compass,
          title: '৩. চার্ট (Top Charts / Explore)',
          desc: 'বাংলাদেশ, ভারত ও সারা বিশ্বে এই মুহূর্তে কোন গানগুলো সবচেয়ে বেশি চলছে তা দেখতে ও সাথে সাথে চালাতে পারবেন।',
        },
        {
          icon: Library,
          title: '৪. লাইব্রেরি, নিজস্ব অডিও ও সার্চ-ফিল্টার (Your Library)',
          desc: 'আপনার লাইক (❤️) করা সব গান, ফোন/পিসি থেকে আপলোড করা MP3/WAV অডিও ফাইল, অফলাইন সেভ করা গান, সার্চ ও জঁরা ফিল্টার এবং প্লেলিস্টের ২x২ কভার কোলাজ পোস্টার এখানে পাবেন।',
        },
        {
          icon: User,
          title: '৫. প্রোফাইল, রিসিপ্ট পোস্টার ও Cloud Sync',
          desc: 'সাপ্তাহিক চার্ট ইমেজ ও মিউজিক রিসিপ্ট কার্ড শেয়ার করুন, Daily Streak দেখুন এবং Google Cloud Sync চালু করে সব ডিভাইসে প্লেলিস্ট ও পছন্দের গান সিঙ্ক রাখুন।',
        },
        {
          icon: Sparkles,
          title: '৬. উপরের ও নিচের বার (Top Bar & Player Bar)',
          desc: 'ওপরে থাকে দ্রুত সার্চ + মাইক, "Jam Party", "সহজ গাইড" ও ভাষা বাটন। নিচের প্লেয়ার বার বাম-ডানে সোয়াইপ করে গান বদলানো যায়, উপরে সোয়াইপ করলে Cinema Stage এবং গাড়ি আইকনে Driving Mode খোলে।',
        },
      ]
    : [
        {
          icon: HomeIcon,
          title: '1. Home (Discover)',
          desc: 'Your personalized starting room: circadian mood greeting, 1-tap Mood Capsules, Smart Daily Routines, Resume Last Session bar, and handpicked recommendations.',
        },
        {
          icon: Search,
          title: '2. Global Search',
          desc: 'Find any song, artist, or album worldwide by typing, speaking with the multilingual voice mic, or describing remembered lyrics/feelings in Memory Search.',
        },
        {
          icon: Compass,
          title: '3. Top Charts (Explore)',
          desc: 'Browse trending hits across Bangladesh, global markets, and live charts filtered by source or style.',
        },
        {
          icon: Library,
          title: '4. Your Library, Local MP3 Upload & Search/Sort',
          desc: 'Upload your own MP3/WAV/M4A files, filter Liked Songs by title, genre, or hype, manage your Offline Vault, and export 2x2 Cover Collage posters.',
        },
        {
          icon: User,
          title: '5. Profile, Music Receipt & Google Cloud Sync',
          desc: 'Share weekly listening chart cards or receipt posters, track streaks, edit Tune Taste, and connect Google Cloud Sync to keep everything backed up across devices.',
        },
        {
          icon: Sparkles,
          title: '6. Top Bar, Player Bar Swipes & Driving Mode',
          desc: 'Swipe left/right on the mobile Player Bar to change songs, swipe up for Cinema Stage, or tap the Car icon for big-button Driving / Focus Mode.',
        },
      ];

  const searchCards = isBn
    ? [
        {
          icon: Mic,
          title: 'সকল ভাষার ভয়েস ও গুনগুনিয়ে গান শনাক্ত (Voice & Hum ID)',
          desc: 'Search পেজ বা ওপরের মাইকে (🎙️) চাপ দিয়ে বাংলা, ইংরেজি বা যেকোনো ভাষায় গানের নাম বলুন। অথবা Search পেজের "গুনগুনিয়ে/অডিও (Hum / Audio ID)" ট্যাবে চাপ দিয়ে গুনগুন করে গাইলে বা আশেপাশে গান চললে AI মূল গানটি শনাক্ত করে বাজাবে!',
        },
        {
          icon: Search,
          title: 'নামে সার্চ, সাম্প্রতিক সার্চ ও বানান সংশোধন',
          desc: 'গানের নাম বা শিল্পীর নাম লিখে "খুঁজুন / Search Web" চাপুন। সামান্য বানান ভুল হলেও অটো-ঠিক করে রেজাল্ট দেখাবে, আর আপনার সাম্প্রতিক সার্চগুলো দ্রুত চিপ আকারে সংরক্ষিত থাকবে।',
        },
        {
          icon: Sparkles,
          title: 'ভুলে যাওয়া গানের Memory & Feeling সার্চ',
          desc: 'গানের নাম মনে না থাকলে Search পেজে "Memory & Feeling" বাটনে চাপুন। এরপর গানটা কেমন ছিল (যেমন: "বৃষ্টি নিয়ে রোমান্টিক গান, শুরুতে ধীর গিটার বাজনা" বা মনে থাকা ২-৩টি শব্দ) লিখুন বা মাইকে বলুন—AI আসল গান খুঁজে আনবে!',
        },
        {
          icon: Radio,
          title: 'AI DJ প্লেলিস্ট তৈরি (AI DJ Curator)',
          desc: 'সাইডবার বা উপরের "AI DJ" (✨) আইকনে চাপ দিয়ে আপনার মুড লিখুন (যেমন: "রাতের জ্যামে বসে শোনার মতো শান্ত বাংলা গান")—AI সাথে সাথে ৬টি গানের একটি পূর্ণ প্লেলিস্ট বানিয়ে চালিয়ে দেবে।',
        },
      ]
    : [
        {
          icon: Mic,
          title: 'All-Language Voice & Hum / Audio Song ID',
          desc: 'Tap the Mic icon to speak song names in any language, or open "Hum / Audio ID" on Search to hum a melody or capture music playing nearby—AI identifies the track and plays it.',
        },
        {
          icon: Search,
          title: 'Smart Typo Fix & Recent Search Chips',
          desc: 'Search any artist, song, or album across live global sources. Common spelling typos auto-correct cleanly, and recent searches stay one click away as chips.',
        },
        {
          icon: Sparkles,
          title: 'Memory & Feeling Song Finder',
          desc: 'Forgot the title? Switch to Memory & Feeling, speak or type how the song opens, the emotion (rain, heartbreak, acoustic guitar), or any remembered words in Bangla, English, or Banglish.',
        },
        {
          icon: Radio,
          title: 'AI DJ Curator',
          desc: 'Tap AI DJ in the sidebar or header, describe any scene or vibe, and generate a custom playable playlist immediately.',
        },
      ];

  const playerCards = isBn
    ? [
        {
          icon: Youtube,
          title: 'Audio ↔ Video মোড ও Cinema Stage',
          desc: 'যেকোনো গানের পাশের লাল "Video" বাটনে অথবা নিচের প্লেয়ার বারের প্রসারিত করার (Expand) তীর চিহ্নে চাপ দিলে বড় পর্দার Cinema Stage খুলবে। এখান থেকেই গান থামানো ছাড়াই এক চাপে Audio এবং YouTube Video বদলাতে পারবেন। গানের শিল্পীর নামে চাপলে তার সব গান একসাথে দেখা যায়।',
        },
        {
          icon: Mic2,
          title: 'লাইভ কারাওকে লিরিক্স, অর্থ ও অনুবাদ এবং গানের রেকর্ডিং স্টুডিও',
          desc: 'Cinema Stage-এ লাইন-বাই-লাইন লিরিক্স অটো-স্ক্রল হয় এবং -0.5s / +0.5s বাটনে টাইমিং ঠিক করা যায়। "অর্থ ও অনুবাদ" চাপে গানের অর্থ ও অনুবাদ দেখুন, Vocal-Soft চালিয়ে "Karaoke Studio" থেকে নিজের গলা রেকর্ড করে .wav সেভ করুন!',
        },
        {
          icon: Sliders,
          title: '৫-ব্যান্ড EQ, Slowed + Reverb, Nightcore ও স্পিড কন্ট্রোল',
          desc: 'Cinema Stage-এ নিচে গেলে পাবেন Studio Flat/Bass Boost প্রিসেট, ৫টি স্লাইডার, Spatial Stage, এবং "Sound Vibe & Speed" (Slowed + Reverb, Nightcore এবং 0.75x–1.50x স্পিড)। নিজের আপলোড করা MP3 গানেও সব এফেক্ট কাজ করে।',
        },
        {
          icon: Play,
          title: 'স্মার্ট Queue, ৩০স রিংটোন কাটার, ড্রাইভিং মোড ও কোলাজ',
          desc: 'Cinema থেকে ৩০ সেকেন্ড রিংটোন (.wav), লাইরিক Quote Card এবং বড় বাটনের Driving Mode চালু করা যায়। প্লেলিস্ট ও প্রোফাইল থেকে ২x২ কভার কোলাজ ও মিউজিক রিসিপ্ট কার্ড ডাউনলোড বা শেয়ার করুন।',
        },
        {
          icon: Keyboard,
          title: 'কম্পিউটার কীবোর্ড শর্টকাট ও হেডফোন কন্ট্রোল',
          desc: 'Space = Play/Pause · ডান/বাম তীর (→ / ←) = ৫ সেকেন্ড সামনে বা পেছনে · L = গানটি Like করা · Esc = Cinema Stage বন্ধ করা। মোবাইলের লক-স্ক্রিন ও ব্লুটুথ হেডফোন থেকেও নিয়ন্ত্রণ কাজ করবে।',
        },
      ]
    : [
        {
          icon: Youtube,
          title: 'Seamless Audio ↔ Video Switching & Cinema Stage',
          desc: 'Tap the red Video button next to any track (or the expand arrow on the bottom player) to open Cinema Stage. Switch cleanly between Studio Audio and YouTube Music Video at the exact playback second without losing your place.',
        },
        {
          icon: Mic2,
          title: 'Live Lyrics Translator, Timing Offset & Karaoke Recording',
          desc: 'Fine-tune synced lines with -0.5s / +0.5s controls, reveal instant AI line-by-line translations and song meaning, toggle Vocal-Soft, and record your own singing over the song to export a .wav take!',
        },
        {
          icon: Sliders,
          title: '5-Band EQ, Slowed + Reverb, Nightcore & Speed Control',
          desc: 'Sculpt audio with Studio EQ presets, Spatial Stage, Volume Normalization, Slowed + Reverb / Nightcore modes, custom playback speed (0.75x–1.50x), and ambient room layers.',
        },
        {
          icon: Play,
          title: 'Smart Queue, 30s Ringtone Cutter & Crossfade',
          desc: 'Tap Play Next or Add to Queue on any track and reorder inside the Queue Drawer. Export 30-second .wav ringtones or status clips straight from Cinema Stage or Track Detail.',
        },
        {
          icon: Keyboard,
          title: 'Keyboard Shortcuts & Lock-Screen Media Controls',
          desc: 'Space = Play/Pause · Left / Right Arrows = Seek 5s · L = Like · Esc = Close Cinema. Works smoothly with phone lock-screen & Bluetooth headset buttons too.',
        },
      ];

  const socialCards = isBn
    ? [
        {
          icon: Users,
          title: 'Jam Party — যৌথ Queue ও লাইভ চ্যাট (একসাথে গান শুনুন)',
          desc: 'Jam Party-তে ৬ অক্ষরের কোড শেয়ার করে বন্ধুদের সাথে একই সময়ে গান শোনার পাশাপাশি সবাই মিলে Party Queue-তে গান যোগ করতে পারবেন এবং লাইভ চ্যাট মেসেজ ও 🔥 ❤️ 👏 🎸 রিঅ্যাকশন পাঠাতে পারবেন!',
        },
        {
          icon: Wand2,
          title: '১-ট্যাপ স্মার্ট রুটিন ও টাইমস্ট্যাম্প শেয়ার',
          desc: 'হোম পেজে চারটি কাজের মোড (Study, Long Drive, Bangla Adda, Sleep) এক চাপেই চালু হয়। আর যেকোনো গান শেয়ার করার সময় "ঠিক এই মুহূর্ত থেকে শুরু" টিক দিলে আপনার বন্ধু গানটির ওই নির্দিষ্ট সেকেন্ড থেকেই শুনবে!',
        },
        {
          icon: Download,
          title: 'অফলাইনে সেভ, Data Saver ও ব্যাকআপ (.json)',
          desc: 'নেট ছাড়া শোনার জন্য Save Offline ভল্ট ব্যবহার করুন, প্রোফাইল পেজ থেকে Data Saver অন করে মোবাইল ডেটা বাঁচান এবং নিজের পুরো লাইব্রেরি, প্লেলিস্ট ও ইতিহাস .json ফাইল হিসেবে ব্যাকআপ ও রিস্টোর করুন।',
        },
        {
          icon: Smartphone,
          title: 'অ্যাপ ইনস্টল (PWA) ও ১০৮+ ভাষা পরিবর্তন',
          desc: 'মোবাইল বা কম্পিউটারে হোম-স্ক্রিনে রাখতে "Install App" চাপুন। আর সাইন-ইন স্ক্রিন, হোম পেজ বা গাইডের ভাষা বাটন দিয়ে পৃথিবীর যেকোনো ভাষা বেছে নিয়ে পুরো সাইট ব্যবহার করুন।',
        },
      ]
    : [
        {
          icon: Users,
          title: 'Advanced Jam Party (Shared Queue & Live Chat)',
          desc: 'Start a Jam Room to get a 6-character code & invite link. Everyone stays synced, can add tracks to the collaborative Shared Queue, send live chat messages, and drop emoji reactions!',
        },
        {
          icon: Wand2,
          title: '1-Tap Context Routines & Timestamped Track Share',
          desc: 'Launch Study, Long Drive, Bangla Adda, or Deep Sleep routines in 1 click. When sharing a track, toggle timestamp sharing so friends start playing from your exact favorite chorus second.',
        },
        {
          icon: Download,
          title: 'Offline Vault, Data Saver Mode & JSON Backup/Restore',
          desc: 'Save tracks for offline playback, enable Data Saver on Profile to skip background preloading, and export or restore your entire library & playlists as a portable .json backup file.',
        },
        {
          icon: Smartphone,
          title: 'Install as App (PWA) & 108+ World Languages',
          desc: 'Tap Install App to add ZUNELORA to your home screen, and pick from 108+ languages anytime during sign-in or navigation.',
        },
      ];

  const activeCards =
    guideTab === 'nav'
      ? navCards
      : guideTab === 'search'
      ? searchCards
      : guideTab === 'player'
      ? playerCards
      : socialCards;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#070709]/88 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="beginner-guide-title"
      onClick={() => setIsGuideOpen(false)}
    >
      <div
        className="w-full max-w-3xl bg-[#121217] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden text-[#F5F4F0] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#0E0E13]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/35 flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4 text-[#FF3358]" />
            </div>
            <div className="min-w-0">
              <h2 id="beginner-guide-title" className="font-display font-bold text-base sm:text-lg text-white truncate">
                {isBn ? 'ZUNELORA ব্যবহার গাইড — এ থেকে জেড সব ফিচার' : 'Complete ZUNELORA Manual — All Features & Navigation'}
              </h2>
              <p className="text-[11px] text-[#9E9EA9] truncate">
                {isBn
                  ? 'প্রতিটি বাটন, নেভিগেশন, ভয়েস সার্চ, কারাওকে ও জ্যাম পার্টির সহজ ব্যাখ্যা'
                  : 'Everything explained simply: navigation, voice search, karaoke, EQ, routines, and Jam Party'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguagePicker compact />
            <button
              type="button"
              onClick={() => setIsGuideOpen(false)}
              aria-label="Close guide"
              className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-[#0E0E13] border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = guideTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setGuideTab(t.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF3358] text-white'
                    : 'bg-[#17171F] text-[#B5B5C0] hover:text-white border border-white/[0.07]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Section Content */}
        <div className="p-4 sm:p-6 space-y-3 max-h-[60vh] overflow-y-auto">
          {activeCards.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${guideTab}-${idx}`}
                className="flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl bg-[#0B0B0F] border border-white/[0.07]"
              >
                <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/35 text-[#FF6B84] flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-[#C2C2CD] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}

          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#161620] border border-white/[0.08]">
            <Sparkles className="w-4 h-4 text-[#FF3358] shrink-0 mt-0.5" />
            <div className="text-xs text-[#D4D4DC] leading-relaxed">
              {isBn
                ? 'মনে রাখবেন: কোন কোন বাটনে চাপলে কী হয় সেটা ভয় না পেয়ে সরাসরি পরীক্ষা করে দেখতে পারেন—অ্যাপের কোনোকিছু নষ্ট হবে না! আর গেস্ট মোডে ঢুকেও সব ফিচার বিনামূল্যে চালাতে পারবেন।'
                : 'Quick tip: Feel free to tap and explore any button—nothing can break, and every core feature including Voice Search, Cinema Stage, Synced Karaoke, and Jam Party works right away.'}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-white/[0.08] bg-[#0E0E13] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {tracks[0] && (
              <button
                type="button"
                onClick={() => {
                  playTrack(tracks[0], tracks);
                  setIsGuideOpen(false);
                }}
                className="bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isBn ? 'এখনই গান চালান' : 'Play First Song'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('search');
                setIsGuideOpen(false);
              }}
              className="bg-[#191922] hover:bg-[#23232F] border border-white/[0.1] text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'সার্চ পেজে যান' : 'Go to Search'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsGuideOpen(false);
                setIsJamModalOpen(true);
              }}
              className="bg-[#191922] hover:bg-[#23232F] border border-white/[0.1] text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'Jam Party খুলুন' : 'Open Jam Party'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsGuideOpen(false)}
            className="bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
            <span>{isBn ? 'বুঝেছি, বন্ধ করুন' : 'Got It, Close'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
