import React, { useState, useEffect } from 'react';
import { useMusic } from '../context/MusicContext';
import { Play, Heart, Flame, MessageSquare, Mic2, ArrowLeft, Share2, Youtube, Plus, Download, CheckCircle2, Loader2, Scissors, Quote, Languages } from 'lucide-react';
import { CoverArt } from '../components/CoverArt';
import { LyricQuoteModal } from '../components/LyricQuoteModal';
import { RingtoneCutterModal } from '../components/RingtoneCutterModal';
import { formatDuration, parseLrcLyrics } from '../utils/musicLogic';
import { findWorldLanguage } from '../data/worldLanguages';

export const TrackDetail: React.FC = () => {
  const {
    selectedTrackDetail,
    playTrack,
    switchToVideoMode,
    setIsCinemaOpen,
    toggleLikeTrack,
    hypeTrack,
    comments,
    addComment,
    playlists,
    addTrackToPlaylist,
    fetchLyricsForTrack,
    setActiveTab,
    setSelectedTrackDetail,
    isTrackSavedOffline,
    downloadingTrackIds,
    downloadTrackForOffline,
    removeOfflineTrack,
    openShareModal,
    uiLang,
    siteLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [commentText, setCommentText] = useState('');
  const [copied, setCopied] = useState(false);
  const [lyricsText, setLyricsText] = useState('');
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [showPlPicker, setShowPlPicker] = useState(false);
  const [isQuoteOpen, setIsQuoteOpen] = useState(false);
  const [isRingtoneOpen, setIsRingtoneOpen] = useState(false);
  const [showTranslatedLyrics, setShowTranslatedLyrics] = useState(false);
  const [translatingLyrics, setTranslatingLyrics] = useState(false);
  const [lyricMeaning, setLyricMeaning] = useState('');
  const [translatedLines, setTranslatedLines] = useState<string[]>([]);
  const [lyricTranslateError, setLyricTranslateError] = useState<string | null>(null);

  useEffect(() => {
    setShowTranslatedLyrics(false);
    setLyricMeaning('');
    setTranslatedLines([]);
    setLyricTranslateError(null);
    if (!selectedTrackDetail) return;
    let cancelled = false;
    setLoadingLyrics(true);
    fetchLyricsForTrack(selectedTrackDetail).then((text) => {
      if (!cancelled) {
        setLyricsText(text);
        setLoadingLyrics(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedTrackDetail?.id]);

  if (!selectedTrackDetail) return null;

  const targetLangCode = siteLang && siteLang !== 'en' ? siteLang : 'bn';
  const targetLangInfo = findWorldLanguage(targetLangCode);

  const handleToggleTranslate = async () => {
    if (showTranslatedLyrics && translatedLines.length > 0) {
      setShowTranslatedLyrics(false);
      return;
    }
    const synced = parseLrcLyrics(selectedTrackDetail.syncedLyrics || '');
    const sourceLines =
      synced.length > 0
        ? synced.map((l) => l.text)
        : (lyricsText || selectedTrackDetail.lyrics || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);

    if (sourceLines.length === 0) {
      setLyricTranslateError(isBn ? 'অনুবাদ করার জন্য কোনো লিরিক্স পাওয়া যায়নি।' : 'No lyrics available to translate yet.');
      return;
    }
    setShowTranslatedLyrics(true);
    if (translatedLines.length > 0) return;

    setTranslatingLyrics(true);
    setLyricTranslateError(null);
    try {
      const res = await fetch('/api/music/translate-lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedTrackDetail.title,
          artist: selectedTrackDetail.artist,
          lyrics: sourceLines.join('\n'),
          targetLangCode: targetLangInfo.code,
          targetLangName: targetLangInfo.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLyricTranslateError(data?.error || 'Could not translate lyrics.');
      } else {
        setLyricMeaning(typeof data?.summary === 'string' ? data.summary : '');
        setTranslatedLines(Array.isArray(data?.translatedLines) ? data.translatedLines : []);
      }
    } catch {
      setLyricTranslateError(isBn ? 'লিরিক্স অনুবাদ করা যায়নি।' : 'Could not reach lyrics translator.');
    } finally {
      setTranslatingLyrics(false);
    }
  };

  const trackComments = comments.filter((c) => c.trackId === selectedTrackDetail.id);

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(selectedTrackDetail.id, commentText);
    setCommentText('');
  };

  const handleShare = () => {
    if (selectedTrackDetail) {
      openShareModal(selectedTrackDetail);
      return;
    }
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-36">
      <button
        type="button"
        onClick={() => {
          setSelectedTrackDetail(null);
          setActiveTab('home');
        }}
        className="inline-flex items-center gap-2 text-[#9E9EA9] hover:text-white transition-colors text-xs font-semibold cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Discover</span>
      </button>

      {/* Track Hero Card */}
      <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center gap-8">
        <div className="w-48 h-48 md:w-56 md:h-56 rounded-xl overflow-hidden shrink-0 border border-white/[0.1]">
          <CoverArt
            src={selectedTrackDetail.coverUrl}
            alt={selectedTrackDetail.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex-1 space-y-3 text-center md:text-left min-w-0">
          <div className="text-xs text-[#9E9EA9]">
            {selectedTrackDetail.genre} · {selectedTrackDetail.year} ·{' '}
            <span data-no-translate="true" translate="no">{selectedTrackDetail.duration}</span>
          </div>
          <h1
            data-no-translate="true"
            translate="no"
            className="font-display text-3xl md:text-4xl font-bold text-white leading-tight"
          >
            {selectedTrackDetail.title}
          </h1>
          <p className="text-base text-[#D4D4DC] font-medium">
            <span data-no-translate="true" translate="no">{selectedTrackDetail.artist}</span> ·{' '}
            <span data-no-translate="true" translate="no" className="text-[#9E9EA9]">{selectedTrackDetail.album}</span>
          </p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-3">
            <button
              type="button"
              onClick={() => playTrack(selectedTrackDetail)}
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-6 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Full Audio</span>
            </button>

            <button
              type="button"
              onClick={() => switchToVideoMode(selectedTrackDetail)}
              className="bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-white font-medium px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <Youtube className="w-4 h-4 text-[#FF3358]" />
              <span>Watch Video</span>
            </button>

            <button
              type="button"
              onClick={() =>
                isTrackSavedOffline(selectedTrackDetail.id)
                  ? removeOfflineTrack(selectedTrackDetail.id)
                  : downloadTrackForOffline(selectedTrackDetail)
              }
              disabled={downloadingTrackIds[selectedTrackDetail.id] !== undefined}
              className={`border px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
                isTrackSavedOffline(selectedTrackDetail.id)
                  ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.08] text-white'
              }`}
            >
              {downloadingTrackIds[selectedTrackDetail.id] !== undefined ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF3358]" />
                  <span>Saving...</span>
                </>
              ) : isTrackSavedOffline(selectedTrackDetail.id) ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Saved Offline</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Offline</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => hypeTrack(selectedTrackDetail)}
              className="bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 tabular-nums transition-colors cursor-pointer"
            >
              <Flame className="w-4 h-4 text-[#FF3358]" />
              <span>Hype ({selectedTrackDetail.hypeCount})</span>
            </button>

            {selectedTrackDetail.isCreatorUpload && selectedTrackDetail.uploadedByUsername && (
              <span className="px-3 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-[11px] font-semibold text-[#34D399]">
                Uploaded by @{selectedTrackDetail.uploadedByUsername}
                {selectedTrackDetail.isPromoted ? ' · Promoted' : ''}
              </span>
            )}

            <button
              type="button"
              onClick={() => toggleLikeTrack(selectedTrackDetail)}
              aria-label={selectedTrackDetail.isLiked ? 'Unlike song' : 'Like song'}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                selectedTrackDetail.isLiked
                  ? 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF3358]'
                  : 'bg-[#0A0A0D] border-white/[0.08] text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Heart className={`w-4 h-4 ${selectedTrackDetail.isLiked ? 'fill-current' : ''}`} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPlPicker((s) => !s)}
                aria-label="Add to playlist"
                className="p-2.5 rounded-xl bg-[#0A0A0D] border border-white/[0.08] text-[#9E9EA9] hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              {showPlPicker && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowPlPicker(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-12 w-52 bg-[#16161D] border border-white/[0.12] rounded-xl shadow-2xl p-2 z-30 text-left">
                    <div className="px-2 py-1 text-[11px] font-semibold text-[#73737E]">Add to playlist</div>
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          addTrackToPlaylist(pl.id, selectedTrackDetail);
                          setShowPlPicker(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-white hover:bg-white/[0.08] truncate cursor-pointer"
                      >
                        {pl.title}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share track"
              className="p-2.5 rounded-xl bg-[#0A0A0D] border border-white/[0.08] text-[#9E9EA9] hover:text-white transition-colors relative cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              {copied && (
                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-[#10B981] text-black text-[10px] font-bold px-2 py-0.5 rounded">
                  Copied
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsRingtoneOpen(true)}
              className="bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white px-3.5 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Scissors className="w-4 h-4 text-[#FF3358]" />
              <span>30s Ringtone / Clip</span>
            </button>
          </div>
        </div>
      </div>

      {/* Lyrics Section */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Mic2 className="w-4 h-4 text-[#FF3358]" />
            <h2 className="font-display font-bold text-base text-white">Lyrics</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTranslate}
              disabled={translatingLyrics}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                showTranslatedLyrics
                  ? 'bg-[#FF3358] border-[#FF3358] text-white'
                  : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.1] text-white'
              }`}
            >
              {translatingLyrics ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Languages className="w-3.5 h-3.5 text-[#FF3358]" />
              )}
              <span>
                {showTranslatedLyrics
                  ? isBn
                    ? 'মূল লিরিক্স'
                    : 'Translated'
                  : isBn
                  ? 'অর্থ ও অনুবাদ'
                  : `Translate (${targetLangInfo.nativeName})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsQuoteOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>Quote Card</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTrack(selectedTrackDetail);
                setIsCinemaOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/35 text-xs font-semibold text-[#FF6B84] flex items-center gap-1.5 cursor-pointer"
            >
              <Mic2 className="w-3.5 h-3.5" />
              <span>Open Live Karaoke Stage</span>
            </button>
          </div>
        </div>
        {showTranslatedLyrics && lyricMeaning && (
          <div
            data-no-translate="true"
            translate="no"
            className="p-3.5 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#F5F4F0] space-y-1"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF6B84]">
              {isBn ? 'গানের মূল ভাবার্থ' : 'Song Meaning'}
            </div>
            <p className="leading-relaxed text-[#E8E8EF]">{lyricMeaning}</p>
          </div>
        )}
        {lyricTranslateError && (
          <div className="p-2.5 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]">
            {lyricTranslateError}
          </div>
        )}
        {loadingLyrics ? (
          <div className="text-sm text-[#9E9EA9]">Finding lyrics for this song...</div>
        ) : (() => {
          const synced = parseLrcLyrics(selectedTrackDetail.syncedLyrics || '');
          if (synced.length > 0) {
            return (
              <div data-no-translate="true" translate="no" className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {synced.map((line, idx) => (
                  <div key={`${line.time}-${idx}`} className="flex items-baseline gap-3 text-sm text-[#D4D4DC]">
                    <span className="font-mono text-[11px] tabular-nums text-[#73737E] shrink-0">
                      {formatDuration(line.time)}
                    </span>
                    <div className="space-y-0.5">
                      <div>{line.text}</div>
                      {showTranslatedLyrics && translatedLines[idx] && translatedLines[idx] !== line.text && (
                        <div className="text-xs text-[#FF90A3]">{translatedLines[idx]}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          }
          const plain = lyricsText || selectedTrackDetail.lyrics;
          if (plain) {
            if (showTranslatedLyrics && translatedLines.length > 0) {
              return (
                <div data-no-translate="true" translate="no" className="space-y-3 text-sm text-[#D4D4DC] leading-relaxed">
                  {plain
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((origLine, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="text-white">{origLine}</div>
                        {translatedLines[idx] && translatedLines[idx] !== origLine && (
                          <div className="text-xs text-[#FF90A3]">{translatedLines[idx]}</div>
                        )}
                      </div>
                    ))}
                </div>
              );
            }
            return (
              <div data-no-translate="true" translate="no" className="whitespace-pre-line text-sm text-[#D4D4DC] leading-relaxed">
                {plain}
              </div>
            );
          }
          return (
            <div className="text-sm text-[#9E9EA9]">
              No lyrics found for this recording.
            </div>
          );
        })()}
      </section>

      {/* Comments & Community Hype */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-white/[0.08]">
          <MessageSquare className="w-4 h-4 text-[#FF3358]" />
          <h2 className="font-display font-bold text-base text-white">
            Community Comments ({trackComments.length})
          </h2>
        </div>

        <form onSubmit={handleCommentSubmit} className="space-y-3">
          <label htmlFor="track-comment-input" className="sr-only">
            Write a comment
          </label>
          <textarea
            id="track-comment-input"
            required
            rows={3}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Share your thoughts or recommend this track to others..."
            className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2 rounded-xl text-xs transition-colors cursor-pointer"
            >
              Post Comment
            </button>
          </div>
        </form>

        <div className="space-y-3 pt-2">
          {trackComments.length === 0 ? (
            <p className="text-center text-xs text-[#73737E] py-6">
              No comments yet. Be the first listener to start the conversation.
            </p>
          ) : (
            trackComments.map((c) => (
              <div key={c.id} className="bg-[#0A0A0D] p-4 rounded-xl border border-white/[0.06]">
                <div className="flex items-center gap-2.5 mb-1.5">
                  <CoverArt src={c.userAvatar} alt={c.userName} className="w-7 h-7 rounded-full object-cover" />
                  <span className="font-semibold text-xs text-white">{c.userName}</span>
                  <span className="text-[11px] text-[#73737E] ml-auto">{c.timestamp}</span>
                </div>
                <p className="text-sm text-[#D4D4DC] leading-relaxed">{c.content}</p>
              </div>
            ))
          )}
        </div>
      </section>

      <LyricQuoteModal
        track={selectedTrackDetail}
        isOpen={isQuoteOpen}
        onClose={() => setIsQuoteOpen(false)}
      />
      <RingtoneCutterModal
        track={selectedTrackDetail}
        isOpen={isRingtoneOpen}
        onClose={() => setIsRingtoneOpen(false)}
      />
    </div>
  );
};
