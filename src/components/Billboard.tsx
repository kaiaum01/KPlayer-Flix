import React, { useEffect, useState } from 'react';
import { Play, Info, ChevronLeft, ChevronRight, Tv } from 'lucide-react';
import type { CatalogTitle, ThemeTokens } from '../types/flix';

interface BillboardProps {
  titles: CatalogTitle[];
  theme: ThemeTokens;
  onPlay: (title: CatalogTitle) => void;
  onMoreInfo: (title: CatalogTitle) => void;
  onFocusTitle?: (title: CatalogTitle) => void;
}

export const Billboard: React.FC<BillboardProps> = ({
  titles,
  theme,
  onPlay,
  onMoreInfo,
  onFocusTitle,
}) => {
  const items = titles.slice(0, 6);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [logoFailed, setLogoFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 8500);
    return () => clearInterval(id);
  }, [items.length, paused]);

  const safeIndex = items.length > 0 ? index % items.length : 0;
  const active = items[safeIndex];

  if (!active) {
    return (
      <section className="px-7 lg:px-11 pt-3 pb-2">
        <div
          className="w-full h-[270px] lg:h-[310px] animate-pulse bg-white/8 border border-white/10"
          style={{ borderRadius: `${theme.billboardRadiusPx}px` }}
        />
      </section>
    );
  }

  const ratingNum = active.rating ? Number.parseFloat(active.rating) : NaN;
  const hasRating = !Number.isNaN(ratingNum) && ratingNum >= 1 && ratingNum <= 10;
  const showLogo = Boolean(active.logo) && !logoFailed[active.id];

  return (
    <section
      className="px-7 lg:px-11 pt-3 pb-2 relative z-20"
      onMouseEnter={() => {
        setPaused(true);
        onFocusTitle?.(active);
      }}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="relative w-full h-[270px] sm:h-[295px] lg:h-[330px] overflow-hidden shadow-2xl border border-white/12 group bg-[#0A0E17]"
        style={{ borderRadius: `${theme.billboardRadiusPx}px` }}
      >
        {/* Backdrop artwork */}
        {(active.backdrop || active.poster) && (
          <img
            key={active.id}
            src={active.backdrop || active.poster || ''}
            alt={active.name}
            className="absolute inset-0 w-full h-full object-cover object-[center_22%] transition-all duration-700"
          />
        )}

        {/* Cinematic left-to-right & bottom gradient */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,9,15,0.94) 0%, rgba(6,9,15,0.72) 42%, rgba(6,9,15,0.18) 76%, rgba(6,9,15,0.12) 100%), linear-gradient(0deg, rgba(6,9,15,0.88) 0%, rgba(6,9,15,0.15) 45%, rgba(6,9,15,0.10) 100%)',
          }}
        />

        {/* Content Block */}
        <div className="relative z-10 h-full flex flex-col justify-end p-6 lg:p-8 max-w-xl">
          {/* Eyebrow: vertical accent bar + FILME / SÉRIE + IPTV badge */}
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span
              className="w-[3px] h-3.5 rounded-full"
              style={{ backgroundColor: theme.accent }}
            />
            <span className="text-[11px] font-semibold tracking-[0.22em] text-white/90 uppercase">
              {active.type === 'series' ? 'SÉRIE' : 'FILME'}
            </span>
            {active.iptvMatch?.found && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold tracking-wide uppercase">
                <Tv className="w-3 h-3" />
                Disponível no IPTV
              </span>
            )}
          </div>

          {/* Title Logo or Bold Display Title */}
          {showLogo ? (
            <img
              src={active.logo!}
              alt={active.name}
              onError={() => setLogoFailed((m) => ({ ...m, [active.id]: true }))}
              className="max-h-[68px] lg:max-h-[82px] max-w-[340px] w-auto object-contain object-left mb-3 drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)]"
            />
          ) : (
            <h1 className="text-3xl lg:text-4xl font-black tracking-tight text-white uppercase leading-[1.02] mb-2.5 drop-shadow">
              {active.name}
            </h1>
          )}

          {/* Meta Line: IMDb Badge + Year + Runtime + Genres */}
          <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium text-white/90 mb-2">
            {hasRating && (
              <span className="inline-flex items-center gap-1.5">
                <span className="px-1.5 py-[1px] rounded-[4px] bg-[#F5C518] text-black text-[10px] font-black tracking-tight leading-tight">
                  IMDb
                </span>
                <span className="font-semibold">{ratingNum.toFixed(1)}</span>
              </span>
            )}
            {active.year && <span>{active.year}</span>}
            {active.runtime && <span className="text-white/80">{active.runtime}</span>}
            {active.genres.length > 0 && (
              <span className="text-white/80">{active.genres.slice(0, 3).join(' · ')}</span>
            )}
          </div>

          {/* 2-line Description */}
          {active.description && (
            <p className="text-[13px] text-white/75 line-clamp-2 leading-relaxed mb-4 max-w-lg">
              {active.description}
            </p>
          )}

          {/* Actions: Assistir (no IPTV if matched) + Mais informações */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlay(active)}
              className={`inline-flex items-center gap-2 px-5 py-2 rounded-lg font-semibold text-[13px] focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] transition shadow-lg ${
                active.iptvMatch?.found
                  ? 'bg-emerald-400 text-[#080C12] hover:bg-emerald-300'
                  : 'bg-white text-[#080C12] hover:bg-white/90'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {active.iptvMatch?.found ? 'Assistir no IPTV' : 'Assistir'}
            </button>
            <button
              type="button"
              onClick={() => onMoreInfo(active)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/18 hover:bg-white/28 text-white font-medium text-[13px] backdrop-blur-md border border-white/10 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] transition"
            >
              <Info className="w-3.5 h-3.5" />
              Mais informações
            </button>
          </div>
        </div>

        {/* Left / Right Subtle Carousel Arrows on Hover */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Destaque anterior"
              onClick={() => setIndex((prev) => (prev - 1 + items.length) % items.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition border border-white/15"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Próximo destaque"
              onClick={() => setIndex((prev) => (prev + 1) % items.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition border border-white/15"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Pagination Dots matching home.jpg bottom right */}
        {items.length > 1 && (
          <div className="absolute bottom-5 right-6 z-20 flex items-center gap-1.5">
            {items.map((item, idx) => {
              const isCurrent = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}: ${item.name}`}
                  onClick={() => setIndex(idx)}
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: isCurrent ? '22px' : '6px',
                    backgroundColor: isCurrent ? '#FFFFFF' : 'rgba(255,255,255,0.4)',
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
