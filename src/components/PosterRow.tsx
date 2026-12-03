import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, EyeOff, Play, Info, Trash2, Tv } from 'lucide-react';
import type { CatalogTitle, FlixSettings, ThemeTokens } from '../types/flix';

interface PosterRowProps {
  title: string;
  subtitle?: string;
  titles: CatalogTitle[];
  loading?: boolean;
  variant?: 'standard' | 'top10' | 'continue';
  settings: FlixSettings;
  theme: ThemeTokens;
  onSelectTitle: (item: CatalogTitle) => void;
  onPlayTitle: (item: CatalogTitle) => void;
  onFocusTitle: (item: CatalogTitle) => void;
  onHideTitle?: (id: string) => void;
  onRemoveContinue?: (id: string) => void;
}

export const PosterRow: React.FC<PosterRowProps> = ({
  title,
  subtitle,
  titles,
  loading = false,
  variant = 'standard',
  settings,
  theme,
  onSelectTitle,
  onPlayTitle,
  onFocusTitle,
  onHideTitle,
  onRemoveContinue,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [focusedId, setFocusedId] = useState<string | null>(
    variant === 'continue' && titles[0] ? titles[0].id : null
  );
  const [menuItem, setMenuItem] = useState<CatalogTitle | null>(null);

  const posterDims =
    settings.posterSize === 'small'
      ? { w: 124, h: 186 }
      : settings.posterSize === 'large'
      ? { w: 168, h: 252 }
      : { w: 146, h: 218 };

  const scrollByAmount = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 560, behavior: 'smooth' });
  };

  const activeContinueItem =
    variant === 'continue'
      ? titles.find((t) => t.id === focusedId) || titles[0] || null
      : null;

  if (!loading && titles.length === 0) return null;

  return (
    <section className="relative pt-4 pb-2 group/row">
      {/* Row Header */}
      <div className="flex items-baseline justify-between px-7 lg:px-11 mb-2.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[16px] lg:text-[18px] font-semibold text-white tracking-tight drop-shadow-sm">
            {title}
          </h2>
          {subtitle && (
            <span className="text-xs font-medium text-white/55">{subtitle}</span>
          )}
        </div>

        <div className="hidden md:flex items-center gap-1.5 opacity-0 group-hover/row:opacity-100 transition-opacity">
          <button
            type="button"
            aria-label="Rolar fileira para a esquerda"
            onClick={() => scrollByAmount(-1)}
            className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Rolar fileira para a direita"
            onClick={() => scrollByAmount(1)}
            className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal Scroll Track */}
      <div
        ref={scrollRef}
        className="flex items-end gap-4 overflow-x-auto no-scrollbar px-7 lg:px-11 py-2 scroll-smooth"
      >
        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="shrink-0 rounded-xl bg-white/8 animate-pulse border border-white/5"
                style={{ width: `${posterDims.w}px`, height: `${posterDims.h}px` }}
              />
            ))
          : titles.map((item, idx) => {
              const isFocused = focusedId === item.id;
              const isContinueExpanded = variant === 'continue' && (isFocused || (!focusedId && idx === 0));
              const ratingNum = item.rating ? Number.parseFloat(item.rating) : NaN;
              const hasRating =
                settings.ratingBadge &&
                !Number.isNaN(ratingNum) &&
                ratingNum >= 1 &&
                ratingNum <= 10;

              const cardWidth = isContinueExpanded
                ? Math.round(posterDims.h * 1.56)
                : posterDims.w;
              const cardHeight = posterDims.h;
              const pct = Math.round((item.progress ?? 0.2) * 100);

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className={`relative shrink-0 flex items-end ${
                    variant === 'top10' ? 'pl-9' : ''
                  }`}
                >
                  {/* Top 10 Oversized Outlined Numeral */}
                  {variant === 'top10' && (
                    <span
                      aria-hidden="true"
                      className="top10-numeral absolute left-0 bottom-0 select-none pointer-events-none z-0"
                      style={{ fontSize: `${Math.round(posterDims.h * 0.62)}px` }}
                    >
                      {idx + 1}
                    </span>
                  )}

                  <button
                    type="button"
                    onMouseEnter={() => {
                      setFocusedId(item.id);
                      onFocusTitle(item);
                    }}
                    onFocus={() => {
                      setFocusedId(item.id);
                      onFocusTitle(item);
                    }}
                    onClick={() => onSelectTitle(item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMenuItem(item);
                    }}
                    className={`relative z-10 overflow-hidden rounded-xl bg-[#111723] text-left focus:outline-none transition-all duration-300 ${
                      isFocused ? 'scale-[1.04]' : 'hover:scale-[1.03]'
                    }`}
                    style={{
                      width: `${cardWidth}px`,
                      height: `${cardHeight}px`,
                      boxShadow: isFocused
                        ? `0 0 0 2.5px #FFFFFF, 0 14px 32px rgba(0,0,0,0.65)`
                        : '0 8px 20px rgba(0,0,0,0.45)',
                    }}
                  >
                    {/* Image: Backdrop when expanded Continue Watching, Poster otherwise */}
                    {(isContinueExpanded ? item.backdrop || item.poster : item.poster || item.backdrop) ? (
                      <img
                        src={
                          (isContinueExpanded
                            ? item.backdrop || item.poster
                            : item.poster || item.backdrop) || ''
                        }
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-end p-3 bg-gradient-to-br from-[#232D3F] to-[#0E131D]">
                        <span className="text-sm font-bold text-white leading-tight line-clamp-3">
                          {item.name}
                        </span>
                      </div>
                    )}

                    {/* IPTV Catalog Availability Badge (top-left) */}
                    {item.iptvMatch?.found && !isContinueExpanded && (
                      <div
                        title="Disponível no catálogo IPTV"
                        className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/90 text-[#04120C] text-[9.5px] font-black tracking-wide shadow-md"
                      >
                        <Tv className="w-2.5 h-2.5" />
                        IPTV
                      </div>
                    )}

                    {/* IMDb Yellow Badge (top-right matching home.jpg & shows.webp) */}
                    {hasRating && !isContinueExpanded && (
                      <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-sm">
                        <span className="px-1 py-[0.5px] rounded-[3px] bg-[#F5C518] text-black text-[9px] font-black leading-tight">
                          IMDb
                        </span>
                        <span className="text-[11px] font-semibold text-white tabular-nums">
                          {ratingNum.toFixed(1)}
                        </span>
                      </div>
                    )}

                    {/* Expanded Continue Watching Overlay */}
                    {isContinueExpanded && (
                      <div
                        className="absolute inset-0 flex flex-col justify-end p-4"
                        style={{
                          background:
                            'linear-gradient(0deg, rgba(6,9,15,0.94) 0%, rgba(6,9,15,0.45) 50%, rgba(6,9,15,0.08) 100%)',
                        }}
                      >
                        <div className="flex items-end justify-between gap-2 mb-2.5">
                          <h3 className="text-lg font-bold text-white leading-tight drop-shadow line-clamp-2">
                            {item.name}
                          </h3>
                          {item.recentlyAdded && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              {item.episodeLabel || 'Adicionado recentemente'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-[3px] rounded-full bg-white/25 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: theme.accent,
                              }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-white/80 shrink-0 tabular-nums">
                            {item.minutesLeft ? `${item.minutesLeft} min restantes` : `${pct}% assistido`}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Compact Progress Bar on unexpanded Continue Watching cards */}
                    {variant === 'continue' && !isContinueExpanded && (
                      <div className="absolute bottom-0 inset-x-0 h-[3.5px] bg-white/25">
                        <div
                          className="h-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: theme.accent,
                          }}
                        />
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
      </div>

      {/* Focused Continue Watching Metadata & Synopsis strip below the row (matching shows.webp) */}
      {variant === 'continue' && activeContinueItem && (
        <div className="px-7 lg:px-11 pt-1.5 pb-1 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-white/90">
            {activeContinueItem.year && <span>{activeContinueItem.year}</span>}
            {activeContinueItem.runtime && (
              <span className="text-white/80">{activeContinueItem.runtime}</span>
            )}
            {activeContinueItem.genres.length > 0 && (
              <span className="text-white/75">
                {activeContinueItem.genres.slice(0, 3).join(' · ')}
              </span>
            )}
          </div>
          {activeContinueItem.description && (
            <p className="text-xs text-white/65 mt-1 line-clamp-1">
              {activeContinueItem.description}
            </p>
          )}
        </div>
      )}

      {/* Right-click Title Context Menu */}
      {menuItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setMenuItem(null)}
        >
          <div
            className="w-72 rounded-2xl p-3 border border-white/15 shadow-2xl"
            style={{ backgroundColor: 'rgba(14, 20, 28, 0.96)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-white/10 mb-1.5">
              <p className="text-sm font-semibold text-white truncate">{menuItem.name}</p>
              <p className="text-[11px] text-white/60">
                {menuItem.year || ''} · {menuItem.type === 'series' ? 'Série' : 'Filme'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onPlayTitle(menuItem);
                setMenuItem(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <Play className="w-4 h-4 text-white/80" />
              {menuItem.iptvMatch?.found ? 'Assistir no IPTV / Trailer' : 'Assistir / Trailer'}
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectTitle(menuItem);
                setMenuItem(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <Info className="w-4 h-4 text-white/80" />
              Detalhes e episódios
            </button>
            {variant === 'continue' && onRemoveContinue && (
              <button
                type="button"
                onClick={() => {
                  onRemoveContinue(menuItem.id);
                  setMenuItem(null);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-amber-300 hover:bg-amber-500/15 transition"
              >
                <Trash2 className="w-4 h-4" />
                Remover de Continuar assistindo
              </button>
            )}
            {onHideTitle && (
              <button
                type="button"
                onClick={() => {
                  onHideTitle(menuItem.id);
                  setMenuItem(null);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-300 hover:bg-rose-500/15 transition"
              >
                <EyeOff className="w-4 h-4" />
                Ocultar título
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
