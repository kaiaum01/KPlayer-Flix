import React, { useEffect, useState } from 'react';
import type { DimLevel, WallpaperMedia } from '../types/flix';

interface BackgroundStageProps {
  wallpaper: WallpaperMedia | null;
  fallbackThumb: string;
  isPlain: boolean;
  dim: DimLevel;
  backdropUrl: string | null;
  backdropActive: boolean;
  trailerYtId: string | null;
  trailerSound: boolean;
  isIdleScenery: boolean;
  showSceneName: boolean;
  onExitIdle: () => void;
}

export const BackgroundStage: React.FC<BackgroundStageProps> = ({
  wallpaper,
  fallbackThumb,
  isPlain,
  dim,
  backdropUrl,
  backdropActive,
  trailerYtId,
  trailerSound,
  isIdleScenery,
  showSceneName,
  onExitIdle,
}) => {
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [wallpaper?.url]);

  const dimOpacity =
    isIdleScenery ? 0.14 : dim === 'low' ? 0.22 : dim === 'high' ? 0.62 : 0.42;

  const showVideo = !isPlain && wallpaper?.isVideo && !videoFailed;
  const photoUrl = !isPlain && !showVideo ? wallpaper?.url || fallbackThumb : null;

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden bg-[#070A10]"
      onClick={isIdleScenery ? onExitIdle : undefined}
    >
      {/* Plain dark ambient radial wash */}
      {isPlain && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 20% 0%, #172033 0%, #0B0F19 48%, #05070C 100%)',
          }}
        />
      )}

      {/* Photo Wallpaper */}
      {photoUrl && (
        <img
          key={photoUrl}
          src={photoUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-1000"
          onError={(e) => {
            if (e.currentTarget.src !== window.location.origin + fallbackThumb) {
              e.currentTarget.src = fallbackThumb;
            }
          }}
        />
      )}

      {/* Aerial Video Wallpaper */}
      {showVideo && wallpaper && (
        <video
          key={wallpaper.url}
          src={wallpaper.url}
          poster={fallbackThumb}
          autoPlay
          muted
          loop
          playsInline
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Standard Home Scrim (top + bottom gradients matching scrim.xml) */}
      <div
        className="absolute inset-0 transition-opacity duration-700 pointer-events-none"
        style={{
          background: `linear-gradient(180deg, rgba(0,0,0,0.52) 0%, rgba(0,0,0,${dimOpacity * 0.5}) 34%, rgba(0,0,0,${dimOpacity}) 68%, rgba(0,0,0,0.85) 100%)`,
        }}
      />

      {/* Focused Title / Live TV Backdrop Preview (hidden when idle scenery is active) */}
      <div
        className="absolute inset-0 transition-opacity duration-500 pointer-events-none"
        style={{ opacity: backdropActive && backdropUrl && !isIdleScenery ? 1 : 0 }}
      >
        {backdropUrl && (
          <img
            src={backdropUrl}
            alt=""
            className="w-full h-full object-cover scale-[1.02]"
          />
        )}
        {/* Hero shade matching hero_shade.xml */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,10,16,0.92) 0%, rgba(7,10,16,0.56) 46%, rgba(7,10,16,0.22) 100%), linear-gradient(0deg, rgba(7,10,16,0.97) 0%, rgba(7,10,16,0.68) 42%, rgba(7,10,16,0.34) 100%)',
          }}
        />
      </div>

      {/* Embedded YouTube Trailer Preview behind focused poster */}
      {trailerYtId && backdropActive && !isIdleScenery && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-700">
          <iframe
            key={`${trailerYtId}-${trailerSound ? 'unmuted' : 'muted'}`}
            title="Prévia do trailer"
            src={`https://www.youtube.com/embed/${trailerYtId}?autoplay=1&mute=${
              trailerSound ? 0 : 1
            }&controls=0&modestbranding=1&rel=0&showinfo=0&loop=1&playlist=${trailerYtId}&iv_load_policy=3`}
            allow="autoplay; encrypted-media"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[125vw] h-[125vh] min-w-full min-h-full opacity-75"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(7,10,16,0.90) 0%, rgba(7,10,16,0.45) 50%, rgba(7,10,16,0.18) 100%), linear-gradient(0deg, rgba(7,10,16,0.96) 0%, rgba(7,10,16,0.58) 44%, rgba(7,10,16,0.32) 100%)',
            }}
          />
        </div>
      )}

      {/* Scene Name in bottom-right corner during Idle Scenery Mode */}
      {showSceneName && wallpaper?.title && (
        <div
          className="fixed bottom-5 right-7 z-40 transition-opacity duration-700 pointer-events-none"
          style={{ opacity: isIdleScenery ? 0.85 : 0 }}
        >
          <p className="text-xs font-medium tracking-wide text-white/85 drop-shadow">
            {wallpaper.title}
          </p>
        </div>
      )}

      {/* Subtle hint in idle scenery mode */}
      {isIdleScenery && (
        <div className="fixed bottom-5 left-7 z-40 text-[11px] text-white/55 pointer-events-none">
          Pressione qualquer tecla ou clique para voltar ao Flix Launcher
        </div>
      )}
    </div>
  );
};
