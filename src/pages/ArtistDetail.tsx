import React from 'react';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { CoverArt } from '../components/CoverArt';
import { ArtistPortrait, useArtistPortraitUrl } from '../components/ArtistPortrait';
import { DEFAULT_USER_AVATAR } from '../data/mockMusic';
import { UserCheck, UserPlus, ShieldCheck, Play, Music2, ArrowLeft } from 'lucide-react';

export const ArtistDetail: React.FC = () => {
  const {
    artistProfiles,
    followedArtistIds,
    toggleFollowArtist,
    selectedArtistId,
    tracks,
    playlists,
    setActiveTab,
    setSelectedPlaylistDetail,
    playTrack,
  } = useMusic();

  const artist = artistProfiles[selectedArtistId || ''] || {
    id: selectedArtistId || 'unknown',
    name: selectedArtistId || 'Unknown Artist',
    genre: 'Independent Creator',
    avatarUrl: '/src/assets/images/avatar_studio_portrait_1796479489150.jpg',
    bannerUrl: '/src/assets/images/hero_concert_stage_1796479486847.jpg',
    bio: 'Dedicated independent creator crafting rich immersive soundscapes, live studio sessions, and deep electronic grooves.',
    followersCount: 1420,
    monthlyListeners: 8900,
    isVerified: true,
    topSongIds: [],
  };

  const resolvedArtistPortrait = useArtistPortraitUrl(artist.name);
  const fallbackAvatar = artist.avatarUrl !== DEFAULT_USER_AVATAR ? artist.avatarUrl : '';
  const effectiveAvatar = resolvedArtistPortrait || fallbackAvatar;
  const effectiveBanner =
    resolvedArtistPortrait && (artist.bannerUrl.includes('hero_concert_stage') || !artist.bannerUrl)
      ? resolvedArtistPortrait
      : artist.bannerUrl;

  const isFollowing = followedArtistIds.includes(artist.id);

  const artistTracks = tracks.filter(
    (t) => t.artist.toLowerCase().includes(artist.name.toLowerCase()) || artist.name.toLowerCase().includes(t.artist.toLowerCase())
  );
  const displayTracks = artistTracks.length > 0 ? artistTracks : tracks.slice(0, 4);

  const artistPlaylists = playlists.filter(
    (p) =>
      p.creatorName.toLowerCase() === artist.name.toLowerCase() ||
      p.trackIds.some((id) => artistTracks.some((t) => t.id === id))
  );

  const handlePlayAll = () => {
    if (displayTracks.length > 0) {
      playTrack(displayTracks[0], displayTracks);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      <div className="relative h-44 sm:h-60 md:h-72 w-full rounded-2xl overflow-hidden border border-white/[0.08]">
        <CoverArt
          src={effectiveBanner}
          alt={artist.name}
          className="w-full h-full object-cover object-top brightness-75 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0D] via-[#0A0A0D]/55 to-transparent" />

        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="absolute top-3 left-3 sm:top-5 sm:left-5 z-10 flex items-center gap-2 px-3.5 py-2 bg-black/65 backdrop-blur-md rounded-xl text-xs font-semibold text-[#D4D4DC] hover:text-white border border-white/[0.12] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      <div className="px-1 sm:px-4 -mt-16 sm:-mt-20 relative z-10">
        <div className="flex flex-col md:flex-row items-center md:items-end gap-4 sm:gap-6 pb-6 border-b border-white/[0.08] text-center md:text-left">
          <ArtistPortrait
            artistName={artist.name}
            initialSrc={effectiveAvatar || undefined}
            alt={artist.name}
            className="w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-2xl object-cover object-top ring-4 ring-[#0A0A0D] shadow-2xl bg-[#181820] shrink-0"
            fallbackTextClassName="text-2xl sm:text-3xl"
          />

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-center md:justify-start gap-2 text-xs text-[#9E9EA9]">
              <span className="text-[#FF6B84] font-medium">{artist.genre}</span>
              {artist.isVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#D4D4DC]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FF3358]" />
                    Verified Creator
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white truncate">
              {artist.name}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-1 text-xs sm:text-sm text-[#9E9EA9] tabular-nums">
              <span>
                <strong className="text-white font-semibold">{artist.followersCount.toLocaleString()}</strong> Followers
              </span>
              <span>
                <strong className="text-white font-semibold">{artist.monthlyListeners.toLocaleString()}</strong> Monthly Listeners
              </span>
              <span>
                <strong className="text-white font-semibold">{displayTracks.length}</strong> Tracks
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto pt-2 md:pt-0">
            <button
              type="button"
              onClick={() => toggleFollowArtist(artist.id)}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] ${
                isFollowing
                  ? 'bg-[#1D1D26] text-white hover:bg-[#272732] border border-white/[0.12]'
                  : 'bg-[#FF3358] text-white hover:bg-[#E6294B]'
              }`}
            >
              {isFollowing ? (
                <>
                  <UserCheck className="w-4 h-4 text-[#10B981]" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Follow Artist</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePlayAll}
              className="flex-1 md:flex-none px-5 py-2.5 bg-white text-black hover:bg-[#E5E5EA] text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play All</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 py-6">
          <div className="lg:col-span-2 space-y-6">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white mb-4 flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[#FF3358]" />
                <span>Discography &amp; Releases</span>
              </h2>
              {displayTracks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#121217] border border-white/[0.08] text-center text-xs text-[#9E9EA9]">
                  No tracks available yet for this creator.
                </div>
              ) : (
                <div className="space-y-2">
                  {displayTracks.map((track, idx) => (
                    <TrackRow key={track.id} track={track} index={idx} queueContext={displayTracks} />
                  ))}
                </div>
              )}
            </div>

            {artistPlaylists.length > 0 && (
              <div>
                <h2 className="font-display text-lg font-bold text-white mb-4">Featured Playlists</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {artistPlaylists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistDetail(pl);
                        setActiveTab('playlist');
                      }}
                      className="p-3.5 rounded-2xl bg-[#121217] hover:bg-[#191922] border border-white/[0.08] transition-colors cursor-pointer group flex items-center gap-3.5 text-left"
                    >
                      <CoverArt src={pl.coverUrl} alt={pl.title} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-white group-hover:text-[#FF3358] transition-colors truncate">
                          {pl.title}
                        </h3>
                        <p className="text-xs text-[#9E9EA9] line-clamp-1">{pl.description}</p>
                        <span className="text-[11px] text-[#73737E] mt-0.5 block tabular-nums">
                          {pl.trackIds.length} tracks
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="p-5 sm:p-6 rounded-2xl bg-[#121217] border border-white/[0.08] space-y-4">
              <h3 className="font-display font-bold text-base text-white">About Creator</h3>
              <p className="text-xs sm:text-sm text-[#C5C5CE] leading-relaxed">{artist.bio}</p>

              <div className="pt-4 border-t border-white/[0.08] space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#9E9EA9]">Primary Genre</span>
                  <span className="text-white font-medium text-right">{artist.genre}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#9E9EA9]">Studio Playback</span>
                  <span className="text-[#FF6B84] font-medium text-right">Audio + Video Ready</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
