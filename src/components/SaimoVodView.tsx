import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Play,
  Film,
  Tv,
  X,
  Loader2,
  ListFilter,
  Sparkles,
} from 'lucide-react';
import type {
  SaimoChannelSource,
  SaimoEpisode,
  SaimoVodItem,
  ThemeTokens,
} from '../types/flix';
import { HlsPlayer } from './HlsPlayer';

interface SaimoVodViewProps {
  mode: 'filmes' | 'series';
  theme: ThemeTokens;
}

interface CatOption {
  id: string;
  label: string;
  count: number;
}

const ALPHABET = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

export const SaimoVodView: React.FC<SaimoVodViewProps> = ({ mode, theme }) => {
  const [shelves, setShelves] = useState<CatOption[]>([]);
  const [specials, setSpecials] = useState<CatOption[]>([]);
  const [genres, setGenres] = useState<CatOption[]>([]);
  const [activeCat, setActiveCat] = useState<string>('all');
  const [showAZ, setShowAZ] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const [items, setItems] = useState<SaimoVodItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected title modal (Stream resolver + Episode selector + Built-in HLS Player)
  const [selected, setSelected] = useState<SaimoVodItem | null>(null);
  const [resolving, setResolving] = useState(false);
  const [movieStreams, setMovieStreams] = useState<{ dub: string[]; leg: string[] } | null>(null);
  const [episodes, setEpisodes] = useState<SaimoEpisode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [audioPref, setAudioPref] = useState<'dub' | 'leg'>('dub');
  const [activePlayback, setActivePlayback] = useState<{
    title: string;
    subtitle: string;
    sources: SaimoChannelSource[];
  } | null>(null);

  useEffect(() => {
    setActiveCat('all');
    setQuery('');
    setSelected(null);
    setActivePlayback(null);
    fetch(`/api/iptv/categories?source=${mode}`)
      .then((r) => r.json())
      .then((data) => {
        setShelves(data?.shelves || []);
        setSpecials(data?.specials || []);
        setGenres(data?.genres || []);
      })
      .catch(() => {});
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ source: mode, category: activeCat });
      if (query.trim()) params.set('q', query.trim());
      fetch(`/api/iptv/items?${params.toString()}`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled) setItems(data?.items || []);
        })
        .catch(() => {
          if (!cancelled) setItems([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 240 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, activeCat, query]);

  const handleSelectItem = async (item: SaimoVodItem) => {
    setSelected(item);
    setResolving(true);
    setMovieStreams(null);
    setEpisodes([]);
    setActivePlayback(null);

    try {
      if (item.type === 'movie') {
        if (item.sources && (item.sources.dub.length > 0 || item.sources.leg.length > 0)) {
          setMovieStreams(item.sources);
        } else {
          const res = await fetch(
            `/api/iptv/resolve?title=${encodeURIComponent(item.title)}&letter=${encodeURIComponent(item.letter)}`
          );
          const data = await res.json();
          setMovieStreams(data?.sources || { dub: [], leg: [] });
        }
      } else {
        const params = new URLSearchParams({ title: item.title, letter: item.letter });
        if (item.shard !== undefined) params.set('shard', String(item.shard));
        const res = await fetch(`/api/iptv/episodes?${params.toString()}`);
        const data = await res.json();
        const eps: SaimoEpisode[] = data?.episodes || [];
        setEpisodes(eps);
        setSelectedSeason(eps[0]?.season ?? 1);
      }
    } catch {
      // Handled by empty state
    } finally {
      setResolving(false);
    }
  };

  const playMovie = (lang: 'dub' | 'leg') => {
    if (!selected || !movieStreams) return;
    const urls = lang === 'dub' ? movieStreams.dub : movieStreams.leg;
    if (urls.length === 0) return;
    setActivePlayback({
      title: selected.title,
      subtitle: lang === 'dub' ? 'Dublado' : 'Legendado',
      sources: urls.map((url, idx) => ({
        url,
        label: `${lang === 'dub' ? 'Dub' : 'Leg'} #${idx + 1}`,
      })),
    });
  };

  const playEpisode = (ep: SaimoEpisode) => {
    if (!selected) return;
    const primary = audioPref === 'dub' ? ep.dub : ep.leg;
    const fallback = audioPref === 'dub' ? ep.leg : ep.dub;
    const urls = primary.length > 0 ? primary : fallback;
    if (urls.length === 0) return;
    setActivePlayback({
      title: `${selected.title} — T${ep.season} E${ep.episode}`,
      subtitle: primary.length > 0 ? (audioPref === 'dub' ? 'Dublado' : 'Legendado') : 'Alternativo',
      sources: urls.map((url, idx) => ({ url, label: `Fonte ${idx + 1}` })),
    });
  };

  const seasons = useMemo(
    () => Array.from(new Set(episodes.map((e) => e.season))).sort((a, b) => a - b),
    [episodes]
  );
  const seasonEpisodes = useMemo(
    () => episodes.filter((e) => e.season === selectedSeason),
    [episodes, selectedSeason]
  );

  const chipList: CatOption[] = [
    { id: 'all', label: 'Destaques', count: 0 },
    ...shelves,
    ...specials,
    ...genres,
  ];

  return (
    <div className="px-7 lg:px-11 pt-2 pb-10">
      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1">
          {chipList.map((c) => {
            const active = activeCat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCat(c.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'bg-white text-[#080C12] font-semibold'
                    : 'bg-black/40 text-white/80 hover:bg-white/15 border border-white/10'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAZ((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
              showAZ || activeCat.startsWith('az:')
                ? 'bg-white text-[#080C12] border-white'
                : 'bg-black/40 text-white/85 border-white/15 hover:bg-white/15'
            }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            <span>A–Z</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
              searchOpen || query
                ? 'bg-white text-[#080C12] border-white'
                : 'bg-black/40 text-white/85 border-white/15 hover:bg-white/15'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Buscar</span>
          </button>
        </div>
      </div>

      {/* Optional A-Z Bar */}
      {showAZ && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3 p-2.5 rounded-2xl bg-black/45 border border-white/10">
          {ALPHABET.map((letter) => {
            const id = `az:${letter}`;
            const active = activeCat === id;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => setActiveCat(id)}
                className={`w-8 h-8 rounded-lg text-xs font-semibold transition ${
                  active
                    ? 'bg-white text-[#080C12]'
                    : 'bg-white/8 text-white/80 hover:bg-white/20'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Search Input */}
      {searchOpen && (
        <div className="mb-4">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Filtrar ${mode === 'filmes' ? 'filmes' : 'séries'} nesta categoria...`}
            className="w-full max-w-md px-3.5 py-2 rounded-xl bg-black/55 border border-white/20 text-sm text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          />
        </div>
      )}

      {/* Poster Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-white/8 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 text-center text-sm text-white/55">
          Nenhum título encontrado nesta seleção. Tente outra categoria ou letra A–Z.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectItem(item)}
              className="group text-left focus:outline-none"
            >
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#121826] border border-white/10 group-hover:ring-2 group-hover:ring-white transition shadow-lg">
                {item.poster ? (
                  <img
                    src={item.poster}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-[#1C2538] to-[#0B0F18]">
                    {item.type === 'series' ? (
                      <Tv className="w-7 h-7 text-white/30 mb-2" />
                    ) : (
                      <Film className="w-7 h-7 text-white/30 mb-2" />
                    )}
                    <span className="text-xs font-semibold text-white/85 line-clamp-3">
                      {item.title}
                    </span>
                  </div>
                )}
                {item.year && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-white">
                    {item.year}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs font-medium text-white truncate">{item.title}</p>
            </button>
          ))}
        </div>
      )}

      {/* Title Player / Episode Picker Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-4 lg:p-8"
          onClick={() => {
            setSelected(null);
            setActivePlayback(null);
          }}
        >
          <div
            className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto no-scrollbar rounded-3xl border border-white/15 bg-[#0B1018] shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-[3px] h-3.5 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-white/70">
                    {selected.type === 'series' ? 'Série Saimo VOD' : 'Filme Saimo VOD'}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setActivePlayback(null);
                }}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Active Video Player */}
            {activePlayback && (
              <div className="mb-5 rounded-2xl overflow-hidden border border-white/15 aspect-video bg-black">
                <HlsPlayer
                  sources={activePlayback.sources}
                  title={activePlayback.title}
                  subtitle={activePlayback.subtitle}
                  poster={selected.poster}
                  className="w-full h-full"
                />
              </div>
            )}

            {resolving ? (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-white/65">
                <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
                Buscando fontes Dublado / Legendado...
              </div>
            ) : selected.type === 'movie' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!movieStreams?.dub.length}
                    onClick={() => playMovie('dub')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#080C12] text-sm font-semibold hover:bg-white/90 disabled:opacity-40 transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Assistir Dublado ({movieStreams?.dub.length || 0})
                  </button>
                  <button
                    type="button"
                    disabled={!movieStreams?.leg.length}
                    onClick={() => playMovie('leg')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/14 hover:bg-white/24 text-white text-sm font-medium border border-white/15 disabled:opacity-40 transition"
                  >
                    <Sparkles className="w-4 h-4" />
                    Assistir Legendado ({movieStreams?.leg.length || 0})
                  </button>
                </div>
                {movieStreams && movieStreams.dub.length === 0 && movieStreams.leg.length === 0 && (
                  <p className="text-xs text-white/55">
                    Nenhuma fonte ativa encontrada no índice para este filme no momento.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {seasons.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSeason(s)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                          selectedSeason === s
                            ? 'bg-white text-[#080C12]'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        Temporada {s}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-full text-xs">
                    <button
                      type="button"
                      onClick={() => setAudioPref('dub')}
                      className={`px-3 py-1 rounded-full font-medium transition ${
                        audioPref === 'dub' ? 'bg-white text-[#080C12]' : 'text-white/75'
                      }`}
                    >
                      Dublado
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioPref('leg')}
                      className={`px-3 py-1 rounded-full font-medium transition ${
                        audioPref === 'leg' ? 'bg-white text-[#080C12]' : 'text-white/75'
                      }`}
                    >
                      Legendado
                    </button>
                  </div>
                </div>

                {seasonEpisodes.length === 0 ? (
                  <p className="text-xs text-white/55 py-6 text-center">
                    Nenhum episódio disponível nesta temporada.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto no-scrollbar">
                    {seasonEpisodes.map((ep) => {
                      const hasAudio = ep.dub.length > 0 || ep.leg.length > 0;
                      return (
                        <button
                          key={`${ep.season}-${ep.episode}`}
                          type="button"
                          disabled={!hasAudio}
                          onClick={() => playEpisode(ep)}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/6 hover:bg-white/16 border border-white/10 text-left transition disabled:opacity-40"
                        >
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Episódio {ep.episode}
                            </p>
                            <p className="text-[10px] text-white/50">
                              {ep.dub.length > 0 ? 'DUB' : ''}
                              {ep.dub.length > 0 && ep.leg.length > 0 ? ' · ' : ''}
                              {ep.leg.length > 0 ? 'LEG' : ''}
                            </p>
                          </div>
                          <Play className="w-3.5 h-3.5 text-white/75" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
