import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  Radio,
  Tv2,
  Trash2,
  Upload,
  Link as LinkIcon,
  X,
  Loader2,
  EyeOff,
} from 'lucide-react';
import type {
  EpgNowNext,
  SaimoChannelItem,
  ThemeTokens,
} from '../types/flix';
import { HlsPlayer } from './HlsPlayer';

interface LiveTvViewProps {
  hiddenIds: string[];
  theme: ThemeTokens;
  onHideChannel: (channelId: string) => void;
  onChannelSelected?: (channel: SaimoChannelItem) => void;
}

interface CatEntry {
  id: string;
  label: string;
  count: number;
}

interface UserPlaylistMeta {
  id: string;
  kind: 'url' | 'file';
  name: string;
  target: string;
  count: number;
}

function formatHm(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  hiddenIds,
  theme,
  onHideChannel,
  onChannelSelected,
}) => {
  const [categories, setCategories] = useState<CatEntry[]>([]);
  const [userLists, setUserLists] = useState<UserPlaylistMeta[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [channels, setChannels] = useState<SaimoChannelItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [activeChannel, setActiveChannel] = useState<SaimoChannelItem | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [epg, setEpg] = useState<EpgNowNext | null>(null);

  // M3U modal state
  const [m3uOpen, setM3uOpen] = useState(false);
  const [m3uName, setM3uName] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [m3uBusy, setM3uBusy] = useState(false);
  const [m3uMsg, setM3uMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadCategories = useCallback(async (refresh = false) => {
    try {
      const res = await fetch(
        `/api/iptv/categories?source=canais${refresh ? '&refresh=1' : ''}`
      );
      const data = await res.json();
      setCategories(data?.categories || []);
      setUserLists(data?.userPlaylists || []);
    } catch {}
  }, []);

  const loadChannels = useCallback(
    async (cat: string, q: string, refresh = false) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ source: 'canais', category: cat });
        if (q.trim()) params.set('q', q.trim());
        if (refresh) params.set('refresh', '1');
        const res = await fetch(`/api/iptv/items?${params.toString()}`);
        const data = await res.json();
        const items: SaimoChannelItem[] = data?.items || [];
        setChannels(items);
        setActiveChannel((prev) => {
          if (prev && items.some((c) => c.id === prev.id)) return prev;
          return items[0] || null;
        });
      } catch {
        setChannels([]);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadChannels(activeCategory, searchQuery);
    }, searchQuery ? 220 : 0);
    return () => clearTimeout(timer);
  }, [activeCategory, searchQuery, loadChannels]);

  // Fetch EPG whenever activeChannel changes
  useEffect(() => {
    if (!activeChannel) {
      setEpg(null);
      return;
    }
    onChannelSelected?.(activeChannel);
    let cancelled = false;
    const params = new URLSearchParams({ channel: activeChannel.name });
    if (activeChannel.tvgId) params.set('tvgId', activeChannel.tvgId);

    fetch(`/api/iptv/epg?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: EpgNowNext | null) => {
        if (!cancelled) setEpg(data);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeChannel, onChannelSelected]);

  // Escape exits fullscreen player
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isFullscreen]);

  const visibleChannels = useMemo(
    () => channels.filter((c) => !hiddenIds.includes(c.id)),
    [channels, hiddenIds]
  );

  // KPlayer Split-Screen rule: 1st click plays in side player; 2nd click on same channel expands fullscreen!
  const handleChannelClick = (ch: SaimoChannelItem) => {
    if (activeChannel?.id === ch.id) {
      setIsFullscreen(true);
    } else {
      setActiveChannel(ch);
    }
  };

  const handleAddM3uUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!m3uUrl.trim()) return;
    setM3uBusy(true);
    setM3uMsg(null);
    try {
      const res = await fetch('/api/iptv/user/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: m3uName.trim() || 'Minha TV', url: m3uUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erro ao importar URL');
      setM3uMsg(`Lista "${data.name}" importada com ${data.count} canais!`);
      setM3uName('');
      setM3uUrl('');
      await loadCategories(true);
      await loadChannels('all', '');
    } catch (err: any) {
      setM3uMsg(err?.message || 'Erro ao importar lista');
    } finally {
      setM3uBusy(false);
    }
  };

  const handleUploadM3u = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setM3uBusy(true);
    setM3uMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/iptv/user/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, content: String(reader.result || '') }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Falha ao ler arquivo');
        setM3uMsg(`Arquivo "${data.name}" importado com ${data.count} canais!`);
        await loadCategories(true);
        await loadChannels('all', '');
      } catch (err: any) {
        setM3uMsg(err?.message || 'Falha no upload');
      } finally {
        setM3uBusy(false);
      }
    };
    reader.readAsText(file);
  };

  const handleDeletePlaylist = async (id: string) => {
    await fetch('/api/iptv/user', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    await loadCategories(true);
    await loadChannels('all', '');
  };

  const epgProgress = useMemo(() => {
    if (!epg?.now) return 0;
    const span = Math.max(1, epg.now.stop - epg.now.start);
    return Math.min(100, Math.max(4, Math.round(((Date.now() - epg.now.start) / span) * 100)));
  }, [epg]);

  return (
    <div className="flex-1 min-h-0 flex flex-col px-6 lg:px-10 pt-2 pb-5">
      {/* Top Category Strip + Compact Action Buttons */}
      <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1">
          {categories.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'bg-white text-[#080C12] font-semibold shadow'
                    : 'bg-black/40 text-white/80 hover:bg-white/15 border border-white/10'
                }`}
              >
                {cat.label}
                <span className={`ml-1.5 text-[10px] ${active ? 'text-black/60' : 'text-white/45'}`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
              searchOpen || searchQuery
                ? 'bg-white text-[#080C12] border-white'
                : 'bg-black/40 text-white/85 border-white/15 hover:bg-white/15'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Buscar</span>
          </button>

          <button
            type="button"
            onClick={() => setM3uOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-black/40 text-white/85 border border-white/15 hover:bg-white/15 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Lista M3U</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadCategories(true);
              loadChannels(activeCategory, searchQuery, true);
            }}
            title="Atualizar lista de canais"
            className="p-1.5 rounded-full bg-black/40 text-white/80 border border-white/15 hover:bg-white/15 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* On-demand Search Input */}
      {searchOpen && (
        <div className="mb-3 shrink-0 flex items-center gap-2">
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar entre 400+ canais ao vivo..."
            className="flex-1 max-w-md px-3.5 py-2 rounded-xl bg-black/55 border border-white/20 text-sm text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-white/70 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/10"
            >
              Limpar
            </button>
          )}
        </div>
      )}

      {/* Split-Screen TV Layout: Left Numbered List | Right Live Player + EPG Card */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Numbered Channels */}
        <div
          className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col rounded-2xl border backdrop-blur-md overflow-hidden"
          style={{
            backgroundColor: theme.panelBg,
            borderColor: theme.panelBorder,
          }}
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs text-white/65 shrink-0">
            <span className="font-medium text-white/85">
              {visibleChannels.length} canais disponíveis
            </span>
            <span className="text-[11px]">2º clique abre tela cheia</span>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1">
            {loading && visibleChannels.length === 0 ? (
              <div className="h-40 flex items-center justify-center gap-2 text-xs text-white/60">
                <Loader2 className="w-4 h-4 animate-spin" />
                Carregando canais Saimo TV...
              </div>
            ) : (
              visibleChannels.map((ch, idx) => {
                const isSelected = activeChannel?.id === ch.id;
                return (
                  <div
                    key={ch.id}
                    className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl transition cursor-pointer ${
                      isSelected
                        ? 'bg-white text-[#080C12] shadow-md'
                        : 'hover:bg-white/10 text-white'
                    }`}
                    onClick={() => handleChannelClick(ch)}
                  >
                    <span
                      className={`w-7 text-xs font-mono tabular-nums shrink-0 ${
                        isSelected ? 'text-black/60 font-bold' : 'text-white/45'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div
                      className={`w-9 h-7 rounded-md overflow-hidden flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-black/10' : 'bg-white/10'
                      }`}
                    >
                      {ch.logo ? (
                        <img
                          src={ch.logo}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-contain p-0.5"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <Tv2 className="w-4 h-4 opacity-60" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-[13px] font-semibold truncate">{ch.name}</p>
                      <p
                        className={`text-[10px] truncate ${
                          isSelected ? 'text-black/60' : 'text-white/50'
                        }`}
                      >
                        {ch.category} · {ch.sources.length}{' '}
                        {ch.sources.length === 1 ? 'fonte' : 'fontes'}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="px-1.5 py-0.5 rounded bg-[#E50914] text-white text-[9px] font-bold uppercase shrink-0">
                        NO AR
                      </span>
                    )}

                    <button
                      type="button"
                      title="Ocultar canal"
                      onClick={(e) => {
                        e.stopPropagation();
                        onHideChannel(ch.id);
                      }}
                      className={`p-1 rounded opacity-0 group-hover:opacity-100 transition ${
                        isSelected
                          ? 'hover:bg-black/10 text-black/60'
                          : 'hover:bg-rose-500/20 text-white/50 hover:text-rose-300'
                      }`}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Live Side-by-Side HLS Player + EPG Program Card */}
        <div className="lg:col-span-7 xl:col-span-8 min-h-0 flex flex-col gap-3">
          {/* Player Container (expands cleanly to fixed fullscreen without unmounting!) */}
          <div
            className={
              isFullscreen
                ? 'fixed inset-0 z-50 bg-black'
                : 'relative flex-1 min-h-[240px] rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl'
            }
          >
            {activeChannel ? (
              <HlsPlayer
                sources={activeChannel.sources}
                title={activeChannel.name}
                subtitle={`${activeChannel.category}${epg?.now ? ` · ${epg.now.title}` : ''}`}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => setIsFullscreen((v) => !v)}
                className="w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-white/55 text-sm">
                <Tv2 className="w-10 h-10 mb-2 opacity-40" />
                Selecione um canal à esquerda para assistir ao vivo
              </div>
            )}
          </div>

          {/* EPG Program Card (XMLTV Live Guide) */}
          {activeChannel && (
            <div
              className="rounded-2xl p-4 border backdrop-blur-md shrink-0"
              style={{
                backgroundColor: theme.panelBg,
                borderColor: theme.panelBorder,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                    <Radio className="w-3 h-3 animate-pulse" />
                    AO VIVO
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    {epg?.now?.title || activeChannel.name}
                  </h3>
                </div>
                <span className="text-[11px] text-white/60">
                  {activeChannel.name} · {activeChannel.category}
                </span>
              </div>

              {epg?.now ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-white/80">
                    <span className="tabular-nums font-medium">
                      {formatHm(epg.now.start)} – {formatHm(epg.now.stop)}
                    </span>
                    <div className="flex-1 min-w-[120px] max-w-xs h-1.5 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${epgProgress}%`, backgroundColor: theme.accent }}
                      />
                    </div>
                    {epg.next && (
                      <span className="text-white/65 truncate">
                        A seguir ({formatHm(epg.next.start)}):{' '}
                        <span className="text-white/95 font-medium">{epg.next.title}</span>
                      </span>
                    )}
                  </div>
                  {epg.now.desc && (
                    <p className="text-xs text-white/60 line-clamp-2">{epg.now.desc}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-white/60">
                  {epg?.loaded
                    ? 'Guia EPG sem programação detalhada para este canal no momento.'
                    : 'Carregando guia de programação EPG (XMLTV Brasil) em segundo plano...'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* M3U Playlist Manager Modal */}
      {m3uOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          onClick={() => setM3uOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl p-6 border border-white/15 shadow-2xl space-y-4"
            style={{ backgroundColor: 'rgba(14, 20, 28, 0.97)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Minhas Listas M3U / IPTV</h2>
                <p className="text-xs text-white/55">
                  Importe por URL remota ou arquivo .m3u / .m3u8 do seu dispositivo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setM3uOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddM3uUrl} className="space-y-2.5">
              <input
                type="text"
                value={m3uName}
                onChange={(e) => setM3uName(e.target.value)}
                placeholder="Nome da lista (ex: Minha TV)"
                className="w-full px-3.5 py-2 rounded-xl bg-black/45 border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  placeholder="https://.../lista.m3u8"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-black/45 border border-white/15 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <button
                  type="submit"
                  disabled={m3uBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 disabled:opacity-50"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  Adicionar
                </button>
              </div>
            </form>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={m3uBusy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Enviar arquivo .m3u / .m3u8
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".m3u,.m3u8,.txt"
                className="hidden"
                onChange={handleUploadM3u}
              />
              {m3uBusy && <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />}
            </div>

            {m3uMsg && <p className="text-xs text-sky-300">{m3uMsg}</p>}

            {userLists.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <p className="text-xs font-semibold text-white/70">Listas importadas</p>
                {userLists.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/6 border border-white/10 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{pl.name}</p>
                      <p className="text-[11px] text-white/50 truncate">
                        {pl.count} canais · {pl.kind === 'url' ? pl.target : 'Arquivo local'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePlaylist(pl.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/60 hover:text-rose-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
