import React, { useEffect, useState } from 'react';
import { Radio, Search, Heart, Play, Pause, Plus, Loader2 } from 'lucide-react';
import type { RadioStation, ThemeTokens } from '../types/flix';

interface RadioViewProps {
  theme: ThemeTokens;
  currentStation: RadioStation | null;
  isPlaying: boolean;
  favoriteIds: string[];
  onPlayStation: (station: RadioStation) => void;
  onToggleFavorite: (id: string) => void;
}

const GENRE_TABS = [
  { id: 'br', label: 'Brasil', country: 'BR', tag: '' },
  { id: 'top', label: 'Mais ouvidas', country: 'ALL', tag: '' },
  { id: 'pop', label: 'Pop', country: 'BR', tag: 'pop' },
  { id: 'rock', label: 'Rock', country: 'BR', tag: 'rock' },
  { id: 'news', label: 'Notícias', country: 'BR', tag: 'news' },
  { id: 'sertanejo', label: 'Sertanejo', country: 'BR', tag: 'sertanejo' },
  { id: 'mpb', label: 'MPB', country: 'BR', tag: 'mpb' },
  { id: 'electronic', label: 'Eletrônica', country: 'ALL', tag: 'electronic' },
  { id: 'lofi', label: 'Lo-Fi', country: 'ALL', tag: 'lofi' },
  { id: 'favorites', label: 'Favoritas', country: '', tag: '' },
];

export const RadioView: React.FC<RadioViewProps> = ({
  theme,
  currentStation,
  isPlaying,
  favoriteIds,
  onPlayStation,
  onToggleFavorite,
}) => {
  const [activeTab, setActiveTab] = useState('br');
  const [query, setQuery] = useState('');
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [savedFavorites, setSavedFavorites] = useState<RadioStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  useEffect(() => {
    if (activeTab === 'favorites') {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const tab = GENRE_TABS.find((t) => t.id === activeTab) || GENRE_TABS[0];
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: '48' });
      if (tab.country) params.set('country', tab.country);
      if (tab.tag) params.set('tag', tab.tag);
      if (query.trim()) params.set('q', query.trim());

      fetch(`/api/radio?${params.toString()}`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled) {
            const list: RadioStation[] = data?.stations || [];
            setStations(list);
            // Keep metadata of favorited stations cached in memory
            setSavedFavorites((prev) => {
              const map = new Map(prev.map((s) => [s.id, s]));
              list.forEach((s) => {
                if (favoriteIds.includes(s.id)) map.set(s.id, s);
              });
              return Array.from(map.values());
            });
          }
        })
        .catch(() => {
          if (!cancelled) setStations([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 260 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, query, favoriteIds]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim().startsWith('http')) return;
    const st: RadioStation = {
      id: `custom-${Date.now()}`,
      name: customName.trim() || 'Minha Rádio',
      streamUrl: customUrl.trim(),
      favicon: null,
      country: 'BR',
      tags: ['personalizada'],
      bitrate: 128,
      votes: 0,
    };
    setSavedFavorites((prev) => [st, ...prev]);
    if (!favoriteIds.includes(st.id)) onToggleFavorite(st.id);
    onPlayStation(st);
    setCustomName('');
    setCustomUrl('');
    setCustomOpen(false);
  };

  const displayList =
    activeTab === 'favorites'
      ? savedFavorites.filter((s) => favoriteIds.includes(s.id))
      : stations;

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar px-7 lg:px-11 pt-3 pb-24">
      {/* Header & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Radio className="w-6 h-6 text-sky-400" />
            Rádio Online
          </h1>
          <p className="text-xs text-white/60 mt-0.5">
            Diretório aberto Radio-Browser · continua tocando em segundo plano
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar estação de rádio..."
              className="w-full pl-9 pr-3 py-2 rounded-full bg-black/45 border border-white/15 text-xs text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/12 hover:bg-white/22 text-xs font-medium text-white border border-white/15 transition shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar URL</span>
          </button>
        </div>
      </div>

      {/* Custom Radio Form */}
      {customOpen && (
        <form
          onSubmit={handleAddCustom}
          className="mb-4 p-4 rounded-2xl bg-black/55 border border-white/15 flex flex-wrap gap-2.5 items-center"
        >
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Nome da rádio"
            className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-white/45 flex-1 min-w-[160px]"
          />
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://.../stream.mp3 ou .m3u8"
            className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-white/45 flex-[2] min-w-[220px]"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90"
          >
            Tocar e salvar
          </button>
        </form>
      )}

      {/* Genre Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-5 pb-1">
        {GENRE_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 ${
                active
                  ? 'bg-white text-[#080C12] font-semibold'
                  : 'bg-black/40 text-white/80 hover:bg-white/15 border border-white/10'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Stations Grid */}
      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
          Sintonizando estações...
        </div>
      ) : displayList.length === 0 ? (
        <div className="py-16 text-center text-sm text-white/55">
          {activeTab === 'favorites'
            ? 'Nenhuma rádio favoritada ainda. Clique no coração em qualquer estação.'
            : 'Nenhuma estação encontrada.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {displayList.map((st) => {
            const isCurrent = currentStation?.id === st.id;
            const isFav = favoriteIds.includes(st.id);
            return (
              <div
                key={st.id}
                onClick={() => onPlayStation(st)}
                className={`group flex items-center gap-3.5 p-3.5 rounded-2xl border backdrop-blur-md cursor-pointer transition-all ${
                  isCurrent
                    ? 'bg-white/18 border-white/50 shadow-xl'
                    : 'hover:bg-white/12'
                }`}
                style={{
                  backgroundColor: isCurrent ? undefined : theme.panelBg,
                  borderColor: isCurrent ? undefined : theme.panelBorder,
                }}
              >
                <div className="relative w-12 h-12 rounded-xl bg-black/50 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                  {st.favicon ? (
                    <img
                      src={st.favicon}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-contain p-1"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <Radio className="w-5 h-5 text-sky-300" />
                  )}
                  <div
                    className={`absolute inset-0 bg-black/50 flex items-center justify-center transition ${
                      isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause className="w-5 h-5 text-white fill-white" />
                    ) : (
                      <Play className="w-5 h-5 text-white fill-white" />
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{st.name}</p>
                  <p className="text-[11px] text-white/55 truncate mt-0.5">
                    {st.tags.length > 0 ? st.tags.slice(0, 3).join(' · ') : st.country}
                    {st.bitrate ? ` · ${st.bitrate} kbps` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Favoritar rádio"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSavedFavorites((prev) =>
                      prev.some((x) => x.id === st.id) ? prev : [...prev, st]
                    );
                    onToggleFavorite(st.id);
                  }}
                  className={`p-2 rounded-full transition ${
                    isFav
                      ? 'text-rose-400 bg-rose-500/15'
                      : 'text-white/45 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
