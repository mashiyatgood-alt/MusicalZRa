import React, { useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { Sparkles, X, Loader2 } from 'lucide-react';

export const AIPromptModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { generateAIDJPlaylist, isGeneratingAI } = useMusic();
  const [prompt, setPrompt] = useState('');
  const [mood, setMood] = useState('Chill & Ambient');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const moods = [
    'Chill & Ambient',
    'High Energy Workout',
    'Late Night Focus',
    'Bangla Indie & Acoustic',
    'Synthwave & Electronic',
    'Global Pop Hits',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setErrorMsg(null);
    try {
      await generateAIDJPlaylist(prompt, mood);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not generate AI playlist.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-dj-title"
    >
      <div className="relative w-full max-w-lg bg-[#121217] border border-white/[0.1] rounded-2xl p-6 md:p-8 shadow-2xl text-[#F5F4F0]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI DJ modal"
          className="absolute top-5 right-5 text-[#9E9EA9] hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358]">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 id="ai-dj-title" className="font-display text-xl font-bold text-white">
              AI DJ Curator
            </h2>
            <p className="text-xs text-[#9E9EA9]">
              Describe a vibe and curate real playable tracks automatically
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF6B84]">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="ai-prompt-input" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              Describe the sound or scene
            </label>
            <textarea
              id="ai-prompt-input"
              required
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Rainy evening acoustic and indie songs for studying..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#C5C5CE] mb-2">Mood preset</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {moods.map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMood(m)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors border cursor-pointer ${
                    mood === m
                      ? 'bg-[#FF3358] text-white border-[#FF3358]'
                      : 'bg-[#0A0A0D] text-[#9E9EA9] border-white/[0.08] hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGeneratingAI}
            className="w-full bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm disabled:opacity-50 cursor-pointer"
          >
            {isGeneratingAI ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Curating playable tracks...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Build AI Playlist</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
