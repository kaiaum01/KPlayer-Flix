import React, { useEffect, useState } from 'react';
import { Newspaper, ExternalLink, X, Loader2, RefreshCw } from 'lucide-react';
import type { NewsArticle, ThemeTokens } from '../types/flix';

interface NewsViewProps {
  theme: ThemeTokens;
}

const NEWS_CATEGORIES = [
  { id: 'geral', label: 'Geral' },
  { id: 'brasil', label: 'Brasil' },
  { id: 'mundo', label: 'Mundo' },
  { id: 'esportes', label: 'Esportes' },
  { id: 'tecnologia', label: 'Tecnologia' },
  { id: 'entretenimento', label: 'Pop & Arte' },
];

function formatDateSafe(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NewsView: React.FC<NewsViewProps> = ({ theme }) => {
  const [category, setCategory] = useState('geral');
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<NewsArticle | null>(null);

  const loadNews = async (cat: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/news?category=${encodeURIComponent(cat)}`);
      const data = await res.json();
      setArticles(data?.articles || []);
    } catch {
      setArticles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNews(category);
  }, [category]);

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar px-7 lg:px-11 pt-3 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Newspaper className="w-6 h-6 text-sky-400" />
            Notícias
          </h1>
          <p className="text-xs text-white/60 mt-0.5">
            Feed automático ao vivo · G1, GE Esportes, BBC Brasil & Google News
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {NEWS_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 ${
                  category === c.id
                    ? 'bg-white text-[#080C12] font-semibold'
                    : 'bg-black/45 text-white/80 hover:bg-white/15 border border-white/12'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadNews(category)}
            title="Atualizar notícias"
            className="p-2 rounded-full bg-black/45 border border-white/15 text-white/80 hover:bg-white/15"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
          Carregando últimas manchetes...
        </div>
      ) : articles.length === 0 ? (
        <div className="py-16 text-center text-sm text-white/55">
          Nenhuma notícia carregada no momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.map((art) => {
            const dateStr = formatDateSafe(art.pubDate);
            return (
              <button
                key={art.id}
                type="button"
                onClick={() => setSelected(art)}
                className="group text-left rounded-2xl overflow-hidden border backdrop-blur-md flex flex-col transition hover:scale-[1.01] hover:bg-white/12 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
                style={{
                  backgroundColor: theme.panelBg,
                  borderColor: theme.panelBorder,
                }}
              >
                {art.image && (
                  <div className="h-40 w-full overflow-hidden bg-black/40 shrink-0">
                    <img
                      src={art.image}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-sky-300 mb-1.5">
                      <span>{art.source}</span>
                      {dateStr && (
                        <span className="text-white/45 font-normal normal-case">{dateStr}</span>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-white leading-snug line-clamp-3">
                      {art.title}
                    </h2>
                    {art.summary && (
                      <p className="text-xs text-white/60 mt-1.5 line-clamp-2">{art.summary}</p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Article Reader Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto no-scrollbar rounded-3xl border border-white/15 bg-[#0B1018] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.image && (
              <div className="relative h-56 w-full bg-black">
                <img src={selected.image} alt="" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1018] via-transparent to-black/40" />
              </div>
            )}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  {selected.source}
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h2 className="text-xl font-bold text-white leading-snug">{selected.title}</h2>
              {selected.summary && (
                <p className="text-sm text-white/80 leading-relaxed">{selected.summary}</p>
              )}
              {selected.link && /^https?:\/\//i.test(selected.link) && (
                <a
                  href={selected.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 transition"
                >
                  Ler matéria completa
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
