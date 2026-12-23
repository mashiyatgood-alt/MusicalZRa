import React, { useEffect, useRef, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import {
  Search as SearchIcon,
  Music,
  Sparkles,
  Loader2,
  Globe,
  Brain,
  Quote,
  Mic,
  Square,
  AudioLines,
  History,
  X,
  Play,
  Wand2,
} from 'lucide-react';
import { TrackRow } from '../components/TrackRow';
import { PromoBanner } from '../components/PromoBanner';
import { Track } from '../types';
import { filterTracks } from '../utils/musicLogic';
import { MEMORY_SEARCH_CUES } from '../data/tasteCatalog';
import {
  startVoiceRecognition,
  VoiceCaptureStage,
  VoiceLangCode,
  VoiceSessionController,
} from '../utils/voiceSearch';

const RECENT_SEARCHES_KEY = 'globalbeat_recent_searches_v1';

export const Search: React.FC<{ onOpenAIModal: () => void }> = ({ onOpenAIModal }) => {
  const {
    tracks,
    globalSearchResults,
    isSearchingGlobal,
    searchError,
    searchCorrectedQuery,
    searchGlobalMusic,
    searchQueryInput,
    setSearchQueryInput,
    searchInitialMode,
    setSearchInitialMode,
    expressionResults,
    isSearchingExpression,
    expressionError,
    searchByExpression,
    playTrack,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [searchMode, setSearchMode] = useState<'title' | 'memory' | 'hum'>(searchInitialMode);
  const [sourceFilter, setSourceFilter] = useState<
    'all' | 'jiosaavn' | 'soundcloud' | 'youtube' | 'audius' | 'itunes' | 'deezer'
  >('all');
  const [hasSearched, setHasSearched] = useState(false);

  // Recent search chips persisted locally (up to 8 entries)
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string').slice(0, 8);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const recordRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((q) => q !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
  };

  // Memory / Expression Search states
  const [memoryDescription, setMemoryDescription] = useState('');
  const [selectedCues, setSelectedCues] = useState<string[]>([]);
  const [hasSearchedMemory, setHasSearchedMemory] = useState(false);

  // Hum / Live Audio Song ID states
  const [humStage, setHumStage] = useState<'idle' | 'recording' | 'identifying'>('idle');
  const [humSeconds, setHumSeconds] = useState(0);
  const [humError, setHumError] = useState<string | null>(null);
  const [humIdentifiedInfo, setHumIdentifiedInfo] = useState<{
    title: string;
    artist: string;
    confidenceNote?: string;
  } | null>(null);
  const [humTracks, setHumTracks] = useState<Track[]>([]);
  const humRecorderRef = useRef<MediaRecorder | null>(null);
  const humStreamRef = useRef<MediaStream | null>(null);
  const humChunksRef = useRef<BlobPart[]>([]);
  const humTimerRef = useRef<number | null>(null);
  const humCancelledRef = useRef(false);

  // Voice recognition states ('auto' detects ANY spoken language accurately)
  const [voiceActiveFor, setVoiceActiveFor] = useState<'title' | 'memory' | null>(null);
  const [voiceStage, setVoiceStage] = useState<VoiceCaptureStage | null>(null);
  const [voiceLang, setVoiceLang] = useState<VoiceLangCode>('auto');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceControllerRef = useRef<VoiceSessionController | null>(null);

  useEffect(() => {
    setSearchMode(searchInitialMode);
  }, [searchInitialMode]);

  const stopHumResources = () => {
    if (humTimerRef.current) {
      window.clearInterval(humTimerRef.current);
      humTimerRef.current = null;
    }
    humStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    humStreamRef.current = null;
  };

  useEffect(() => {
    return () => {
      voiceControllerRef.current?.cancel();
      humCancelledRef.current = true;
      try {
        if (humRecorderRef.current && humRecorderRef.current.state !== 'inactive') {
          humRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      stopHumResources();
    };
  }, []);

  const startHumIdentifyCapture = async () => {
    setHumError(null);
    setHumIdentifiedInfo(null);
    setHumTracks([]);
    humCancelledRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setHumError(
        isBn
          ? 'এই ব্রাউজারে মাইক্রোফোন অডিও রেকর্ডিং সমর্থিত নয়।'
          : 'Audio microphone capture is not supported in this browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      humStreamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      humRecorderRef.current = recorder;
      humChunksRef.current = [];
      setHumStage('recording');
      setHumSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          humChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopHumResources();
        if (humCancelledRef.current) {
          setHumStage('idle');
          return;
        }

        const blobType = recorder.mimeType || supportedMime || 'audio/webm';
        const audioBlob = new Blob(humChunksRef.current, { type: blobType });
        if (audioBlob.size < 1200) {
          setHumStage('idle');
          setHumError(
            isBn
              ? 'অডিও খুব ছোট বা শব্দ শোনা যায়নি—অন্তত ৩–৫ সেকেন্ড গুনগুন করুন বা মিউজিক ধরুন।'
              : 'Audio clip was too short—please hum or hold near music for 3–8 seconds.'
          );
          return;
        }

        setHumStage('identifying');
        try {
          const dataUrl: string = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(new Error('Could not encode captured audio'));
            reader.readAsDataURL(audioBlob);
          });
          const base64Audio = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

          const res = await fetch('/api/music/identify-audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: blobType.split(';')[0],
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Could not identify audio');
          }

          setHumIdentifiedInfo(data.identified || null);
          const matched: Track[] = Array.isArray(data.tracks) ? data.tracks : [];
          setHumTracks(matched);
          if (data.identified?.title) {
            recordRecentSearch(`${data.identified.title} ${data.identified.artist || ''}`.trim());
          }
          if (matched.length === 0) {
            setHumError(
              isBn
                ? 'এই সুরের সরাসরি কোনো স্ট্রিম পাওয়া যায়নি—আবার পরিষ্কার শব্দে চেষ্টা করুন।'
                : 'No playable stream matched this clip yet—try recording a clearer chorus moment.'
            );
          }
        } catch (err: any) {
          setHumError(
            err?.message ||
              (isBn ? 'অডিও শনাক্ত করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।' : 'Could not identify the audio. Please try again.')
          );
        } finally {
          setHumStage('idle');
        }
      };

      recorder.start();
      let elapsed = 0;
      humTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setHumSeconds(elapsed);
        if (elapsed >= 8 && humRecorderRef.current && humRecorderRef.current.state === 'recording') {
          humRecorderRef.current.stop();
        }
      }, 1000);
    } catch {
      stopHumResources();
      setHumStage('idle');
      setHumError(
        isBn
          ? 'মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ব্রাউজার থেকে মাইক্রোফোন Allow করুন।'
          : 'Microphone permission denied. Please allow microphone access to identify songs.'
      );
    }
  };

  const finishHumNow = () => {
    if (humRecorderRef.current && humRecorderRef.current.state === 'recording') {
      humRecorderRef.current.stop();
    }
  };

  const cancelHumCapture = () => {
    humCancelledRef.current = true;
    if (humRecorderRef.current && humRecorderRef.current.state !== 'inactive') {
      humRecorderRef.current.stop();
    } else {
      stopHumResources();
      setHumStage('idle');
    }
  };

  const handleVoiceSearch = (target: 'title' | 'memory') => {
    if (voiceActiveFor === target) {
      if (voiceStage === 'listening') {
        voiceControllerRef.current?.stopAndTranscribe();
      }
      return;
    }

    voiceControllerRef.current?.cancel();
    setVoiceError(null);
    setVoiceActiveFor(target);
    setVoiceStage('listening');

    voiceControllerRef.current = startVoiceRecognition({
      lang: voiceLang,
      onStageChange: (stage) => {
        setVoiceStage(stage);
      },
      onResult: (transcript) => {
        if (target === 'title') {
          setSearchQueryInput(transcript);
          setHasSearched(true);
          recordRecentSearch(transcript);
          searchGlobalMusic(transcript, sourceFilter);
        } else {
          setMemoryDescription((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        }
      },
      onError: (msg) => {
        setVoiceError(msg);
      },
      onEnd: () => {
        setVoiceActiveFor(null);
        setVoiceStage(null);
        voiceControllerRef.current = null;
      },
    });
  };

  const voiceLangOptions: Array<{ code: VoiceLangCode; label: string }> = [
    { code: 'auto', label: isBn ? 'সকল ভাষা (Auto)' : 'All Languages (Auto)' },
    { code: 'bn-BD', label: 'বাংলা (Bangla)' },
    { code: 'en-US', label: 'English' },
    { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
    { code: 'ar-SA', label: 'العربية (Arabic)' },
  ];

  const cycleVoiceLang = () => {
    const idx = voiceLangOptions.findIndex((o) => o.code === voiceLang);
    const next = voiceLangOptions[(idx + 1) % voiceLangOptions.length];
    setVoiceLang(next.code);
  };

  const activeVoiceLangLabel =
    voiceLangOptions.find((o) => o.code === voiceLang)?.label || 'All Languages (Auto)';

  const quickQueries = [
    'Artcell Oniket Prantor',
    'Arijit Singh',
    'Coke Studio Bangla',
    'The Weeknd',
    'Tahsan',
    'Lo-Fi Beats',
    'BTS',
    'Coldplay',
  ];

  const memoryExamples = [
    'একটা বাংলা গান যেটা বৃষ্টি আর একাকী রাত নিয়ে শুরু হয়, খুব নরম গিটার বাজনা...',
    'Slow acoustic guitar opening followed by emotional chorus about waiting in the rain',
    'গানের শুরুতে ছিল তুমি রবে নীরবে বা অনেক দিনের পুরনো প্রেমের স্মৃতি',
    '80s style nocturnal synth beat with falsetto vocals and city night drive mood',
  ];

  const sources: Array<{
    id: 'all' | 'jiosaavn' | 'soundcloud' | 'youtube' | 'audius' | 'itunes' | 'deezer';
    label: string;
  }> = [
    { id: 'all', label: 'All Global Sources' },
    { id: 'jiosaavn', label: 'Studio Audio (320kbps)' },
    { id: 'soundcloud', label: 'Full Audio (SoundCloud)' },
    { id: 'youtube', label: 'Video + Song (YouTube)' },
    { id: 'audius', label: 'Full Indie (Audius)' },
    { id: 'itunes', label: 'iTunes' },
  ];

  const handleModeSwitch = (nextMode: 'title' | 'memory' | 'hum') => {
    setSearchMode(nextMode);
    if (nextMode !== 'hum') {
      setSearchInitialMode(nextMode);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQueryInput.trim()) return;
    setHasSearched(true);
    recordRecentSearch(searchQueryInput);
    await searchGlobalMusic(searchQueryInput, sourceFilter);
  };

  const handleQuickChip = async (q: string) => {
    setSearchQueryInput(q);
    setHasSearched(true);
    recordRecentSearch(q);
    await searchGlobalMusic(q, sourceFilter);
  };

  const handleSourceSwitch = async (
    src: 'all' | 'jiosaavn' | 'soundcloud' | 'youtube' | 'audius' | 'itunes' | 'deezer'
  ) => {
    setSourceFilter(src);
    if (searchQueryInput.trim()) {
      setHasSearched(true);
      await searchGlobalMusic(searchQueryInput, src);
    }
  };

  const toggleMemoryCue = (cueLabel: string) => {
    setSelectedCues((prev) =>
      prev.includes(cueLabel) ? prev.filter((c) => c !== cueLabel) : [...prev, cueLabel]
    );
  };

  const handleMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSearchedMemory(true);
    await searchByExpression(memoryDescription, selectedCues);
  };

  const handleMemoryExample = async (exampleText: string) => {
    setMemoryDescription(exampleText);
    setHasSearchedMemory(true);
    await searchByExpression(exampleText, selectedCues);
  };

  const localFallback = filterTracks(tracks, searchQueryInput, 'All');
  const displayTracks = globalSearchResults.length > 0 ? globalSearchResults : !hasSearched ? localFallback : [];
  const expressionTracksQueue = expressionResults.map((m) => m.track);

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-36">
      <PromoBanner />
      {/* Header & Search Mode Switcher */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F4F0]">
              {searchMode === 'memory'
                ? 'Memory & Feeling Song Finder'
                : searchMode === 'hum'
                ? isBn
                  ? 'গুনগুনিয়ে বা অডিও শুনে গান শনাক্ত করুন'
                  : 'Hum or Listen to Identify Song'
                : 'Global Music Search Engine'}
            </h1>
            <p className="text-xs md:text-sm text-[#9E9EA9] mt-1">
              {searchMode === 'memory'
                ? 'Forgot the title or artist? Describe how the song felt, how it started, or a few lines you remember.'
                : searchMode === 'hum'
                ? isBn
                  ? 'আশেপাশে গান বাজলে বা আপনি গুনগুন করে গাইলে AI গানের আসল নাম খুঁজে বের করবে।'
                  : 'Hum a melody or hold your mic up to music playing nearby—AI identifies and plays the track.'
                : 'Search any song, artist, or language across live internet catalogs and play immediately.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAIModal}
            className="bg-[#15151B] hover:bg-[#1E1E26] border border-white/[0.1] text-[#F5F4F0] font-medium px-4 py-2 rounded-xl flex items-center gap-2 text-xs whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>Ask AI DJ</span>
          </button>
        </div>

        {/* Tri-Mode Segmented Control */}
        <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-[#131318] border border-white/[0.08] rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleModeSwitch('title')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              searchMode === 'title' ? 'bg-white text-black' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            <SearchIcon className="w-3.5 h-3.5" />
            <span>Title &amp; Artist</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('memory')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              searchMode === 'memory' ? 'bg-[#FF3358] text-white' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Memory &amp; Feeling</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('hum')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              searchMode === 'hum' ? 'bg-[#FF3358] text-white' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span>{isBn ? 'গুনগুনিয়ে খুঁজুন (Song ID)' : 'Hum / Audio ID'}</span>
          </button>
        </div>

        {/* Voice language switcher & status banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9EA9]">
          <div className="flex items-center gap-2">
            <span>{isBn ? 'ভয়েস সার্চের ভাষা:' : 'Voice language:'}</span>
            <button
              type="button"
              onClick={cycleVoiceLang}
              className="px-2.5 py-1 rounded-lg bg-[#15151B] border border-white/[0.1] text-white font-medium cursor-pointer hover:bg-[#1E1E28]"
            >
              {activeVoiceLangLabel}
            </button>
          </div>
          {voiceActiveFor && (
            <span className="text-[#FF6B84] font-semibold animate-pulse">
              {voiceStage === 'transcribing'
                ? isBn
                  ? 'আপনার ভয়েস বুঝে গান খুঁজছি...'
                  : 'Understanding your voice...'
                : isBn
                ? 'শুনছি... যেকোনো ভাষায় বলুন (শেষ হলে আবার মাইকে চাপুন)'
                : 'Listening... speak in any language (tap mic to finish)'}
            </span>
          )}
        </div>

        {voiceError && (
          <div className="px-3.5 py-2 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599] flex items-center justify-between gap-3">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              className="text-white/80 hover:text-white underline cursor-pointer shrink-0"
            >
              {isBn ? 'ঠিক আছে' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* MODE 1: STANDARD GLOBAL SEARCH (Clean Flexbox Bar — Zero Overlap) */}
        {searchMode === 'title' && (
          <>
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 bg-[#131318] border border-white/[0.1] focus-within:border-[#FF3358] rounded-xl pl-3.5 sm:pl-4 pr-1.5 sm:pr-2 py-1.5 transition-colors"
            >
              <label htmlFor="page-global-search" className="sr-only">
                Search worldwide music
              </label>
              <SearchIcon className="w-5 h-5 text-[#73737E] shrink-0" />
              <input
                id="page-global-search"
                type="search"
                value={searchQueryInput}
                onChange={(e) => setSearchQueryInput(e.target.value)}
                placeholder={
                  voiceActiveFor === 'title'
                    ? voiceStage === 'transcribing'
                      ? isBn
                        ? 'ভয়েস বুঝে নিচ্ছি...'
                        : 'Transcribing speech...'
                      : isBn
                      ? 'যেকোনো ভাষায় গানের নাম বা কথা বলুন...'
                      : 'Speak the song or artist in any language...'
                    : isBn
                    ? 'গান বা শিল্পীর নাম লিখুন অথবা মাইকে চাপ দিয়ে বলুন...'
                    : 'Type or speak any artist, track, or lyric in any language...'
                }
                className="flex-1 min-w-0 bg-transparent py-2 text-sm md:text-base text-white placeholder-[#5C5C66] focus:outline-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleVoiceSearch('title')}
                  disabled={voiceActiveFor === 'title' && voiceStage === 'transcribing'}
                  aria-label={isBn ? 'মুখে বলে গান খুঁজুন' : 'Speak to search song'}
                  title={
                    voiceActiveFor === 'title' && voiceStage === 'listening'
                      ? isBn
                        ? 'বলা শেষ হলে এখানে চাপুন'
                        : 'Tap to finish speaking'
                      : isBn
                      ? 'যেকোনো ভাষায় মুখে বলে খুঁজুন'
                      : 'Voice Search (All Languages)'
                  }
                  className={`p-2 rounded-lg transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center ${
                    voiceActiveFor === 'title' && voiceStage === 'listening'
                      ? 'bg-[#FF3358] text-white animate-pulse'
                      : 'bg-white/[0.06] text-[#C5C5CE] hover:text-white hover:bg-white/[0.12]'
                  }`}
                >
                  {voiceActiveFor === 'title' && voiceStage === 'transcribing' ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#FF3358]" />
                  ) : voiceActiveFor === 'title' && voiceStage === 'listening' ? (
                    <Square className="w-4 h-4 fill-current" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="submit"
                  disabled={isSearchingGlobal}
                  className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-3.5 sm:px-4 py-2 rounded-lg text-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {isSearchingGlobal ? (isBn ? 'খুঁজছি...' : 'Searching...') : isBn ? 'খুঁজুন' : 'Search Web'}
                </button>
              </div>
            </form>

            {/* Source Segmented Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {sources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => handleSourceSwitch(src.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    sourceFilter === src.id
                      ? 'bg-white text-black'
                      : 'bg-[#131318] text-[#9E9EA9] hover:text-white border border-white/[0.07]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            {/* Popular Global Queries */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-[#73737E] flex items-center gap-1 mr-1">
                <Globe className="w-3.5 h-3.5" /> Try:
              </span>
              {quickQueries.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleQuickChip(q)}
                  className="px-3 py-1 rounded-lg bg-[#131318] hover:bg-[#1C1C24] border border-white/[0.07] text-xs text-[#C5C5CE] hover:text-white transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Recent Searches Chips */}
            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-xs text-[#73737E] flex items-center gap-1 mr-1">
                  <History className="w-3.5 h-3.5" /> {isBn ? 'সাম্প্রতিক:' : 'Recent:'}
                </span>
                {recentSearches.map((q) => (
                  <div
                    key={q}
                    className="inline-flex items-center rounded-lg bg-[#16161E] border border-white/[0.09] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickChip(q)}
                      data-no-translate="true"
                      translate="no"
                      className="px-2.5 py-1 text-xs text-[#D4D4DC] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                    >
                      {q}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearch(q)}
                      aria-label={`Remove ${q}`}
                      className="px-1.5 py-1 text-[#73737E] hover:text-[#FF6B84] hover:bg-white/[0.05] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={clearAllRecentSearches}
                  className="text-[11px] text-[#73737E] hover:text-[#FF6B84] underline cursor-pointer ml-1"
                >
                  {isBn ? 'সব মুছুন' : 'Clear'}
                </button>
              </div>
            )}
          </>
        )}

        {/* MODE 2: MEMORY & FEELING (EXPRESSION SEARCH) */}
        {searchMode === 'memory' && (
          <form
            onSubmit={handleMemorySubmit}
            className="bg-[#121217] border border-white/[0.09] rounded-2xl p-4 sm:p-6 space-y-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label htmlFor="memory-search-input" className="block text-xs font-semibold text-[#D4D4DC]">
                  Describe the feeling, opening sound, or remembered words (Bangla, English, or Banglish)
                </label>
                <button
                  type="button"
                  onClick={() => handleVoiceSearch('memory')}
                  disabled={voiceActiveFor === 'memory' && voiceStage === 'transcribing'}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer shrink-0 disabled:opacity-60 ${
                    voiceActiveFor === 'memory' && voiceStage === 'listening'
                      ? 'bg-[#FF3358] border-[#FF3358] text-white animate-pulse'
                      : 'bg-[#17171F] border-white/[0.1] text-[#D4D4DC] hover:text-white'
                  }`}
                >
                  {voiceActiveFor === 'memory' && voiceStage === 'transcribing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3358]" />
                  ) : voiceActiveFor === 'memory' && voiceStage === 'listening' ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-[#FF3358]" />
                  )}
                  <span>
                    {voiceActiveFor === 'memory' && voiceStage === 'transcribing'
                      ? isBn
                        ? 'বুঝে নিচ্ছি...'
                        : 'Processing...'
                      : voiceActiveFor === 'memory' && voiceStage === 'listening'
                      ? isBn
                        ? 'বলা শেষ (চাপুন)'
                        : 'Done Speaking'
                      : isBn
                      ? 'মুখে বলুন'
                      : 'Speak Clue'}
                  </span>
                </button>
              </div>
              <textarea
                id="memory-search-input"
                rows={3}
                value={memoryDescription}
                onChange={(e) => setMemoryDescription(e.target.value)}
                placeholder="e.g., গানটা ধীর গিটার দিয়ে শুরু হয়েছিল, আর লাইনটা ছিল 'অনেক বৃষ্টি শেষে...'"
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
              />
            </div>

            {/* Quick Expression / Memory Cues */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9E9EA9]">Add quick memory cues (optional)</div>
              <div className="flex flex-wrap gap-2">
                {MEMORY_SEARCH_CUES.map((cue) => {
                  const active = selectedCues.includes(cue.label);
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleMemoryCue(cue.label)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FF3358] border-[#FF3358] text-white'
                          : 'bg-[#0A0A0D] border-white/[0.08] text-[#B5B5C0] hover:text-white'
                      }`}
                    >
                      {cue.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#73737E]">Example prompts:</span>
                {memoryExamples.slice(0, 2).map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleMemoryExample(ex)}
                    className="text-[11px] text-[#C5C5CE] hover:text-white underline underline-offset-2 truncate max-w-[230px] cursor-pointer"
                  >
                    &ldquo;{ex}&rdquo;
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSearchingExpression}
                className="w-full sm:w-auto bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2.5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSearchingExpression ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Matching memory...</span>
                  </>
                ) : (
                  <>
                    <Brain className="w-4 h-4" />
                    <span>Find Song from Memory</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
        {/* MODE 3: HUM OR LIVE AUDIO SONG ID */}
        {searchMode === 'hum' && (
          <div className="bg-[#121217] border border-white/[0.09] rounded-2xl p-6 text-center space-y-5">
            <div className="max-w-lg mx-auto space-y-2">
              <div
                className={`w-16 h-16 mx-auto rounded-2xl border flex items-center justify-center transition-all ${
                  humStage === 'recording'
                    ? 'bg-[#FF3358]/20 border-[#FF3358] scale-105 animate-pulse'
                    : 'bg-[#171720] border-white/[0.1]'
                }`}
              >
                {humStage === 'identifying' ? (
                  <Loader2 className="w-7 h-7 text-[#FF3358] animate-spin" />
                ) : (
                  <AudioLines className="w-7 h-7 text-[#FF3358]" />
                )}
              </div>
              <h2 className="font-display font-bold text-lg text-white">
                {humStage === 'recording'
                  ? isBn
                    ? `শুনছি... (${humSeconds}/৮ সেকেন্ড)`
                    : `Listening to audio... (${humSeconds}s / 8s)`
                  : humStage === 'identifying'
                  ? isBn
                    ? 'AI সুর মিলিয়ে আসল গান খুঁজছে...'
                    : 'Matching melody & audio signature...'
                  : isBn
                  ? 'গানটি গুনগুন করে গাইতে বা ফোনের কাছে ধরতে চাপ দিন'
                  : 'Play any song near your device or hum for 5–8 seconds'}
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                {isBn
                  ? 'অন্তত ৩ থেকে ৮ সেকেন্ড গানের অংশ বা সুর শোনান—শনাক্ত হলেই সরাসরি শুনতে পাবেন।'
                  : 'Capture 3–8 seconds of humming, singing, or background audio and match playable streams instantly.'}
              </p>
            </div>

            {humError && (
              <div className="max-w-lg mx-auto p-3 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]">
                {humError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {humStage === 'idle' ? (
                <button
                  type="button"
                  onClick={startHumIdentifyCapture}
                  className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold px-6 py-3 rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>{isBn ? 'শোনা শুরু করুন (Tap to Listen)' : 'Start Listening (Hum / Music)'}</span>
                </button>
              ) : humStage === 'recording' ? (
                <>
                  <button
                    type="button"
                    onClick={finishHumNow}
                    disabled={humSeconds < 2}
                    className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{isBn ? 'এখনই শনাক্ত করুন' : 'Identify Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={cancelHumCapture}
                    className="bg-white/[0.08] hover:bg-white/[0.15] text-white font-semibold px-4 py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* RESULTS: TITLE & ARTIST MODE */}
      {searchMode === 'title' && (
        <>
          {searchError && (
            <div className="p-4 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF6B84]">
              {searchError}
            </div>
          )}

          {searchCorrectedQuery && !isSearchingGlobal && (
            <div className="px-4 py-2.5 rounded-xl bg-[#161620] border border-white/[0.1] text-xs text-[#D4D4DC] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />
              <span>
                {isBn ? 'বানান ঠিক করে দেখানো হচ্ছে: ' : 'Showing matches for '}
                <strong data-no-translate="true" translate="no" className="text-white">
                  {searchCorrectedQuery}
                </strong>
              </span>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9EA9]">
              <span className="font-semibold">
                {isSearchingGlobal
                  ? 'Searching global music catalogs...'
                  : hasSearched || globalSearchResults.length > 0
                  ? `Live internet results (${displayTracks.length})`
                  : `Studio starter catalog (${displayTracks.length})`}
              </span>
              {displayTracks.length > 0 && (
                <span>Click any cover for Full Audio · Click Video to watch</span>
              )}
            </div>

            {isSearchingGlobal ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 bg-[#121217] rounded-2xl border border-white/[0.07]">
                <Loader2 className="w-7 h-7 animate-spin text-[#FF3358]" />
                <p className="text-xs text-[#9E9EA9]">Fetching playable streams from global sources...</p>
              </div>
            ) : displayTracks.length === 0 ? (
              <div className="py-16 text-center bg-[#121217] rounded-2xl border border-white/[0.07] px-4">
                <Music className="w-10 h-10 text-[#5C5C66] mx-auto mb-3" />
                <h3 className="font-display font-bold text-base text-white">No matching tracks found</h3>
                <p className="text-xs text-[#9E9EA9] mt-1">
                  Try a different spelling, or switch to Memory &amp; Feeling if you only remember lines or a vibe.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {displayTracks.map((track, idx) => (
                  <TrackRow key={track.id} track={track} index={idx} queueContext={displayTracks} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* RESULTS: MEMORY & FEELING MODE */}
      {searchMode === 'memory' && (
        <div className="space-y-4">
          {expressionError && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]"
            >
              {expressionError}
            </div>
          )}

          {isSearchingExpression ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 bg-[#121217] rounded-2xl border border-white/[0.07]">
              <Loader2 className="w-7 h-7 animate-spin text-[#FF3358]" />
              <p className="text-xs text-[#9E9EA9]">
                Matching your remembered lyrics and emotional cues to playable streams...
              </p>
            </div>
          ) : expressionResults.length > 0 ? (
            <div className="space-y-4">
              <div className="text-xs font-semibold text-[#9E9EA9]">
                Matched {expressionResults.length} playable songs from your memory
              </div>
              {expressionResults.map((item, idx) => (
                <div
                  key={item.track.id}
                  className="bg-[#121217] border border-white/[0.09] rounded-2xl p-3 sm:p-4 space-y-3"
                >
                  <TrackRow
                    track={item.track}
                    index={idx}
                    queueContext={expressionTracksQueue}
                  />
                  <div className="px-2 sm:px-3 pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 text-[#D4D4DC] min-w-0">
                      <Quote className="w-3.5 h-3.5 text-[#FF3358] shrink-0 mt-0.5" />
                      <span className="italic truncate sm:whitespace-normal">
                        &ldquo;{item.matchedLyric}&rdquo;
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9E9EA9] shrink-0">
                      {item.vibeTag} · {item.matchReason}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : hasSearchedMemory && !expressionError ? (
            <div className="py-14 text-center bg-[#121217] rounded-2xl border border-white/[0.07] px-4">
              <Brain className="w-10 h-10 text-[#5C5C66] mx-auto mb-3" />
              <h3 className="font-display font-bold text-base text-white">No exact memory matches yet</h3>
              <p className="text-xs text-[#9E9EA9] mt-1">
                Try adding a couple more words from the opening line, language, or mood cues above.
              </p>
            </div>
          ) : null}
        </div>
      )}

      {/* RESULTS: HUM / LIVE AUDIO SONG ID */}
      {searchMode === 'hum' && (humIdentifiedInfo || humTracks.length > 0) && (
        <div className="space-y-4">
          {humIdentifiedInfo && (
            <div className="bg-[#121217] border border-[#FF3358]/35 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-semibold text-[#FF6B84] uppercase tracking-wider">
                  {isBn ? 'শনাক্তকৃত গান (Identified Track)' : 'Identified Song Match'}
                </div>
                <div data-no-translate="true" translate="no" className="font-display font-bold text-lg text-white truncate">
                  {humIdentifiedInfo.title} {humIdentifiedInfo.artist ? `— ${humIdentifiedInfo.artist}` : ''}
                </div>
                {humIdentifiedInfo.confidenceNote && (
                  <p className="text-xs text-[#9E9EA9]">{humIdentifiedInfo.confidenceNote}</p>
                )}
              </div>
              {humTracks[0] && (
                <button
                  type="button"
                  onClick={() => playTrack(humTracks[0], humTracks)}
                  className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isBn ? 'এখনই চালান' : 'Play Top Match'}</span>
                </button>
              )}
            </div>
          )}

          {humTracks.length > 0 && (
            <div className="space-y-2">
              {humTracks.map((track, idx) => (
                <TrackRow key={track.id} track={track} index={idx} queueContext={humTracks} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
