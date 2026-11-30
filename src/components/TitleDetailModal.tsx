import React, { useEffect, useState } from 'react';
import {
  X,
  Play,
  Film,
  EyeOff,
  ExternalLink,
  Volume2,
  VolumeX,
  Sparkles,
} from 'lucide-react';
import type { CatalogTitle, ThemeTokens, TitleMetaDetail } from '../types/flix';

interface TitleDetailModalProps {
  title: CatalogTitle;
  theme: ThemeTokens;
  onClose: () => void;
  onPlay: (title: CatalogTitle) => void;
  onHide: (id: string) => void;
}

export const TitleDetailModal: React.FC<TitleDetailModalProps> = ({
  title,
  theme,
  onClose,
  onPlay,
  onHide,
}) => {
  const [meta, setMeta] = useState<TitleMetaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const [muted, setMuted] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPlayingTrailer(false);
    setStatusNote(null);

    const params = new URLSearchParams({
      type: title.type,
      id: title.id,
      ...(title.addonBase ? { addonBase: title.addonBase } : {}),
    });

    fetch(`/api/meta?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: TitleMetaDetail | null) => {
        if (!active || !data) return;
        setMeta(data);
        const firstSeason = data.videos?.[0]?.season ?? 1;
        setSelectedSeason(firstSeason);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [title.id, title.type, title.addonBase]);

  const seasons = Array.from(
    new Set((meta?.videos || []).map((v) => v.season).filter((s) => s > 0))
  ).sort((a, b) => a - b);

  const seasonEpisodes = (meta?.videos || []).filter((v) => v.season === selectedSeason);
  const displayRating = meta?.rating || title.rating;
  const displayRuntime = meta?.runtime || title.runtime;
  const displayDesc = meta?.description || title.description;
  const displayGenres = (meta?.genres?.length ? meta.genres : title.genres) || [];
  const nuvioDeepLink = `nuvio://detail/${title.type}/${encodeURIComponent(title.id)}`;

  const handleWatch = (ep?: { season: number; episode: number; title: string }) => {
    const updated: CatalogTitle = ep
      ? {
          ...title,
          season: ep.season,
          episode: ep.episode,
          episodeLabel: `S${ep.season} · E${ep.episode}`,
        }
      : title;
    onPlay(updated);
    if (meta?.trailerYtId) {
      setPlayingTrailer(true);
      setStatusNote(
        ep
          ? `Added ${title.name} (S${ep.season} E${ep.episode}) to Continue watching`
          : `Added ${title.name} to Continue watching`
      );
    } else {
      setStatusNote(`Added ${title.name} to Continue watching · Nuvio link ready`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 backdrop-blur-md p-4 lg:p-8"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[88vh] overflow-y-auto no-scrollbar rounded-3xl border border-white/15 shadow-2xl bg-[#0B1018]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-black/60 hover:bg-white/20 text-white flex items-center justify-center border border-white/15 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Backdrop / Trailer Header */}
        <div className="relative w-full h-[260px] sm:h-[320px] bg-[#070A10] overflow-hidden">
          {playingTrailer && meta?.trailerYtId ? (
            <>
              <iframe
                title={`${title.name} trailer`}
                src={`https://www.youtube.com/embed/${meta.trailerYtId}?autoplay=1&mute=${
                  muted ? 1 : 0
                }&rel=0&modestbranding=1`}
                allow="autoplay; encrypted-media; fullscreen"
                className="w-full h-full"
              />
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="absolute bottom-4 right-4 z-20 px-3 py-1.5 rounded-full bg-black/70 text-white text-xs flex items-center gap-1.5 border border-white/15 hover:bg-black"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </>
          ) : (
            <>
              {(title.backdrop || title.poster) && (
                <img
                  src={title.backdrop || title.poster || ''}
                  alt={title.name}
                  className="w-full h-full object-cover object-[center_22%]"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(0deg, #0B1018 0%, rgba(11,16,24,0.65) 45%, rgba(11,16,24,0.18) 100%)',
                }}
              />
              <div className="absolute bottom-5 left-6 right-6">
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-[3px] h-3.5 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <span className="text-[11px] font-semibold tracking-[0.22em] text-white/85 uppercase">
                    {title.type === 'series' ? 'SERIES' : 'FILM'}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight drop-shadow">
                  {title.name}
                </h2>
              </div>
            </>
          )}
        </div>

        {/* Body Details */}
        <div className="p-6 lg:p-7 space-y-5">
          {/* Meta & Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm text-white/90">
              {displayRating && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-[#F5C518] text-black text-[10px] font-black leading-none">
                    IMDb
                  </span>
                  <span className="font-semibold">{displayRating}</span>
                </span>
              )}
              {(meta?.year || title.year) && <span>{meta?.year || title.year}</span>}
              {displayRuntime && <span className="text-white/75">{displayRuntime}</span>}
              {displayGenres.length > 0 && (
                <span className="text-white/70">{displayGenres.join(' · ')}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleWatch()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-white text-[#080C12] font-semibold text-sm hover:bg-white/90 transition"
              >
                <Play className="w-4 h-4 fill-current" />
                {title.progress ? 'Resume' : 'Play'}
              </button>

              {meta?.trailerYtId && (
                <button
                  type="button"
                  onClick={() => setPlayingTrailer((p) => !p)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-medium text-sm border border-white/12 transition"
                >
                  <Film className="w-4 h-4" />
                  {playingTrailer ? 'Hide trailer' : 'Watch trailer'}
                </button>
              )}

              <a
                href={nuvioDeepLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/16 text-white/85 text-xs font-medium border border-white/10 transition"
                title="Deep link for Nuvio on Android TV"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in Nuvio
              </a>

              <button
                type="button"
                onClick={() => {
                  onHide(title.id);
                  onClose();
                }}
                className="p-2 rounded-xl bg-white/8 hover:bg-rose-500/20 text-white/70 hover:text-rose-300 border border-white/10 transition"
                title="Hide this title from rows"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
          </div>

          {statusNote && (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-200 text-xs">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}

          {/* Description */}
          {displayDesc && (
            <p className="text-sm text-white/80 leading-relaxed max-w-3xl">{displayDesc}</p>
          )}

          {/* Cast & Crew */}
          {!loading && meta && (meta.director.length > 0 || meta.cast.length > 0 || meta.awards) && (
            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
              {meta.director.length > 0 && (
                <div>
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Director</span>
                  <p className="text-white/90 mt-0.5">{meta.director.join(', ')}</p>
                </div>
              )}
              {meta.cast.length > 0 && (
                <div>
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Cast</span>
                  <p className="text-white/90 mt-0.5">{meta.cast.join(', ')}</p>
                </div>
              )}
              {meta.awards && (
                <div className="sm:col-span-2">
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Awards</span>
                  <p className="text-white/75 mt-0.5">{meta.awards}</p>
                </div>
              )}
            </div>
          )}

          {/* Episodes Picker for Series */}
          {seasons.length > 0 && (
            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Episodes</h3>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {seasons.slice(0, 10).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSeason(s)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                        selectedSeason === s
                          ? 'bg-white text-[#080C12]'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      Season {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto no-scrollbar pr-1">
                {seasonEpisodes.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => handleWatch(ep)}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/8 text-left transition group"
                  >
                    <div className="w-24 h-14 rounded-lg bg-white/10 overflow-hidden shrink-0 relative">
                      {ep.thumbnail ? (
                        <img
                          src={ep.thumbnail}
                          alt={ep.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-white/40 font-semibold">
                          E{ep.episode}
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                        <Play className="w-4 h-4 text-white fill-white" />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">
                        {ep.episode}. {ep.title}
                      </p>
                      {ep.overview && (
                        <p className="text-[11px] text-white/55 line-clamp-2 mt-0.5">
                          {ep.overview}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
