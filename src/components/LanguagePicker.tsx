import React, { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Globe, Search, X, Check, ChevronDown, Loader2 } from 'lucide-react';
import { WORLD_LANGUAGES, findWorldLanguage } from '../data/worldLanguages';
import { useMusic } from '../context/MusicContext';

interface LanguagePickerProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const LanguagePicker: React.FC<LanguagePickerProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { siteLang, setSiteLang, isTranslatingSite, uiLang } = useMusic();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const currentLang = useMemo(() => findWorldLanguage(siteLang), [siteLang]);
  const isBn = uiLang === 'bn';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const popularLanguages = useMemo(
    () => WORLD_LANGUAGES.filter((l) => l.popular),
    []
  );

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORLD_LANGUAGES;
    return WORLD_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelect = (code: string) => {
    setSiteLang(code);
    setIsOpen(false);
    setQuery('');
  };

  const modal =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[95] bg-[#070709]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="language-picker-title"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="w-full max-w-2xl bg-[#121217] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden text-[#F5F4F0] my-auto flex flex-col max-h-[88vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0E0E13] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/35 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-[#FF3358]" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="language-picker-title"
                      className="font-display font-bold text-base sm:text-lg text-white truncate"
                    >
                      {isBn
                        ? 'আপনার পছন্দের ভাষা বেছে নিন'
                        : 'Choose Your Website Language'}
                    </h2>
                    <p className="text-[11px] text-[#9E9EA9] truncate">
                      {isBn
                        ? 'যেকোনো ভাষা সিলেক্ট করলেই পুরো ওয়েবসাইট সাথে সাথে সেই ভাষায় রূপান্তরিত হবে'
                        : 'Select any of 108 world languages to translate the entire website immediately'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close language selector"
                  className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Input */}
              <div className="p-3 sm:px-6 sm:pt-4 sm:pb-3 border-b border-white/[0.06] bg-[#121217] shrink-0 space-y-3">
                <div className="flex items-center gap-2 bg-[#0A0A0D] border border-white/[0.1] focus-within:border-[#FF3358] rounded-xl px-3.5 py-2.5">
                  <Search className="w-4 h-4 text-[#73737E] shrink-0" />
                  <input
                    type="search"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isBn
                        ? 'ভাষার নাম খুঁজুন (যেমন: বাংলা, English, Hindi, Arabic, Spanish)...'
                        : 'Search 108 languages (e.g. English, বাংলা, हिन्दी, العربية, Español)...'
                    }
                    className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder-[#5C5C66] focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="text-[#73737E] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Popular Quick-Pick Strip */}
                {!query.trim() && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#9E9EA9]">
                      {isBn ? 'জনপ্রিয় ভাষা (১-ট্যাপে বদলান)' : 'Popular Languages'}
                    </div>
                    <div
                      data-no-translate="true"
                      translate="no"
                      className="flex flex-wrap gap-1.5"
                    >
                      {popularLanguages.map((lang) => {
                        const active = lang.code === siteLang;
                        return (
                          <button
                            key={`pop-${lang.code}`}
                            type="button"
                            onClick={() => handleSelect(lang.code)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                              active
                                ? 'bg-[#FF3358] border-[#FF3358] text-white'
                                : 'bg-[#191922] border-white/[0.08] text-[#D4D4DC] hover:text-white hover:border-white/[0.2]'
                            }`}
                          >
                            <span>{lang.nativeName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* All Languages Grid */}
              <div
                data-no-translate="true"
                translate="no"
                className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2"
              >
                {filteredLanguages.length === 0 ? (
                  <div className="col-span-full py-10 text-center text-xs text-[#9E9EA9]">
                    No matching language found for "{query}".
                  </div>
                ) : (
                  filteredLanguages.map((lang) => {
                    const active = lang.code === siteLang;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelect(lang.code)}
                        className={`text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          active
                            ? 'bg-[#FF3358]/15 border-[#FF3358] text-white'
                            : 'bg-[#0B0B0F] hover:bg-[#191922] border-white/[0.07] text-[#E2E2EA]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {lang.nativeName}
                          </div>
                          <div className="text-[11px] text-[#9E9EA9] truncate flex items-center gap-1.5">
                            <span>{lang.name}</span>
                            {lang.rtl && (
                              <span className="text-[9px] font-mono text-[#FF6B84]">RTL</span>
                            )}
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#FF3358] shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={
          isBn
            ? `ওয়েবসাইটের ভাষা পরিবর্তন করুন (বর্তমান: ${currentLang.nativeName})`
            : `Change website language (current: ${currentLang.name})`
        }
        title={isBn ? 'যেকোনো ভাষা বেছে নিন' : 'Change Language (108 Languages)'}
        className={`flex items-center justify-center gap-1.5 bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.08] text-[#F5F4F0] transition-colors cursor-pointer whitespace-nowrap ${
          fullWidth
            ? 'w-full justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold'
            : compact
            ? 'p-1.5 sm:px-3 sm:py-1.5 rounded-full min-w-[34px] min-h-[34px] sm:min-h-[36px] text-xs font-medium'
            : 'px-3.5 py-2 rounded-full text-xs font-semibold'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isTranslatingSite ? (
            <Loader2 className="w-3.5 h-3.5 text-[#FF3358] animate-spin shrink-0" />
          ) : (
            <Globe className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />
          )}
          <span
            data-no-translate="true"
            translate="no"
            className={`truncate max-w-[96px] ${compact ? 'hidden sm:inline' : ''}`}
          >
            {currentLang.nativeName}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#9E9EA9] shrink-0 hidden sm:block" />
      </button>
      {modal}
    </>
  );
};
