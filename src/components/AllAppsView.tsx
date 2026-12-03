import React, { useMemo, useState } from 'react';
import { Pin, PinOff, Search, ExternalLink } from 'lucide-react';
import type { FlixSettings, ThemeTokens, TvApp } from '../types/flix';
import { APP_CATEGORY_LABELS } from '../data/defaults';
import { AppIconArt } from './AppIconArt';

interface AllAppsViewProps {
  apps: TvApp[];
  favouriteIds: string[];
  settings: FlixSettings;
  theme: ThemeTokens;
  onLaunchApp: (app: TvApp) => void;
  onToggleFavourite: (appId: string) => void;
}

const CATEGORIES = ['All', 'Streaming', 'Live TV', 'Media', 'Music', 'Games', 'Utility'] as const;

export const AllAppsView: React.FC<AllAppsViewProps> = ({
  apps,
  favouriteIds,
  settings,
  theme,
  onLaunchApp,
  onToggleFavourite,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [apps, category, query]);

  const borderRadius =
    settings.iconShape === 'circle'
      ? '9999px'
      : settings.iconShape === 'squircle'
      ? '26%'
      : '18px';

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar px-7 lg:px-11 pt-4 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Aplicativos</h1>
          <p className="text-xs text-white/65 mt-0.5">
            Fixe qualquer app na tela inicial ou abra imediatamente.
          </p>
        </div>

        {/* Search box */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar aplicativos..."
            className="w-full pl-9 pr-3 py-2 rounded-full bg-white/10 border border-white/15 text-sm text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-6 pb-1">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 ${
                active
                  ? 'bg-white text-[#080C12] font-semibold'
                  : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
              }`}
            >
              {APP_CATEGORY_LABELS[cat] || cat}
            </button>
          );
        })}
      </div>

      {/* Apps Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
        {filtered.map((app) => {
          const isPinned = favouriteIds.includes(app.id);
          const isHovered = hoveredId === app.id;
          return (
            <div
              key={app.id}
              onMouseEnter={() => setHoveredId(app.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="group flex flex-col items-center p-4 rounded-2xl border transition-all duration-200"
              style={{
                backgroundColor: isHovered ? 'rgba(255,255,255,0.11)' : theme.panelBg,
                borderColor: isHovered ? 'rgba(255,255,255,0.32)' : theme.panelBorder,
              }}
            >
              <button
                type="button"
                onClick={() => onLaunchApp(app)}
                className="w-20 h-20 overflow-hidden mb-3 transition-transform duration-200 group-hover:scale-105 focus:outline-none"
                style={{
                  borderRadius,
                  boxShadow: isHovered
                    ? settings.glow
                      ? `0 0 0 2.5px #FFFFFF, 0 0 24px ${app.color}AA`
                      : '0 0 0 2.5px #FFFFFF'
                    : '0 8px 20px rgba(0,0,0,0.4)',
                }}
              >
                <AppIconArt app={app} />
              </button>

              <p className="text-sm font-semibold text-white text-center">{app.name}</p>
              <p className="text-[11px] text-white/55 text-center mt-0.5 line-clamp-2 min-h-[30px]">
                {app.description}
              </p>

              <div className="flex items-center gap-2 mt-3 w-full">
                <button
                  type="button"
                  onClick={() => onLaunchApp(app)}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/14 hover:bg-white text-white hover:text-[#080C12] text-xs font-medium transition"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavourite(app.id)}
                  title={isPinned ? 'Remover da tela inicial' : 'Fixar na tela inicial'}
                  className={`p-1.5 rounded-lg border transition ${
                    isPinned
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-200'
                      : 'bg-white/8 border-white/15 text-white/75 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
