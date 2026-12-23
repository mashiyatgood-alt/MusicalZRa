import React, { useEffect, useMemo, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { Check, Loader2, Search, Sliders, X } from 'lucide-react';
import { CREATORS_DIRECTORY, MUSIC_CATEGORIES } from '../data/tasteCatalog';
import { CreatorOption } from '../types';
import { filterCreatorsDirectory } from '../utils/musicLogic';
import { ArtistPortrait } from './ArtistPortrait';

export const TasteEditorModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { user, updateTastePreferences } = useMusic();
  const [selectedCategories, setSelectedCategories] = useState<string[]>(user?.favoriteGenres || []);
  const [selectedCreators, setSelectedCreators] = useState<string[]>(user?.favoriteCreators || []);
  const [creatorQuery, setCreatorQuery] = useState('');
  const [liveCreators, setLiveCreators] = useState<CreatorOption[]>([]);
  const [isSearchingCreators, setIsSearchingCreators] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      setSelectedCategories(user.favoriteGenres || []);
      setSelectedCreators(user.favoriteCreators || []);
      setCreatorQuery('');
    }
  }, [isOpen, user?.id]);

  useEffect(() => {
    const clean = creatorQuery.trim();
    if (!isOpen || clean.length < 2) {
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
  }, [creatorQuery, isOpen]);

  const combinedCreators = useMemo(() => {
    const base = filterCreatorsDirectory(CREATORS_DIRECTORY, creatorQuery, selectedCategories);
    if (liveCreators.length === 0) return base;
    const seen = new Set(base.map((c) => c.name.toLowerCase()));
    return [...base, ...liveCreators.filter((c) => !seen.has(c.name.toLowerCase()))];
  }, [creatorQuery, selectedCategories, liveCreators]);

  if (!isOpen || !user) return null;

  const toggleCategory = (label: string) => {
    setSelectedCategories((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const toggleCreator = (name: string) => {
    setSelectedCreators((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateTastePreferences(selectedCategories, selectedCreators);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070709]/90 backdrop-blur-md overflow-y-auto px-3 py-6 flex items-start md:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="taste-editor-title"
    >
      <div className="w-full max-w-2xl bg-[#121217] border border-white/[0.1] rounded-2xl p-5 sm:p-7 shadow-2xl text-[#F5F4F0] space-y-6 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 id="taste-editor-title" className="font-display text-lg sm:text-xl font-bold text-white">
                Tune Your Categories &amp; Creators
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                Your Home recommendations refresh immediately when you save
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close taste editor"
            className="p-2 rounded-lg text-[#9E9EA9] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Categories */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#D4D4DC]">Music Categories</span>
            <span className="font-mono tabular-nums text-[#FF3358]">{selectedCategories.length} selected</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {MUSIC_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat.label);
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(cat.label)}
                  className={`text-left px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF3358]/15 border-[#FF3358] text-white'
                      : 'bg-[#0A0A0D] border-white/[0.08] text-[#B5B5C0] hover:text-white'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Creators Search & List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#D4D4DC]">Favorite Creators</span>
            <span className="font-mono tabular-nums text-[#FF3358]">{selectedCreators.length} selected</span>
          </div>

          <div className="relative">
            <label htmlFor="taste-creator-search" className="sr-only">
              Search creators
            </label>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
            <input
              id="taste-creator-search"
              type="search"
              value={creatorQuery}
              onChange={(e) => setCreatorQuery(e.target.value)}
              placeholder="Search any artist or creator..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-10 pr-10 py-2 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
            />
            {isSearchingCreators && (
              <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[#FF3358]" />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {combinedCreators.map((cr) => {
              const active = selectedCreators.includes(cr.name);
              return (
                <button
                  key={cr.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCreator(cr.name)}
                  className={`text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF3358]/15 border-[#FF3358] text-white'
                      : 'bg-[#0A0A0D] border-white/[0.08] text-[#B5B5C0] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ArtistPortrait
                      artistName={cr.name}
                      initialSrc={cr.avatarUrl}
                      className="w-8 h-8 rounded-lg object-cover object-top shrink-0"
                      fallbackTextClassName="text-[11px]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{cr.name}</div>
                      <div className="text-[10px] text-[#73737E] truncate">{cr.genre}</div>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[#9E9EA9] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save &amp; Refresh Home</span>
          </button>
        </div>
      </div>
    </div>
  );
};
