import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  RefreshCw,
  AlertCircle,
  Loader2,
  Monitor,
} from 'lucide-react';
import type { SaimoChannelSource } from '../types/flix';

interface HlsPlayerProps {
  sources: SaimoChannelSource[];
  title: string;
  subtitle?: string;
  poster?: string | null;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  autoPlay?: boolean;
  className?: string;
}

type FitMode = 'contain' | 'cover' | 'none';

function buildProxyUrl(src: SaimoChannelSource): string {
  const params = new URLSearchParams({ url: src.url });
  if (src.referer) params.set('referer', src.referer);
  if (src.userAgent) params.set('ua', src.userAgent);
  return `/api/stream?${params.toString()}`;
}

export const HlsPlayer: React.FC<HlsPlayerProps> = ({
  sources,
  title,
  subtitle,
  poster,
  isFullscreen = false,
  onToggleFullscreen,
  autoPlay = true,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [sourceIndex, setSourceIndex] = useState(0);
  const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [fitMode, setFitMode] = useState<FitMode>('contain');
  const [speed, setSpeed] = useState(1);

  const sourceKey = sources.map((s) => s.url).join('|');

  useEffect(() => {
    setSourceIndex(0);
    setErrorMsg(null);
  }, [sourceKey]);

  const currentSource = sources[sourceIndex] || null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentSource) {
      setStatus('error');
      setErrorMsg('Nenhuma fonte de vídeo disponível.');
      return;
    }

    setStatus('loading');
    setErrorMsg(null);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const proxied = buildProxyUrl(currentSource);
    const lowerUrl = currentSource.url.toLowerCase();
    const looksHls =
      lowerUrl.includes('.m3u8') ||
      lowerUrl.includes('/hls/') ||
      lowerUrl.includes('master.txt') ||
      !lowerUrl.includes('.mp4');

    const tryNextSource = (reason: string) => {
      if (sourceIndex + 1 < sources.length) {
        setSourceIndex((i) => i + 1);
      } else {
        setStatus('error');
        setErrorMsg(reason);
      }
    };

    if (looksHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        manifestLoadingTimeOut: 12000,
        levelLoadingTimeOut: 12000,
      });
      hlsRef.current = hls;
      hls.loadSource(proxied);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (autoPlay) {
          video
            .play()
            .then(() => setStatus('playing'))
            .catch(() => {
              video.muted = true;
              setMuted(true);
              video.play().then(() => setStatus('playing')).catch(() => {});
            });
        }
      });

      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          hls.destroy();
          hlsRef.current = null;
          // If HLS manifest failed, try direct native video fallback before next source
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !lowerUrl.includes('.m3u8')) {
            video.src = proxied;
            video.load();
            video
              .play()
              .then(() => setStatus('playing'))
              .catch(() => tryNextSource('Fonte indisponível no momento.'));
          } else {
            tryNextSource('Não foi possível abrir o stream ao vivo nesta fonte.');
          }
        }
      });
    } else {
      video.src = proxied;
      video.load();
      if (autoPlay) {
        video
          .play()
          .then(() => setStatus('playing'))
          .catch(() => {
            video.muted = true;
            setMuted(true);
            video.play().then(() => setStatus('playing')).catch(() => {});
          });
      }
    }

    const onPlaying = () => setStatus('playing');
    const onError = () => tryNextSource('Erro ao reproduzir vídeo nesta fonte.');

    video.addEventListener('playing', onPlaying);
    video.addEventListener('error', onError);

    return () => {
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [currentSource, sourceIndex, sources.length, autoPlay]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  const cycleFit = () => {
    setFitMode((m) => (m === 'contain' ? 'cover' : m === 'cover' ? 'none' : 'contain'));
  };

  const fitLabel = fitMode === 'contain' ? 'Conter' : fitMode === 'cover' ? 'Preencher' : 'Original';

  return (
    <div
      className={`relative bg-black overflow-hidden flex flex-col justify-between group ${className}`}
    >
      <video
        ref={videoRef}
        poster={poster || undefined}
        controls
        playsInline
        className={`w-full h-full bg-black ${
          fitMode === 'cover'
            ? 'object-cover'
            : fitMode === 'none'
            ? 'object-none'
            : 'object-contain'
        }`}
      />

      {/* Loading Overlay */}
      {status === 'loading' && (
        <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center pointer-events-none gap-2">
          <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
          <p className="text-xs font-medium text-white/85">
            Conectando fonte {sourceIndex + 1}/{Math.max(1, sources.length)}...
          </p>
        </div>
      )}

      {/* Error Overlay */}
      {status === 'error' && (
        <div className="absolute inset-0 bg-black/82 flex flex-col items-center justify-center text-center p-6 gap-3">
          <AlertCircle className="w-8 h-8 text-rose-400" />
          <div>
            <p className="text-sm font-semibold text-white">{title}</p>
            <p className="text-xs text-white/65 mt-1 max-w-sm">
              {errorMsg || 'Stream offline ou bloqueado pelo servidor.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setSourceIndex((i) => (i + 1) % Math.max(1, sources.length))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar outra fonte
            </button>
          </div>
        </div>
      )}

      {/* Top Floating Bar: Title + Source Switcher + Fit + Fullscreen */}
      <div className="absolute top-0 inset-x-0 p-3 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between gap-2 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-semibold text-white truncate drop-shadow">
            {title}
          </p>
          {subtitle && (
            <p className="text-[11px] text-white/70 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {sources.length > 1 && (
            <button
              type="button"
              onClick={() => setSourceIndex((i) => (i + 1) % sources.length)}
              title="Trocar fonte de vídeo"
              className="px-2.5 py-1 rounded-lg bg-black/65 hover:bg-white/20 text-[11px] font-medium text-white border border-white/15 transition"
            >
              Fonte {sourceIndex + 1}/{sources.length}
              {currentSource?.quality ? ` · ${currentSource.quality}` : ''}
            </button>
          )}

          <button
            type="button"
            onClick={cycleFit}
            title="Ajuste de tela"
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/65 hover:bg-white/20 text-[11px] text-white border border-white/15 transition"
          >
            <Monitor className="w-3 h-3" />
            {fitLabel}
          </button>

          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 1.5 : 1))}
            title="Velocidade"
            className="hidden md:inline-flex px-2 py-1 rounded-lg bg-black/65 hover:bg-white/20 text-[11px] text-white border border-white/15 transition tabular-nums"
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Ativar som' : 'Mudo'}
            className="p-1.5 rounded-lg bg-black/65 hover:bg-white/20 text-white border border-white/15 transition"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#080C12] text-[11px] font-semibold hover:bg-white/90 transition"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Reduzir</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Tela Cheia</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
