import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Play,
  Film,
  EyeOff,
  ExternalLink,
  Volume2,
  VolumeX,
  Sparkles,
  Tv,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type {
  CatalogTitle,
  IptvMatchInfo,
  SaimoChannelSource,
  SaimoEpisode,
  ThemeTokens,
  TitleMetaDetail,
} from '../types/flix';
import { HlsPlayer } from './HlsPlayer';

interface TitleDetailModalProps {
  title: CatalogTitle;
  theme: ThemeTokens;
  onClose: () => void;
  onPlay: (title: CatalogTitle) => void;
  onHide: (id: string) => void;
}

interface IptvCheckResult {
  found: boolean;
  match: IptvMatchInfo | null;
  sources?: { dub: string[]; leg: string[] };
  episodes?: SaimoEpisode[];
  ptTitle?: string | null;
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

  // IPTV Catalog Verification & Direct Player State
  const [iptvChecking, setIptvChecking] = useState(true);
  const [iptvResult, setIptvResult] = useState<IptvCheckResult | null>(null);
  const [iptvAudioPref, setIptvAudioPref] = useState<'dub' | 'leg'>('dub');
  const [iptvSeason, setIptvSeason] = useState(1);
  const [activeIptvPlayback, setActiveIptvPlayback] = useState<{
    title: string;
    subtitle: string;
    sources: SaimoChannelSource[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPlayingTrailer(false);
    setStatusNote(null);
    setActiveIptvPlayback(null);
    setIptvChecking(true);
    setIptvResult(null);

    const metaParams = new URLSearchParams({
      type: title.type,
      id: title.id,
      ...(title.addonBase ? { addonBase: title.addonBase } : {}),
    });

    fetch(`/api/meta?${metaParams.toString()}`)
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

    // Deep-check whether this movie/series exists in the IPTV catalog (Saimo VOD + M3U playlists)
    const matchParams = new URLSearchParams({
      title: title.name,
      type: title.type === 'series' ? 'series' : 'movie',
    });
    if (title.originalName) matchParams.set('originalTitle', title.originalName);
    if (title.id.startsWith('tt')) matchParams.set('imdbId', title.id);
    if (title.year) matchParams.set('year', title.year);

    fetch(`/api/iptv/match?${matchParams.toString()}`)
      .then((r) => (r.ok ? r.json() : { found: false, match: null }))
      .then((data: IptvCheckResult) => {
        if (!active) return;
        setIptvResult(data);
        if (data.episodes && data.episodes.length > 0) {
          setIptvSeason(data.episodes[0].season);
        }
      })
      .catch(() => {
        if (active) setIptvResult({ found: false, match: null });
      })
      .finally(() => {
        if (active) setIptvChecking(false);
      });

    return () => {
      active = false;
    };
  }, [title.id, title.type, title.addonBase, title.name, title.originalName, title.year]);

  const seasons = useMemo(
    () =>
      Array.from(
        new Set((meta?.videos || []).map((v) => v.season).filter((s) => s > 0))
      ).sort((a, b) => a - b),
    [meta?.videos]
  );

  const iptvSeasons = useMemo(
    () =>
      Array.from(
        new Set((iptvResult?.episodes || []).map((e) => e.season))
      ).sort((a, b) => a - b),
    [iptvResult?.episodes]
  );

  const iptvSeasonEpisodes = useMemo(
    () => (iptvResult?.episodes || []).filter((e) => e.season === iptvSeason),
    [iptvResult?.episodes, iptvSeason]
  );

  const seasonEpisodes = (meta?.videos || []).filter((v) => v.season === selectedSeason);
  const displayName = meta?.name || iptvResult?.ptTitle || title.name;
  const displayRating = meta?.rating || title.rating;
  const displayRuntime = meta?.runtime || title.runtime;
  const displayDesc = meta?.description || title.description;
  const displayGenres = (meta?.genres?.length ? meta.genres : title.genres) || [];
  const nuvioDeepLink = `nuvio://detail/${title.type}/${encodeURIComponent(title.id)}`;

  const dubCount = iptvResult?.sources?.dub?.length || 0;
  const legCount = iptvResult?.sources?.leg?.length || 0;
  const hasIptvPlayable =
    Boolean(iptvResult?.found) &&
    (title.type === 'series'
      ? (iptvResult?.episodes?.length || 0) > 0
      : dubCount > 0 || legCount > 0);

  const playIptvMovie = (lang: 'dub' | 'leg') => {
    const urls = lang === 'dub' ? iptvResult?.sources?.dub || [] : iptvResult?.sources?.leg || [];
    if (urls.length === 0) return;
    setPlayingTrailer(false);
    onPlay(title);
    setActiveIptvPlayback({
      title: iptvResult?.match?.title || displayName,
      subtitle: `${lang === 'dub' ? 'Dublado' : 'Legendado'} · Catálogo IPTV`,
      sources: urls.map((url, idx) => ({
        url,
        label: `${lang === 'dub' ? 'Dublado' : 'Legendado'} #${idx + 1}`,
      })),
    });
    setStatusNote(`Reproduzindo direto do catálogo IPTV (${lang === 'dub' ? 'Dublado' : 'Legendado'}).`);
  };

  const playIptvEpisode = (ep: SaimoEpisode) => {
    const primary = iptvAudioPref === 'dub' ? ep.dub : ep.leg;
    const fallback = iptvAudioPref === 'dub' ? ep.leg : ep.dub;
    const urls = primary.length > 0 ? primary : fallback;
    if (urls.length === 0) return;
    setPlayingTrailer(false);
    onPlay({
      ...title,
      season: ep.season,
      episode: ep.episode,
      episodeLabel: `T${ep.season} · E${ep.episode}`,
    });
    setActiveIptvPlayback({
      title: `${iptvResult?.match?.title || displayName} — T${ep.season} E${ep.episode}`,
      subtitle: `${primary.length > 0 ? (iptvAudioPref === 'dub' ? 'Dublado' : 'Legendado') : 'Alternativo'} · Catálogo IPTV`,
      sources: urls.map((url, idx) => ({ url, label: `Fonte ${idx + 1}` })),
    });
    setStatusNote(`Reproduzindo Temporada ${ep.season}, Episódio ${ep.episode} pelo IPTV.`);
  };

  const handleWatch = (ep?: { season: number; episode: number; title: string }) => {
    // If available in IPTV, play directly in the built-in player!
    if (hasIptvPlayable) {
      if (title.type === 'series' && iptvResult?.episodes?.length) {
        const targetEp = ep
          ? iptvResult.episodes.find(
              (e) => e.season === ep.season && e.episode === ep.episode
            ) || iptvResult.episodes[0]
          : iptvResult.episodes[0];
        if (targetEp) {
          playIptvEpisode(targetEp);
          return;
        }
      } else if (dubCount > 0) {
        playIptvMovie('dub');
        return;
      } else if (legCount > 0) {
        playIptvMovie('leg');
        return;
      }
    }

    const updated: CatalogTitle = ep
      ? {
          ...title,
          season: ep.season,
          episode: ep.episode,
          episodeLabel: `T${ep.season} · E${ep.episode}`,
        }
      : title;
    onPlay(updated);
    if (meta?.trailerYtId) {
      setPlayingTrailer(true);
      setStatusNote(
        ep
          ? `${displayName} (T${ep.season} E${ep.episode}) adicionado em Continuar assistindo`
          : `${displayName} adicionado em Continuar assistindo`
      );
    } else {
      setStatusNote(`${displayName} adicionado em Continuar assistindo · Link Nuvio pronto`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 backdrop-blur-md p-4 lg:p-8"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto no-scrollbar rounded-3xl border border-white/15 shadow-2xl bg-[#0B1018]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar detalhes"
          className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-black/60 hover:bg-white/20 text-white flex items-center justify-center border border-white/15 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Backdrop / Built-in IPTV Player / Trailer Header */}
        <div className="relative w-full h-[260px] sm:h-[340px] bg-[#070A10] overflow-hidden">
          {activeIptvPlayback ? (
            <HlsPlayer
              sources={activeIptvPlayback.sources}
              title={activeIptvPlayback.title}
              subtitle={activeIptvPlayback.subtitle}
              poster={title.backdrop || title.poster}
              className="w-full h-full"
            />
          ) : playingTrailer && meta?.trailerYtId ? (
            <>
              <iframe
                title={`Trailer de ${displayName}`}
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
                {muted ? 'Ativar som' : 'Mudo'}
              </button>
            </>
          ) : (
            <>
              {(title.backdrop || title.poster) && (
                <img
                  src={title.backdrop || title.poster || ''}
                  alt={displayName}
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
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className="w-[3px] h-3.5 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <span className="text-[11px] font-semibold tracking-[0.22em] text-white/85 uppercase">
                    {title.type === 'series' ? 'SÉRIE' : 'FILME'}
                  </span>
                  {iptvChecking ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-white/75 text-[10px] font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Verificando no catálogo IPTV...
                    </span>
                  ) : hasIptvPlayable ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                      Disponível no catálogo IPTV
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/12 text-white/60 text-[10px] font-medium">
                      <AlertCircle className="w-3 h-3" />
                      Não encontrado no IPTV
                    </span>
                  )}
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight drop-shadow">
                  {displayName}
                </h2>
                {title.originalName && title.originalName !== displayName && (
                  <p className="text-xs text-white/55 mt-0.5">
                    Título original: {title.originalName}
                  </p>
                )}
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
              {hasIptvPlayable && title.type !== 'series' ? (
                <>
                  {dubCount > 0 && (
                    <button
                      type="button"
                      onClick={() => playIptvMovie('dub')}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-400 text-[#080C12] font-semibold text-sm hover:bg-emerald-300 transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Assistir Dublado ({dubCount})
                    </button>
                  )}
                  {legCount > 0 && (
                    <button
                      type="button"
                      onClick={() => playIptvMovie('leg')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#080C12] font-semibold text-sm hover:bg-white/90 transition"
                    >
                      <Tv className="w-4 h-4" />
                      Assistir Legendado ({legCount})
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleWatch()}
                  className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl font-semibold text-sm transition ${
                    hasIptvPlayable
                      ? 'bg-emerald-400 text-[#080C12] hover:bg-emerald-300'
                      : 'bg-white text-[#080C12] hover:bg-white/90'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {hasIptvPlayable
                    ? 'Assistir no IPTV'
                    : title.progress
                    ? 'Continuar'
                    : 'Assistir'}
                </button>
              )}

              {meta?.trailerYtId && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveIptvPlayback(null);
                    setPlayingTrailer((p) => !p);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-medium text-sm border border-white/12 transition"
                >
                  <Film className="w-4 h-4" />
                  {playingTrailer ? 'Ocultar trailer' : 'Assistir trailer'}
                </button>
              )}

              <a
                href={nuvioDeepLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/16 text-white/85 text-xs font-medium border border-white/10 transition"
                title="Abrir este título no app Nuvio (Android TV)"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir no Nuvio
              </a>

              <button
                type="button"
                onClick={() => {
                  onHide(title.id);
                  onClose();
                }}
                className="p-2 rounded-xl bg-white/8 hover:bg-rose-500/20 text-white/70 hover:text-rose-300 border border-white/10 transition"
                title="Ocultar este título das fileiras"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* IPTV Match Status Banner */}
          {!iptvChecking && iptvResult?.found && iptvResult.match && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-400/30 text-xs">
              <div className="flex items-center gap-2 text-emerald-100">
                <Tv className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  Encontrado no catálogo IPTV:{' '}
                  <strong className="text-white">{iptvResult.match.title}</strong>{' '}
                  <span className="text-emerald-300/80">
                    ({iptvResult.match.source === 'm3u' ? 'Minha lista M3U' : 'Saimo VOD'})
                  </span>
                </span>
              </div>
              {activeIptvPlayback && (
                <button
                  type="button"
                  onClick={() => setActiveIptvPlayback(null)}
                  className="text-emerald-200 hover:underline text-[11px]"
                >
                  Fechar player
                </button>
              )}
            </div>
          )}

          {statusNote && (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/15 border border-sky-400/25 text-sky-200 text-xs">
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
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Direção</span>
                  <p className="text-white/90 mt-0.5">{meta.director.join(', ')}</p>
                </div>
              )}
              {meta.cast.length > 0 && (
                <div>
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Elenco</span>
                  <p className="text-white/90 mt-0.5">{meta.cast.join(', ')}</p>
                </div>
              )}
              {meta.awards && (
                <div className="sm:col-span-2">
                  <span className="text-white/45 uppercase tracking-wider text-[10px]">Prêmios</span>
                  <p className="text-white/75 mt-0.5">{meta.awards}</p>
                </div>
              )}
            </div>
          )}

          {/* IPTV Series Episodes Picker (plays directly in HlsPlayer!) */}
          {iptvSeasons.length > 0 && (
            <div className="pt-3 border-t border-emerald-400/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-emerald-200 flex items-center gap-2">
                  <Tv className="w-4 h-4 text-emerald-400" />
                  Episódios disponíveis no IPTV
                </h3>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {iptvSeasons.slice(0, 12).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setIptvSeason(s)}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                          iptvSeason === s
                            ? 'bg-emerald-400 text-[#080C12] font-semibold'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        Temporada {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-full text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIptvAudioPref('dub')}
                      className={`px-2.5 py-0.5 rounded-full font-medium transition ${
                        iptvAudioPref === 'dub' ? 'bg-white text-[#080C12]' : 'text-white/75'
                      }`}
                    >
                      Dublado
                    </button>
                    <button
                      type="button"
                      onClick={() => setIptvAudioPref('leg')}
                      className={`px-2.5 py-0.5 rounded-full font-medium transition ${
                        iptvAudioPref === 'leg' ? 'bg-white text-[#080C12]' : 'text-white/75'
                      }`}
                    >
                      Legendado
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto no-scrollbar pr-1">
                {iptvSeasonEpisodes.map((ep) => {
                  const hasStream = ep.dub.length > 0 || ep.leg.length > 0;
                  return (
                    <button
                      key={`iptv-${ep.season}-${ep.episode}`}
                      type="button"
                      disabled={!hasStream}
                      onClick={() => playIptvEpisode(ep)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/20 text-left transition disabled:opacity-40"
                    >
                      <div>
                        <p className="text-xs font-semibold text-white">Episódio {ep.episode}</p>
                        <p className="text-[10px] text-emerald-200/80">
                          {ep.dub.length > 0 ? 'DUB' : ''}
                          {ep.dub.length > 0 && ep.leg.length > 0 ? ' · ' : ''}
                          {ep.leg.length > 0 ? 'LEG' : ''}
                        </p>
                      </div>
                      <Play className="w-3.5 h-3.5 text-emerald-300" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Metadata Episodes Picker for Series (fallback when not in IPTV) */}
          {seasons.length > 0 && iptvSeasons.length === 0 && (
            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Episódios</h3>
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
                      Temporada {s}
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
