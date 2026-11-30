import React from 'react';
import type { TvApp } from '../types/flix';

interface AppIconArtProps {
  app: TvApp;
  wide?: boolean;
}

export const AppIconArt: React.FC<AppIconArtProps> = ({ app, wide = false }) => {
  const iconSize = wide ? 'w-10 h-10' : 'w-[54%] h-[54%]';

  const renderGlyph = () => {
    switch (app.shortMark) {
      case 'nuvio':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <defs>
              <linearGradient id="nuvioGrad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#EC4899" />
              </linearGradient>
            </defs>
            <path
              d="M15 11.5C15 9.4 17.3 8.1 19.1 9.2L37.4 20.7C39.1 21.8 39.1 24.2 37.4 25.3L19.1 36.8C17.3 37.9 15 36.6 15 34.5V11.5Z"
              stroke="url(#nuvioGrad)"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M21 17.5L30.5 23L21 28.5V17.5Z"
              fill="url(#nuvioGrad)"
            />
          </svg>
        );
      case 'tv':
        return (
          <span
            className="font-black tracking-tighter leading-none select-none"
            style={{
              fontSize: wide ? '1.8rem' : '1.65rem',
              color: '#0284C7',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            tv
          </span>
        );
      case 'yt':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <rect x="4" y="10" width="40" height="28" rx="9" fill="#FF0033" />
            <path d="M20 18.2L31 24L20 29.8V18.2Z" fill="#FFFFFF" />
          </svg>
        );
      case 'stremio':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <rect
              x="24"
              y="4"
              width="28"
              height="28"
              rx="6"
              transform="rotate(45 24 4)"
              fill="#7B5BF5"
            />
            <path d="M20.5 17.5L30.5 24L20.5 30.5V17.5Z" fill="#FFFFFF" />
          </svg>
        );
      case 'star':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <path
              d="M24 5L27.2 19.2L41 16L29.8 25.2L37 38L24 29.5L11 38L18.2 25.2L7 16L20.8 19.2L24 5Z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'plex':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <path d="M16 10H25L35 24L25 38H16L26 24L16 10Z" fill="#E5A00D" />
          </svg>
        );
      case 'jf':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <path
              d="M24 7C17 7 9 32 13 37C17 42 31 42 35 37C39 32 31 7 24 7Z"
              stroke="#00A4DC"
              strokeWidth="4.5"
              fill="rgba(0,164,220,0.22)"
            />
            <circle cx="24" cy="26" r="5" fill="#A855F7" />
          </svg>
        );
      case 'spotify':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <circle cx="24" cy="24" r="19" fill="#1DB954" />
            <path d="M14 19C20.5 17 28.5 17.5 34 20.8" stroke="#111" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M16 25C21.2 23.5 27.6 24 32 26.6" stroke="#111" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M18 30.8C22 29.8 26.8 30.2 30.2 32.2" stroke="#111" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        );
      case 'twitch':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <path d="M11 8H39V28L32 35H25L20 40V35H11V8Z" stroke="#FFFFFF" strokeWidth="3.5" strokeLinejoin="round" />
            <line x1="22" y1="16" x2="22" y2="25" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="31" y1="16" x2="31" y2="25" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        );
      case 'kodi':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <path d="M24 6L42 24L24 42L6 24L24 6Z" stroke="#38BDF8" strokeWidth="3.5" fill="rgba(56,189,248,0.2)" />
            <path d="M20 16V32M20 24L29 16M23 21.5L30 32" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'cr':
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <circle cx="24" cy="24" r="16" stroke="#F47521" strokeWidth="5" />
            <circle cx="29" cy="24" r="7" fill="#F47521" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 48 48" className={iconSize} fill="none">
            <circle cx="24" cy="24" r="15" stroke="#93C5FD" strokeWidth="3.2" />
            <ellipse cx="24" cy="24" rx="7" ry="15" stroke="#93C5FD" strokeWidth="2.5" />
            <line x1="9" y1="24" x2="39" y2="24" stroke="#93C5FD" strokeWidth="2.5" />
          </svg>
        );
    }
  };

  return (
    <div
      className="w-full h-full flex items-center justify-center relative overflow-hidden"
      style={{ background: app.bgGradient }}
    >
      <div className="flex items-center justify-center gap-2.5">
        {renderGlyph()}
        {wide && (
          <span
            className="font-semibold text-sm tracking-tight"
            style={{ color: app.shortMark === 'tv' ? '#0F172A' : '#FFFFFF' }}
          >
            {app.name}
          </span>
        )}
      </div>
    </div>
  );
};
