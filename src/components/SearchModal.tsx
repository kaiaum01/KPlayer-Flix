import React, { useEffect, useRef, useState } from 'react';
import { Search, X, Loader2, Tv } from 'lucide-react';
import type { CatalogTitle, TvApp } from '../types/flix';
import { AppIconArt } from './AppIconArt';

interface SearchModalProps {
  apps: TvApp[];
  onClose: () => void;
  onSelectTitle: (title: CatalogTitle) => void;
  onLaunchApp: (app: TvApp) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  apps,
  onClose,
  onSelectTitle,
  onLaunchApp,
}) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [movies, setMovies] = useState<CatalogTitle[]>([]);
  const [series, setSeries] = useState<CatalogTitle[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setMovies([]);
      setSeries([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const [mRes, sRes] = await Promise.all([
          fetch(`/api/catalog?type=movie&catalogId=top&search=${encodeURIComponent(q)}`).then((r) =>
            r.json()
          ),
          fetch(`/api/catalog?type=series&catalogId=top&search=${encodeURIComponent(q)}`).then((r) =>
            r.json()
          ),
        ]);
        if (!cancelled) {
          setMovies((mRes?.titles || []).slice(0, 10));
          setSeries((sRes?.titles || []).slice(0, 10));
        }
      } catch {
        // Ignore network errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const matchingApps = query.trim()
    ? apps.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase()))
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-lg flex flex-col items-center pt-10 px-6 pb-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl flex flex-col max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-[#121926] border border-white/20 shadow-2xl mb-6">
          <Search className="w-5 h-5 text-white/60 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar filmes, séries ou aplicativos..."
            className="flex-1 bg-transparent text-base sm:text-lg text-white placeholder-white/45 focus:outline-none"
          />
          {loading && <Loader2 className="w-5 h-5 text-sky-400 animate-spin" />}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-white/60 hover:text-white px-2 py-1 rounded-lg hover:bg-white/10"
            >
              Limpar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-6">
          {!query.trim() && (
            <div className="text-center py-12 text-white/50 text-sm">
              Digite o nome de um filme, série ou app — verifica automaticamente no catálogo IPTV.
            </div>
          )}

          {matchingApps.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-white/55 mb-3">
                Aplicativos
              </h3>
              <div className="flex flex-wrap gap-3">
                {matchingApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      onLaunchApp(app);
                      onClose();
                    }}
                    className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 transition"
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden">
                      <AppIconArt app={app} />
                    </div>
                    <span className="text-sm font-medium text-white">{app.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {movies.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-white/55 mb-3">
                Filmes
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3.5">
                {movies.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTitle(item);
                      onClose();
                    }}
                    className="group text-left focus:outline-none"
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-white/8 border border-white/10 group-hover:ring-2 group-hover:ring-white transition">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-2 text-xs text-white/60">
                          {item.name}
                        </div>
                      )}
                      {item.iptvMatch?.found && (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/90 text-[#04120C] text-[9px] font-black shadow">
                          <Tv className="w-2.5 h-2.5" />
                          IPTV
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-white truncate">{item.name}</p>
                    <p className="text-[11px] text-white/55">
                      {item.year || ''} {item.rating ? `· IMDb ${item.rating}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {series.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-white/55 mb-3">
                Séries
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3.5">
                {series.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTitle(item);
                      onClose();
                    }}
                    className="group text-left focus:outline-none"
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-white/8 border border-white/10 group-hover:ring-2 group-hover:ring-white transition">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-2 text-xs text-white/60">
                          {item.name}
                        </div>
                      )}
                      {item.iptvMatch?.found && (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/90 text-[#04120C] text-[9px] font-black shadow">
                          <Tv className="w-2.5 h-2.5" />
                          IPTV
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-white truncate">{item.name}</p>
                    <p className="text-[11px] text-white/55">
                      {item.year || ''} {item.rating ? `· IMDb ${item.rating}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && query.trim().length >= 2 && movies.length === 0 && series.length === 0 && matchingApps.length === 0 && (
            <div className="text-center py-12 text-white/55 text-sm">
              Nenhum título ou aplicativo encontrado para “{query}”.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
