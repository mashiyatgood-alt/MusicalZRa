import React, { useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { X, Users, Copy, Check, Radio, LogOut, Play, Send, ListPlus, Trash2, MessageSquare } from 'lucide-react';
import { CoverArt } from './CoverArt';

const JAM_EMOJIS = ['🔥', '❤️', '👏', '🎸'];

export const JamModal: React.FC = () => {
  const {
    uiLang,
    currentTrack,
    isPlaying,
    jamRoom,
    isJamHost,
    isJamModalOpen,
    setIsJamModalOpen,
    createJamRoom,
    joinJamRoom,
    leaveJamRoom,
    sendJamReaction,
    addTrackToJamQueue,
    removeTrackFromJamQueue,
    playTrackFromJamQueue,
    sendJamChatMessage,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [chatInput, setChatInput] = useState('');

  if (!isJamModalOpen) return null;

  const shareUrl = jamRoom
    ? `${window.location.origin}${window.location.pathname}?jam=${encodeURIComponent(jamRoom.code)}`
    : '';

  const handleCreate = async () => {
    setJoinError(null);
    setIsBusy(true);
    await createJamRoom();
    setIsBusy(false);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    if (!joinCodeInput.trim()) {
      setJoinError(isBn ? 'বন্ধুর দেওয়া ৬ সংখ্যার কোড লিখুন।' : 'Enter a 6-character Jam code.');
      return;
    }
    setIsBusy(true);
    const res = await joinJamRoom(joinCodeInput);
    setIsBusy(false);
    if (!res.ok) {
      setJoinError(res.error || (isBn ? 'রুম পাওয়া যায়নি।' : 'Could not find that Jam room.'));
    } else {
      setJoinCodeInput('');
    }
  };

  const handleCopyInvite = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const msg = chatInput;
    setChatInput('');
    await sendJamChatMessage(msg);
  };

  const jamQueue = jamRoom?.queue || [];
  const jamMessages = jamRoom?.messages || [];

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'লাইভ জ্যাম পার্টি রুম' : 'Live Listening Party'}
      onClick={() => setIsJamModalOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-[#121217] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden text-[#F5F4F0] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 flex items-center justify-center">
              <Users className="w-4 h-4 text-[#FF3358]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">
                {isBn ? 'বন্ধুদের সাথে একসাথে শুনুন' : 'Live Listening Party'}
              </h2>
              <p className="text-[11px] text-[#9E9EA9]">
                {isBn ? 'একসাথে গান, শেয়ার্ড কিউ, লাইভ চ্যাট ও রিঅ্যাকশন' : 'Synced playback, shared queue & live party chat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsJamModalOpen(false)}
            aria-label="Close Jam Modal"
            className="p-2 rounded-lg text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {!jamRoom ? (
            <>
              <div className="bg-[#17171F] border border-white/[0.08] rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-white">
                  {isBn ? '১. নতুন পার্টি রুম শুরু করুন' : '1. Host a New Jam Room'}
                </div>
                <p className="text-xs text-[#9E9EA9] leading-relaxed">
                  {currentTrack
                    ? isBn
                      ? `এখন চলমান গান (${currentTrack.title}) সবার সাথে সিঙ্ক হবে।`
                      : `Share a link to sync "${currentTrack.title}" with friends live.`
                    : isBn
                    ? 'একটি রুম কোড তৈরি করুন, তারপর যেকোনো গান চালালেই বন্ধুদের কাছেও চলবে।'
                    : 'Create a room code, then any track you play syncs automatically.'}
                </p>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={isBusy}
                  className="w-full bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold py-2.5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  <span>{isBn ? 'পার্টি শুরু করুন ও লিংক পান' : 'Start Listening Party'}</span>
                </button>
              </div>

              <form onSubmit={handleJoin} className="bg-[#17171F] border border-white/[0.08] rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-white">
                  {isBn ? '২. বন্ধুর কোড দিয়ে জয়েন করুন' : '2. Join a Friend’s Room'}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    maxLength={8}
                    placeholder={isBn ? 'যেমন: AB12CD' : 'Enter room code (e.g. AB12CD)'}
                    className="flex-1 bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                  />
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="bg-white text-black hover:bg-white/90 font-semibold px-4 py-2.5 rounded-xl text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {isBn ? 'জয়েন' : 'Join'}
                  </button>
                </div>
                {joinError && <p className="text-xs text-[#FF8599]">{joinError}</p>}
              </form>
            </>
          ) : (
            <div className="space-y-4">
              {/* Active Room Code & Share Link */}
              <div className="bg-[#17171F] border border-[#FF3358]/35 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#FF6B84] uppercase tracking-wider">
                      {isJamHost
                        ? isBn
                          ? 'আপনি হোস্ট · লাইভ সিঙ্ক চালু'
                          : 'Hosting · Live Sync Active'
                        : isBn
                        ? `হোস্ট: ${jamRoom.hostName}`
                        : `Joined · Host: ${jamRoom.hostName}`}
                    </div>
                    <div
                      data-no-translate="true"
                      translate="no"
                      className="font-mono text-2xl font-bold text-white tracking-widest mt-0.5"
                    >
                      {jamRoom.code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? (isBn ? 'কপি হয়েছে' : 'Copied!') : isBn ? 'লিংক কপি' : 'Copy Link'}</span>
                  </button>
                </div>
                <div
                  data-no-translate="true"
                  translate="no"
                  className="text-[11px] text-[#9E9EA9] truncate font-mono bg-[#0A0A0D] px-2.5 py-1.5 rounded-lg border border-white/[0.06]"
                >
                  {shareUrl}
                </div>
              </div>

              {/* Synced Track Display */}
              <div className="bg-[#17171F] border border-white/[0.08] rounded-xl p-3.5 flex items-center gap-3">
                {jamRoom.track ? (
                  <>
                    <CoverArt
                      src={jamRoom.track.coverUrl}
                      alt={jamRoom.track.title}
                      className="w-12 h-12 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold text-[#FF6B84] uppercase tracking-wider">
                        {jamRoom.isPlaying || isPlaying
                          ? isBn
                            ? 'একসাথে চলছে'
                            : 'Playing Together'
                          : isBn
                          ? 'বিরতি (Paused)'
                          : 'Paused'}
                      </div>
                      <div
                        data-no-translate="true"
                        translate="no"
                        className="text-sm font-bold text-white truncate"
                      >
                        {jamRoom.track.title}
                      </div>
                      <div
                        data-no-translate="true"
                        translate="no"
                        className="text-xs text-[#9E9EA9] truncate"
                      >
                        {jamRoom.track.artist}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2.5 text-xs text-[#9E9EA9] py-2">
                    <Play className="w-4 h-4 text-[#FF3358]" />
                    <span>
                      {isBn
                        ? 'যেকোনো একটি গান চালালেই সবার ফোনে সিঙ্ক হবে!'
                        : 'Play any song to broadcast it live to everyone in the room!'}
                    </span>
                  </div>
                )}
              </div>

              {/* Shared Collaborative Party Queue */}
              <div className="bg-[#17171F] border border-white/[0.08] rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <ListPlus className="w-3.5 h-3.5 text-[#FF3358]" />
                    <span>{isBn ? `শেয়ার্ড পার্টি কিউ (${jamQueue.length})` : `Shared Party Queue (${jamQueue.length})`}</span>
                  </div>
                  {currentTrack && !jamQueue.some((t) => t.id === currentTrack.id) && (
                    <button
                      type="button"
                      onClick={() => addTrackToJamQueue(currentTrack)}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-semibold text-white cursor-pointer"
                    >
                      + {isBn ? 'বর্তমান গান যোগ' : 'Queue Current'}
                    </button>
                  )}
                </div>

                {jamQueue.length === 0 ? (
                  <p className="text-[11px] text-[#8E8E9B]">
                    {isBn
                      ? 'যেকোনো গানের + মেনু থেকে "Add to Jam Queue" চাপলে এখানে জমা হবে।'
                      : 'Add any song via a track menu (+ -> Add to Jam Queue) so friends can line up tracks together.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {jamQueue.map((qt) => (
                      <div key={qt.id} className="flex items-center justify-between gap-2 bg-[#0A0A0D] px-2.5 py-1.5 rounded-lg border border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => playTrackFromJamQueue(qt)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Play className="w-3 h-3 text-[#FF3358] shrink-0 fill-current" />
                          <div data-no-translate="true" translate="no" className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">{qt.title}</div>
                            <div className="text-[10px] text-[#9E9EA9] truncate">{qt.artist}</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTrackFromJamQueue(qt.id)}
                          aria-label={`Remove ${qt.title}`}
                          className="p-1 text-[#73737E] hover:text-[#FF3358] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Chat + Emoji Reactions */}
              <div className="bg-[#17171F] border border-white/[0.08] rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#D4D4DC]">
                    <MessageSquare className="w-3.5 h-3.5 text-[#FF3358]" />
                    <span>{isBn ? 'লাইভ চ্যাট ও রিঅ্যাকশন' : 'Live Party Chat & Reactions'}</span>
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {JAM_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => sendJamReaction(emoji)}
                      className="py-1.5 rounded-xl bg-[#0A0A0D] hover:bg-white/[0.08] border border-white/[0.08] text-base transition-transform active:scale-95 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                {(jamMessages.length > 0 || jamRoom.reactions.length > 0) && (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pt-2 border-t border-white/[0.06]">
                    {jamMessages.slice(-8).map((m) => (
                      <div key={m.id} className="text-xs text-[#E2E2EA] bg-[#0A0A0D]/70 px-2.5 py-1.5 rounded-lg">
                        <span className="font-semibold text-[#FF6B84] mr-1.5">{m.user}:</span>
                        <span>{m.text}</span>
                      </div>
                    ))}
                    {jamRoom.reactions.slice(-3).reverse().map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-[11px] text-[#9E9EA9]">
                        <span>
                          <span className="mr-1.5">{r.emoji}</span>
                          <span className="font-medium text-[#D4D4DC]">{r.user}</span>
                        </span>
                        <span className="text-[10px] text-[#5C5C66] font-mono">
                          {new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={isBn ? 'বন্ধুদের বার্তা লিখুন...' : 'Say something to the party...'}
                    maxLength={200}
                    className="flex-1 bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                  />
                  <button
                    type="submit"
                    aria-label="Send Jam message"
                    className="px-3 py-2 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <button
                type="button"
                onClick={leaveJamRoom}
                className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-[#FF3358]/20 border border-white/[0.08] hover:border-[#FF3358]/40 text-xs font-semibold text-[#E2E2EA] hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isBn ? 'পার্টি রুম ছাড়ুন' : 'Leave Listening Party'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

